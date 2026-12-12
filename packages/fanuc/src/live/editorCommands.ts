/* editorCommands.ts - RUKUS Robotic Extensions
 * FANUC editor commands on a live robot: push, restore, teach, put-back after a refusal.
 * Created 2026-10-04 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - Upload, Restore and Start Live Edit go through the write gate: uploads on, RUKUS lock, a confirmation with Cancel selected first naming the action, file, robot and address, logged; regions in LiveEdit
 *          2026-12-11 Samuel Martinez - the put-back no longer retries a failed write or delete on a fresh session (sessionFallbackIo)
 * Known issues: none
 */
/**
 * Commands that put the open editor and a controller in the same room.
 *
 * Everything in here is one request each, on a button, in the spirit of the rest of the
 * live tier: *Teach* reads `CURPOS.DG` once and edits the local file, *Fresh copy* reads
 * one program once and diffs it against what is on disk, *Download and replace* reads it
 * once and overwrites the local file. *Upload* is the one write to a controller in the
 * whole extension - guarded, confirmed, logged, and read back (see uploadProgram).
 *
 * The teaching itself lives in `../fanuc/tp/teach.ts`, which knows nothing about VS Code
 * or HTTP; this file is the part that asks, confirms and logs.
 */
import * as vscode from 'vscode';
import { targetKindOfHost, targetKindLabel } from '@core/live/targetKind';
import * as path from 'node:path';
import * as os from 'node:os';
import { createHash } from 'node:crypto';
import type { FanucServices } from '../services';
import { appendAudit } from '@core/rukus/store';
import * as fs from 'node:fs';
import type { RobotManager, TransferSession } from '@core/live/robotManager';
import type { RobotProfile } from '@core/live/types';
import { connectionHint, isMissingOnRobotError } from '@core/live/connectionHints';
import { config, showRecoverableError } from '@core/util';
import { findPosition, frameLabel, type TpProgram } from '../tp/parser';
import {
  planTeach, planRewriteBlock, sourceFromCurrentPosition, sourceFromPosRegValues, buildPositionBlock,
  posSectionBounds, nextFreePositionIndex, type TeachPlan, type TeachSource,
} from '../tp/teach';
import { convertUserFrame, convertToolFrame, IDENTITY, type Xyzwpr } from '../tp/frameMath';
import { frameOrIdentity } from '../data/sysFrameParser';
import { boundRobot, profileNamed } from '@core/robotBinding';
import type { CurrentPosition } from '@core/live/types';
import { diffProgram } from '../tools/backupDiff';
import { gated } from '@core/experimental';
import { checkPushGate, captureRobotCopy, completePush, writeWorkingCopy, withSyncLock, recordPushBackup, readPushBackup, recordSnapshotFile, comparedChanged, type PullAfterPush, type CompletePushResult } from '@core/snapshotSync';
import { isFileDirty } from '@core/gitAware';
import { fetchControllerErrors } from '@core/syncCommands';
import { historyStamp, ROBOT_DIR, SNAPSHOT_HISTORY_DIR, type VerbatimDiff, type RobotMarker } from '@core/robotContainers';
import { ORDER_FILE, ASCII_UPLOAD, ASCII_PROGRAM_LOADER, readControllerOptions, canLoadAscii } from './controllerOptions';
import { commandRegistrar } from '@core/commandBoundary';
import { sendFileRefusal } from './sendFile';
import { passWriteGate, type WriteGateHost, type WriteState } from '@core/live/writeGate';
import { chooseWrite } from '@core/live/confirmWrite';
import { compiledForm, onRobot, putBackAfterRefusal, refusalFromAlarms, refusedWords, sessionFallbackIo, type KeptCopy, type PutBackIo, type PutBackResult, type Refusal, type SessionIo } from './putBack';

export function registerEditorCommands(ctx: vscode.ExtensionContext, s: FanucServices, robots: RobotManager) {
  const reg = commandRegistrar(ctx, s.output);
  keptRoot = path.join(ctx.globalStorageUri.fsPath, 'kept-before-send');

  // Teach from PR[n] reads the backup's posreg.va, not the robot, so it stays on without the
  // experimental switch; everything else here talks to a controller.
  reg('robotCode.tp.teachPosition', gated((arg?: number | vscode.Uri) => teachFromRobot(ctx, s, robots, typeof arg === 'number' ? arg : undefined)));
  reg('robotCode.tp.teachFromPosReg', (arg?: number) => teachFromPosReg(s, typeof arg === 'number' ? arg : undefined));
  reg('robotCode.tp.recordPosition', gated(() => recordPosition(ctx, s, robots)));
  reg('robotCode.sync.pushFile', gated((uri?: vscode.Uri) => uploadProgram(s, robots, uri)));
  reg('robotCode.sync.restorePrePush', gated((uri?: vscode.Uri) => restorePrePush(s, robots, uri)));
  const live = new LiveEdit(s, robots);
  ctx.subscriptions.push(live);
  reg('robotCode.live.liveEdit', gated((uri?: vscode.Uri) => live.toggle(uri)));
  // Send File to Robot: Push under the name people look for, on any TP editor (sendFile.ts)
  reg('robotCode.live.sendFile', async (uri?: vscode.Uri) => {
    const target = uri instanceof vscode.Uri ? uri : vscode.window.activeTextEditor?.document.uri;
    const why = target ? sendFileRefusal(path.basename(target.path)) : 'Open the TP (.ls) program to send first.';
    if (why) { vscode.window.showInformationMessage(why); return; }
    await vscode.commands.executeCommand('robotCode.sync.pushFile', target);
  });

  /**
   * Hidden: what a teach WOULD do, without doing it or asking.
   *
   * The confirmation dialogs make the teach flow impossible to drive from a test, and the
   * thing most worth testing is the refusal — that a reading taken in the robot's active
   * frame is recognised as not belonging to a point taught in another one. This returns
   * the plan so the smoke test can assert that against a real controller's `CURPOS.DG`
   * instead of a fixture. Also the honest answer to "why won't it let me teach this?".
   */
  reg('robotCode.tp._teachPlan', async (index?: number) => {
    const prepared = await prepareTeach(s, robots, typeof index === 'number' ? index : undefined);
    if (!prepared) return undefined;
    const plan = planTeach(prepared.editor.document.getText(), prepared.index, prepared.source);
    return plan && {
      index: prepared.index, robot: prepared.robot,
      source: { kind: prepared.source.kind, uf: prepared.source.uf, ut: prepared.source.ut, config: prepared.source.config, values: prepared.source.values },
      target: plan.target, blockers: plan.blockers, warnings: plan.warnings,
      changes: plan.changes, configChange: plan.configChange, edits: plan.edits.length,
    };
  });
}

// ---------------------------------------------------------------- teach

async function teachFromRobot(ctx: vscode.ExtensionContext, s: FanucServices, robots: RobotManager, index?: number) {
  const prepared = await prepareTeach(s, robots, index, true);
  if (!prepared) return;
  await applyTeach(prepared.editor, s, robots, prepared.robot, prepared.index, prepared.source, { rewrite: prepared.rewrite, explicitFrames: prepared.explicitFrames });
}

/**
 * Everything a teach needs up to the point of asking: which position, which robot, one
 * `CURPOS.DG` read, and the reading turned into a source. Split out because the plan this
 * produces is worth being able to inspect without applying it — see `robotCode.tp._teachPlan`.
 *
 * Non-interactive (the diagnostic command and the smoke test), the source is in whatever
 * representation and frames the target already has, and the guards in planTeach do the
 * rest. Interactive, the user is asked two things first - cartesian or joint, and which
 * UF/UT to record against - and the reading is converted into that answer.
 */
async function prepareTeach(s: FanucServices, robots: RobotManager, index?: number, interactive = false) {
  const ed = tpEditor(); if (!ed) return undefined;
  const prog = s.tp.get(ed.document);
  const target = await resolvePosition(ed, prog, index);
  if (target === undefined) return undefined;

  const pos = findPosition(prog, target);
  if (!pos) { vscode.window.showWarningMessage(`P[${target}] has no position data in this program.`); return undefined; }
  const group = pos.groups[0];
  const stored: 'joint' | 'cartesian' = group?.kind === 'joint' ? 'joint' : 'cartesian';

  const name = await pickConnected(s, robots, ed.document.uri);
  if (!name) return undefined;

  const current = await readCurrentPosition(robots, name);
  if (!current) return undefined;

  if (!interactive) {
    const source = sourceFromCurrentPosition(current, stored, group?.uf);
    if (!source) {
      vscode.window.showWarningMessage(stored === 'joint'
        ? `${name} did not report joint angles, which P[${target}] is stored as.`
        : `${name} did not report a ${group?.uf === 0 ? 'world' : 'user frame'} position.`);
      return undefined;
    }
    return { editor: ed, robot: name, index: target, source, rewrite: false, explicitFrames: false };
  }

  const choice = await chooseTeachOptions(s, ed.document.uri, target, group, stored, current, name);
  if (!choice) return undefined;
  return { editor: ed, robot: name, index: target, source: choice.source, rewrite: choice.source.kind !== stored, explicitFrames: choice.explicitFrames };
}

/**
 * The two questions: which representation, and which frames.
 *
 * Representation is a real choice because the controller reports both - joint angles and
 * XYZWPR are two readings of the one pose, so no kinematics is involved in picking either.
 * Frames are a real choice because the reading arrives in the robot's ACTIVE UF/UT, and
 * the point may be recorded against any frame the backup knows: converting between two
 * frames in `sysframe.va` is arithmetic (see frameMath.ts), so "keep the point's frames
 * even though the robot is in another one" is an honest option rather than a guess.
 */
async function chooseTeachOptions(
  s: FanucServices, uri: vscode.Uri, index: number,
  group: { kind: 'cartesian' | 'joint' | 'unknown'; uf?: number; ut?: number } | undefined,
  stored: 'joint' | 'cartesian', current: CurrentPosition, robot: string,
): Promise<{ source: TeachSource; explicitFrames: boolean } | undefined> {
  const hasJoint = !!current.joint?.joints.length;
  const hasCart = !!(current.userFrame || current.world);
  // The reading itself, on every choice, so the numbers about to be written are seen
  // before anything is: there is no confirmation step after this.
  const f1 = (n: number) => n.toFixed(1);
  const cartText = (c: { x: number; y: number; z: number; w: number; p: number; r: number; ext: number[] } | undefined) =>
    c ? `X ${f1(c.x)}  Y ${f1(c.y)}  Z ${f1(c.z)}  W ${f1(c.w)}  P ${f1(c.p)}  R ${f1(c.r)}${c.ext.length ? '  E' + c.ext.map((e, i) => `${i + 1} ${f1(e)}`).join(' E') : ''}` : '';
  const jointText = current.joint ? current.joint.joints.map((v, i) => `J${i + 1} ${f1(v)}`).join('  ') + (current.joint.ext.length ? '  E' + current.joint.ext.map((e, i) => `${i + 1} ${f1(e)}`).join(' E') : '') : '';
  const reps = [
    { label: '$(location) Cartesian', description: `X Y Z W P R${stored === 'cartesian' ? ` — how P[${index}] is stored now` : ` — P[${index}] is stored as joint angles and will be REWRITTEN`}`, detail: `robot now (UF ${current.frameNo ?? '?'}/UT ${current.toolNo ?? '?'}): ${cartText(current.userFrame ?? current.world)}`, rep: 'cartesian' as const, ok: hasCart },
    { label: '$(settings) Joint angles', description: `J1…Jn${stored === 'joint' ? ` — how P[${index}] is stored now` : ` — P[${index}] is stored as XYZWPR and will be REWRITTEN`}`, detail: `robot now: ${jointText}`, rep: 'joint' as const, ok: hasJoint },
  ].sort((a, b) => Number(b.rep === stored) - Number(a.rep === stored)).filter(r => r.ok);
  if (!reps.length) { vscode.window.showWarningMessage(`${robot} reported neither joint angles nor a cartesian position.`); return undefined; }
  const rep = await vscode.window.showQuickPick(reps, { title: `Teach P[${index}] from ${robot}`, placeHolder: 'Record the position as…' });
  if (!rep) return undefined;

  if (rep.rep === 'joint') {
    const source = sourceFromCurrentPosition(current, 'joint');
    if (!source) { vscode.window.showWarningMessage(`${robot} did not report joint angles.`); return undefined; }
    return { source, explicitFrames: false };
  }

  const ds = s.data.dataset(uri);
  const frames = ds?.frames, tools = ds?.tools;
  const aUf = current.frameNo, aUt = current.toolNo;
  const known = (uf?: number, ut?: number) => uf !== undefined && ut !== undefined && !!frameOrIdentity(frames, uf) && !!frameOrIdentity(tools, ut);
  type FramePick = vscode.QuickPickItem & { uf?: number; ut?: number; explicit: boolean; choose?: boolean };
  const items: FramePick[] = [];
  // what would be written for a given pair of frames, as a preview line
  const preview = (uf: number, ut: number) => {
    const src = cartesianSourceInFrames(current, uf, ut, frames, tools);
    if ('error' in src) return `cannot convert: ${src.error}`;
    const v = src.values;
    return `writes: X ${f1(v.X)}  Y ${f1(v.Y)}  Z ${f1(v.Z)}  W ${f1(v.W)}  P ${f1(v.P)}  R ${f1(v.R)}`;
  };
  if (group?.uf !== undefined && group.ut !== undefined) {
    const same = group.uf === aUf && group.ut === aUt;
    items.push({
      label: `$(tag) Keep P[${index}]'s frames — UF ${group.uf} / UT ${group.ut}`,
      description: same ? 'the robot is in these frames now'
        : known(aUf, aUt) && known(group.uf, group.ut) ? `converted from the robot's UF ${aUf} / UT ${aUt} using sysframe.va`
        : `needs sysframe.va to convert from the robot's UF ${aUf} / UT ${aUt}`,
      detail: preview(group.uf, group.ut),
      uf: group.uf, ut: group.ut, explicit: false,
    });
  }
  if (aUf !== undefined && aUt !== undefined && (group?.uf !== aUf || group?.ut !== aUt)) {
    items.push({ label: `$(debug-step-into) Robot's active frames — UF ${aUf} / UT ${aUt}`, description: `P[${index}] is relabelled to the frames the robot is in now`, detail: preview(aUf, aUt), uf: aUf, ut: aUt, explicit: true });
  }
  if (frames?.size || tools?.size) items.push({ label: '$(list-selection) Choose UF and UT…', description: 'any frame from sysframe.va; the reading is converted into it', explicit: true, choose: true });
  const fpick = items.length === 1 ? items[0] : await vscode.window.showQuickPick(items, { title: `Teach P[${index}] — frames`, placeHolder: 'Record the position against which frames?' });
  if (!fpick) return undefined;

  let uf = fpick.uf, ut = fpick.ut;
  if (fpick.choose) {
    const describe = (f: Xyzwpr) => `X ${f.x.toFixed(1)}  Y ${f.y.toFixed(1)}  Z ${f.z.toFixed(1)}  W ${f.w.toFixed(1)}  P ${f.p.toFixed(1)}  R ${f.r.toFixed(1)}`;
    const ufPick = await vscode.window.showQuickPick(
      [{ label: 'UF 0', description: 'world', index: 0 }, ...[...(frames?.entries() ?? [])].sort((a, b) => a[0] - b[0]).map(([i, f]) => ({ label: `UF ${i}`, description: `${i === aUf ? 'active now · ' : ''}${describe(f)}`, index: i }))],
      { title: `Teach P[${index}] — user frame`, placeHolder: 'Record against which user frame?', matchOnDescription: true });
    if (!ufPick) return undefined;
    const utPick = await vscode.window.showQuickPick(
      [{ label: 'UT 0', description: 'the faceplate (no tool)', index: 0 }, ...[...(tools?.entries() ?? [])].sort((a, b) => a[0] - b[0]).map(([i, f]) => ({ label: `UT ${i}`, description: `${i === aUt ? 'active now · ' : ''}${describe(f)}`, index: i }))],
      { title: `Teach P[${index}] — tool frame`, placeHolder: 'Record with which tool frame?', matchOnDescription: true });
    if (!utPick) return undefined;
    uf = ufPick.index; ut = utPick.index;
  }
  if (uf === undefined || ut === undefined) return undefined;

  const source = cartesianSourceInFrames(current, uf, ut, frames, tools);
  if ('error' in source) { vscode.window.showWarningMessage(source.error); return undefined; }
  return { source, explicitFrames: fpick.explicit || uf !== group?.uf || ut !== group?.ut };
}

/**
 * The current position expressed in UF `uf` with tool `ut`.
 *
 * Straight from the reading when it is already in those frames (the controller reports the
 * active user frame and world directly). Otherwise through world - `world = UF ∘ P`, so any
 * frame the backup states is one conversion away - and then, if the tool differs, held at
 * the same flange pose and re-expressed for the other tool. Every frame used has to be in
 * `sysframe.va`; a frame the backup does not state is an error, not an identity.
 */
function cartesianSourceInFrames(
  current: CurrentPosition, uf: number, ut: number,
  frames: Map<number, Xyzwpr> | undefined, tools: Map<number, Xyzwpr> | undefined,
): TeachSource | { error: string } {
  const aUf = current.frameNo, aUt = current.toolNo;
  const direct = sourceFromCurrentPosition(current, 'cartesian', uf);
  if (direct && (uf === 0 || uf === aUf) && (aUt === undefined || ut === aUt)) return direct;

  // a base reading in world
  let base = sourceFromCurrentPosition(current, 'cartesian', 0);
  let pose: Xyzwpr;
  if (base) pose = { x: base.values.X, y: base.values.Y, z: base.values.Z, w: base.values.W, p: base.values.P, r: base.values.R };
  else {
    base = sourceFromCurrentPosition(current, 'cartesian', aUf);
    if (!base) return { error: 'The robot did not report a cartesian position.' };
    const active = frameOrIdentity(frames, aUf);
    if (!active) return { error: `The robot is in UF ${aUf}, which is not in sysframe.va for this robot, so the reading cannot be converted out of it.` };
    pose = convertUserFrame({ x: base.values.X, y: base.values.Y, z: base.values.Z, w: base.values.W, p: base.values.P, r: base.values.R }, active, IDENTITY);
  }
  const to = frameOrIdentity(frames, uf);
  if (!to) return { error: `UF ${uf} is not defined in sysframe.va for this robot, so the reading cannot be expressed in it.` };
  pose = convertUserFrame(pose, IDENTITY, to);
  if (aUt !== undefined && ut !== aUt) {
    const from = frameOrIdentity(tools, aUt), toTool = frameOrIdentity(tools, ut);
    if (!from) return { error: `The robot's tool UT ${aUt} is not in sysframe.va for this robot.` };
    if (!toTool) return { error: `UT ${ut} is not defined in sysframe.va for this robot.` };
    pose = convertToolFrame(pose, from, toTool);
  }
  return {
    kind: 'cartesian', uf, ut, config: base.config,
    values: { ...base.values, X: pose.x, Y: pose.y, Z: pose.z, W: pose.w, P: pose.p, R: pose.r },
    origin: `${base.origin.replace(/ \(.*\)$/, '')}, converted to UF ${uf}/UT ${ut} from UF ${aUf ?? '?'}/UT ${aUt ?? '?'}`,
  };
}

async function teachFromPosReg(s: FanucServices, index?: number) {
  const ed = tpEditor(); if (!ed) return;
  const prog = s.tp.get(ed.document);
  const target = await resolvePosition(ed, prog, index);
  if (target === undefined) return;

  // Controller data the editor already has, not a read: this is the path that works with
  // no robot on the network at all.
  const regs = s.data.dataset(ed.document.uri)?.posregs;
  const taught = [...(regs?.values() ?? [])].filter(r => r.group === 1 && r.kind !== 'uninit' && Object.keys(r.values).length);
  if (!taught.length) { vscode.window.showInformationMessage('No taught position registers in the controller data for this program (posreg.va).'); return; }

  const pick = await vscode.window.showQuickPick(
    taught.map(r => ({ label: `PR[${r.index}]${r.comment ? `  ${r.comment}` : ''}`, description: `${r.kind} · UF ${r.uf ?? '?'} UT ${r.ut ?? '?'}`, detail: r.summary, reg: r })),
    { placeHolder: `Teach P[${target}] from which position register?`, matchOnDetail: true });
  if (!pick) return;

  const source = sourceFromPosRegValues(pick.reg);
  if (!source) return;
  await applyTeach(ed, s, undefined, undefined, target, source);
}

/**
 * Confirm and apply. Everything that can make a teach silently wrong has already been
 * turned into a blocker by planTeach; this decides what the user is allowed to wave
 * through and what is simply not possible.
 */
async function applyTeach(
  ed: vscode.TextEditor, s: FanucServices, robots: RobotManager | undefined, robot: string | undefined,
  index: number, source: TeachSource, opts: { rewrite?: boolean; explicitFrames?: boolean } = {},
) {
  if (opts.rewrite) { await rewriteRepresentation(ed, s, robots, robot, index, source, 'representation'); return; }

  // Frames the user chose on purpose are not a mismatch to be caught; the point is
  // relabelled to them and the reading was converted into them upstream.
  let plan = planTeach(ed.document.getText(), index, source, { retargetFrames: opts.explicitFrames });
  if (!plan) { vscode.window.showWarningMessage(`P[${index}] is not in this program.`); return; }

  // An untaught point (`UF : F`, `********`) has nothing to edit in place: the block is
  // written afresh from the reading, which is exactly what teaching it means.
  if (plan.blockers.some(b => b.includes('no axis values'))) { await rewriteRepresentation(ed, s, robots, robot, index, source, 'untaught'); return; }

  // A representation mismatch is not an override, it is an impossibility: turning joint
  // angles into XYZWPR needs the robot's kinematic model, which is not in a backup.
  const impossible = plan.blockers.filter(b => /needs the robot's kinematics|no axis values/.test(b));
  if (impossible.length) { await vscode.window.showWarningMessage(impossible[0], { modal: true }); return; }

  if (plan.blockers.length) {
    const frameOnly = plan.blockers.every(b => /user frame|tool frame/.test(b));
    const choices = frameOnly && source.uf !== undefined && source.ut !== undefined
      ? [`Teach anyway, keep UF ${plan.target.uf}/UT ${plan.target.ut}`, `Teach and retarget to UF ${source.uf}/UT ${source.ut}`]
      : ['Teach anyway'];
    const pick = await vscode.window.showWarningMessage(
      `Teaching P[${index}] from ${source.origin} looks wrong.`,
      { modal: true, detail: plan.blockers.join('\n\n') },
      ...choices);
    if (!pick) return;
    plan = planTeach(ed.document.getText(), index, source, { retargetFrames: pick.startsWith('Teach and retarget') })!;
  }

  if (!plan.edits.length) {
    vscode.window.setStatusBarMessage(`$(check) P[${index}] already matches ${source.origin} to the precision stored in the file`, 5000);
    return;
  }

  // No confirmation here, on purpose: everything that could make the teach WRONG was
  // already refused or asked about above, and what remains is an edit to a text file that
  // one Ctrl+Z reverses. A modal for that was a click on every point. The full change list
  // goes to the output channel and the toast offers Undo.
  const applied = await ed.edit(b => {
    for (const e of plan.edits) b.replace(new vscode.Range(e.line, e.col, e.line, e.col + e.len), e.newText);
  });
  if (!applied) { vscode.window.showErrorMessage(`Could not edit P[${index}] — the file may have changed.`); return; }

  const line = [
    `taught P[${index}] from ${source.origin}:`,
    ...describeChanges(plan).split('\n').map(l => `  ${l}`),
  ].join('\n');
  if (robots && robot) robots.log(robot, line);
  else s.output.appendLine(`[${new Date().toLocaleTimeString()}] ${line}`);

  const moved = plan.changes.filter(c => c.unit === 'mm');
  const dist = Math.hypot(...['X', 'Y', 'Z'].map(a => moved.find(c => c.axis === a)?.delta ?? 0));
  const brief = plan.changes.slice(0, 6).map(c => `${c.axis} ${c.delta >= 0 ? '+' : ''}${round(c.delta)}`).join('  ') + (plan.changes.length > 6 ? ' …' : '');
  vscode.window.setStatusBarMessage(`$(edit) P[${index}] taught · ${brief}${dist ? ` · moved ${round(dist)} mm` : ''} · undo restores it`, 8000);
  const doc = ed.document;
  void vscode.window.showInformationMessage(
    `P[${index}] taught from ${source.origin.replace(/ \(.*\)$/, '')}: ${brief}${dist ? ` · moved ${round(dist)} mm` : ''}${plan.configChange ? ` · CONFIG → '${plan.configChange.to}'` : ''}${plan.warnings.length ? ` · ${plan.warnings.length} note${plan.warnings.length === 1 ? '' : 's'}` : ''}`,
    'Undo', 'Details',
  ).then(async pick => {
    if (pick === 'Details') s.output.show(true);
    if (pick === 'Undo') { await vscode.window.showTextDocument(doc, { preserveFocus: false }); await vscode.commands.executeCommand('undo'); }
  });
}

/**
 * Cartesian ↔ joint: the block is re-emitted rather than edited, so it gets its own
 * confirmation that shows the whole new block. Nothing is converted - the reading already
 * carries both forms - but the old numbers are gone afterwards, which is worth seeing.
 */
async function rewriteRepresentation(ed: vscode.TextEditor, s: FanucServices, robots: RobotManager | undefined, robot: string | undefined, index: number, source: TeachSource, why: 'representation' | 'untaught') {
  const rw = planRewriteBlock(ed.document.getText(), index, source);
  if (!rw) { vscode.window.showWarningMessage(`P[${index}] is not in this program.`); return; }
  if (rw.blockers.length) { await vscode.window.showWarningMessage(`P[${index}] cannot be rewritten.`, { modal: true, detail: rw.blockers.join('\n\n') }); return; }
  const as = source.kind === 'joint' ? 'joint angles' : 'XYZWPR';
  const ok = await vscode.window.showWarningMessage(
    why === 'untaught' ? `Teach the untaught P[${index}] as ${as} from ${source.origin}?` : `Rewrite P[${index}] as ${as} from ${source.origin}?`,
    {
      modal: true,
      detail: [
        why === 'untaught' ? `P[${index}] has never been taught (UF/UT "F", values "********"). Its block becomes:` : `P[${index}] is stored the other way round today. Its whole block is replaced with:`,
        '',
        rw.newText,
        '',
        source.kind === 'joint'
          ? 'Joint angles describe the arm, not a place: this point no longer follows a user frame. The UF/UT written are the ones the robot reported.'
          : `Recorded against UF ${source.uf ?? '?'} / UT ${source.ut ?? '?'}.`,
        '',
        'The program file changes; the robot does not. Undo puts it back.',
      ].join('\n'),
    },
    `Rewrite P[${index}]`);
  if (!ok) return;
  const applied = await ed.edit(b => b.replace(new vscode.Range(rw.line, 0, rw.endLine, ed.document.lineAt(rw.endLine).text.length), rw.newText));
  if (!applied) { vscode.window.showErrorMessage(`Could not rewrite P[${index}] — the file may have changed.`); return; }
  const line = `rewrote P[${index}] as ${as} from ${source.origin}`;
  if (robots && robot) robots.log(robot, line); else s.output.appendLine(`[${new Date().toLocaleTimeString()}] ${line}`);
  vscode.window.setStatusBarMessage(`$(edit) P[${index}] rewritten as ${as} · undo restores it`, 8000);
}

function describeChanges(plan: TeachPlan): string {
  const rows = plan.changes.map(c =>
    `${c.axis.padEnd(3)} ${String(c.from).padStart(11)}  →  ${String(c.to).padStart(11)}   ${c.delta >= 0 ? '+' : ''}${round(c.delta)} ${c.unit}`);
  const dist = Math.hypot(...['X', 'Y', 'Z'].map(a => plan.changes.find(c => c.axis === a)?.delta ?? 0));
  const out = [
    `UF ${plan.target.uf ?? '?'} · UT ${plan.target.ut ?? '?'} · ${plan.target.kind}`,
    '',
    ...rows,
  ];
  if (dist) out.push('', `Tool centre point moves ${round(dist)} mm.`);
  if (plan.configChange) out.push('', `Arm configuration: '${plan.configChange.from}' → '${plan.configChange.to}'`);
  if (plan.warnings.length) out.push('', ...plan.warnings);
  out.push('', 'The program file changes; the robot does not. Undo puts it back.');
  return out.join('\n');
}

// ---------------------------------------------------------------- record a new position

async function recordPosition(ctx: vscode.ExtensionContext, s: FanucServices, robots: RobotManager) {
  const ed = tpEditor(); if (!ed) return;
  const prog = s.tp.get(ed.document);
  if (!posSectionBounds(ed.document.getText())) { vscode.window.showWarningMessage('This program has no /POS section to record into.'); return; }

  const name = await pickConnected(s, robots, ed.document.uri);
  if (!name) return;

  const current = await readCurrentPosition(robots, name);
  if (!current) return;

  // A new point matches the program it is joining, not the robot's mood: if every other
  // position in the file is joint-taught, so is this one.
  const houseKind = prog.positions[0]?.groups[0]?.kind === 'joint' ? 'joint' : 'cartesian';
  const houseUf = prog.positions[0]?.groups[0]?.uf;
  const source = sourceFromCurrentPosition(current, houseKind, houseUf);
  if (!source) { vscode.window.showWarningMessage(`${name} did not report a ${houseKind} position.`); return; }

  if (houseUf !== undefined && source.uf !== undefined && houseUf !== source.uf) {
    const go = await vscode.window.showWarningMessage(
      `The robot is in user frame ${source.uf}; the other points in this program are taught in UF ${houseUf}.`,
      { modal: true, detail: 'The new point will be recorded in the frame the robot is actually in, so it will not match its neighbours.' },
      'Record anyway');
    if (!go) return;
  }

  const index = nextFreePositionIndex(prog.positions.map(p => p.index));
  const comment = await vscode.window.showInputBox({ prompt: `Comment for P[${index}] (optional, 16 characters on the pendant)`, validateInput: v => v.length > 16 ? 'Pendant shows 16 characters' : undefined });
  if (comment === undefined) return;

  const motion = await vscode.window.showQuickPick([
    { label: `J P[${index}] 100% FINE`, description: 'joint move, insert at the cursor', text: `J P[${index}] 100% FINE` },
    { label: `L P[${index}] 500mm/sec CNT100`, description: 'linear move, insert at the cursor', text: `L P[${index}] 500mm/sec CNT100` },
    { label: 'Position data only', description: 'add the point, do not insert a motion line', text: '' },
  ], { placeHolder: `Record P[${index}] as` });
  if (!motion) return;

  // Re-read the section bounds now, not before the prompts: the user has been through a
  // robot read, an input box and a quick pick, and may well have typed in the file.
  const bounds = posSectionBounds(ed.document.getText());
  if (!bounds) { vscode.window.showWarningMessage('The /POS section has gone; nothing was inserted.'); return; }
  const block = buildPositionBlock(ed.document.getText(), index, source, comment || undefined);
  const cursor = ed.selection.active.line;

  const applied = await ed.edit(b => {
    // Both offsets are against the original document — VS Code applies one edit batch, so
    // inserting above /END does not move the cursor line out from under the other insert.
    // The motion line goes in bare: renumber gives it its number and hugs it to the colon,
    // which is how the controller writes motion lines (`   1:L P[1] 2000mm/sec FINE   ;`).
    if (motion.text) b.insert(new vscode.Position(cursor, 0), `${motion.text} ;\n`);
    b.insert(new vscode.Position(bounds.end, 0), `${block}\n`);
  });
  if (!applied) { vscode.window.showErrorMessage('Could not insert the position.'); return; }

  if (motion.text) await vscode.commands.executeCommand('robotCode.tp.renumber');
  robots.log(name, `recorded P[${index}] from current position (${source.kind}, UF ${source.uf ?? '?'}, UT ${source.ut ?? '?'})`);
  vscode.window.setStatusBarMessage(`$(add) P[${index}] recorded from ${name}`, 6000);
}

// ---------------------------------------------------------------- push (the one write)

/** the open local `.ls`, the connected robot it belongs to, and the program's name on the device */
async function localProgram(s: FanucServices, robots: RobotManager, uri?: vscode.Uri): Promise<{ target: vscode.Uri; doc: vscode.TextDocument; name: string; progName: string } | undefined> {
  const target = uri instanceof vscode.Uri ? uri : vscode.window.activeTextEditor?.document.uri;
  if (!target || !/\.ls$/i.test(target.path)) { vscode.window.showInformationMessage('Open a TP (.ls) program first.'); return undefined; }
  if (target.scheme !== 'file') { vscode.window.showInformationMessage('That program is the robot\'s own copy. Download it (Ctrl+Alt+W) to get a local file to work on.'); return undefined; }
  const name = await pickConnected(s, robots, target);
  if (!name) return undefined;
  const doc = await vscode.workspace.openTextDocument(target);
  const progName = (s.tp.get(doc).header.name ?? path.basename(target.fsPath).replace(/\.[^.]+$/, '')).toUpperCase();
  return { target, doc, name, progName };
}

/**
 * Ctrl+Alt+Shift+U: the open program onto the robot (beta list 2, item 6). The one command
 * in this extension that writes to a controller, and it is guarded three ways: it must be
 * switched on (`robotCode.live.upload`), the file is saved and parsed first, and a modal
 * names the robot, the device and the program before anything is sent. A program the
 * controller reports as running or paused is refused here rather than by the controller.
 * Afterwards the program is read back once and compared, so the message says whether
 * what is on the robot is what was sent.
 */
/** What the write gate knows about a FANUC robot: uploads on, RUKUS's lock, a confirmation already given. */
function fanucWriteState(s: FanucServices, name: string, confirmed: boolean): WriteState {
  return {
    notAllowed: config<boolean>('live.upload', false) ? undefined : `Uploading to robots is off, so nothing was sent to ${name}. Turn on robotCode.live.upload to allow it.`,
    locked: s.rukus?.available ? s.rukus.robot(name)?.isWriteLocked === true : false,
    confirmed,
  };
}

/** The write gate's host for FANUC: the confirmation with Cancel selected first, and the robot's log. `other` is a way out that writes nothing. */
function fanucGateHost(robots: RobotManager, other?: { label: string; command: string }): WriteGateHost {
  return {
    confirm: async (question, detail, action) => {
      const pick = await chooseWrite(question, detail, action, other ? [other.label] : []);
      if (other && pick === other.label) await vscode.commands.executeCommand(other.command);
      return pick === action;
    },
    log: (robot, line) => robots.log(robot, line),
  };
}

/** Uploads are off until the user turns them on; say so, with the way to the setting. */
function uploadsOff(what: string): void {
  const open = 'Open Setting';
  void vscode.window.showInformationMessage(`Uploading to robots is off, so ${what}. Turn on robotCode.live.upload to allow it.`, open)
    .then(b => { if (b === open) void vscode.commands.executeCommand('workbench.action.openSettings', 'robotCode.live.upload'); });
}

async function uploadProgram(s: FanucServices, robots: RobotManager, uri?: vscode.Uri) {
  if (!config<boolean>('live.upload', false)) { uploadsOff('nothing was sent'); return; }
  const lp = await localProgram(s, robots, uri);
  if (!lp) return;
  await sendProgram(s, robots, lp.doc, lp.name, { confirm: true });
}

/** What one push did, from inside the single session. */
type PushRun =
  | { kind: 'done'; result: CompletePushResult }
  | { kind: 'refused'; message: string; log?: string }
  | { kind: 'cancelled' }
  | { kind: 'conflict'; robotText: string; diff: VerbatimDiff }
  | { kind: 'rejected'; refused: SendRefused };

/**
 * The upload itself, shared by Upload Program (asks first) and Live Edit (asks once, when
 * switched on). The modal comes first; then ONE FTP session does the preflight, the gate read
 * (which is also the pre-push backup), the write, the read-back and the compiled partner.
 * The gate compares normalized, so line numbers and metadata are not a conflict. Cancel is
 * honoured before the write (nothing sent); after it, only the final pull can be skipped, and
 * that prompts a revert.
 * Returns true when the controller took it.
 */
async function sendProgram(s: FanucServices, robots: RobotManager, doc: vscode.TextDocument, name: string, opts: { confirm: boolean; quiet?: boolean }): Promise<boolean> {
  const target = doc.uri;
  const c = robots.get(name);
  if (!c || c.state !== 'connected') { vscode.window.showWarningMessage(`${name} is not connected.`); return false; }
  const progName = (s.tp.get(doc).header.name ?? path.basename(target.fsPath).replace(/\.[^.]+$/, '')).toUpperCase();
  if (doc.isDirty && !(await doc.save())) { vscode.window.showWarningMessage(`${path.basename(target.fsPath)} could not be saved, so it was not uploaded.`); return false; }
  const prog = s.tp.get(doc);
  if (prog.sections.mn === undefined || !prog.header.name) { vscode.window.showWarningMessage(`${path.basename(target.fsPath)} does not read as a TP program (no /PROG name or no /MN section), so it was not uploaded.`); return false; }
  const diags = vscode.languages.getDiagnostics(target).filter(d => d.severity === vscode.DiagnosticSeverity.Error);
  const file = `${progName}.LS`;
  // RUKUS's write lock on the robot holds here too: a robot locked in RUKUS takes no program
  // from the editor either, and the refusal goes into RUKUS's audit log like RUKUS's own.
  const audit = (result: 'Ok' | 'Failed' | 'Refused', durationMs: number, extra: { error?: string; newValue?: string } = {}) => {
    const r = s.rukus;
    if (!r?.available || !r.dataRoot) return;
    try { appendAudit(r.dataRoot.root, { robotName: name, robotAddress: c.profile.host, targetKind: 'Program', targetAddress: `${c.profile.device}${file}`, targetLabel: vscode.workspace.asRelativePath(target), result, origin: opts.confirm ? 'RobotCode/UploadProgram' : 'RobotCode/LiveEdit', durationMs, machineName: os.hostname(), windowsUser: os.userInfo().username, ...extra }); }
    catch (e: any) { robots.log(name, `audit log: could not write to RUKUS's WriteAuditLog.jsonl: ${e?.message ?? e}`); }
  };
  const marker = s.containers.markerForRobot(name);
  const lockKey = marker ? marker.root.toLowerCase() : `robot:${name.toLowerCase()}`;
  const preBackup = config<boolean>('containers.prePushBackup', true);
  const guard = config<boolean>('containers.guardUpload', true);
  // `containers.gitAware`: note uncommitted changes before the modal. The git call never blocks
  // the push on its own - a missing git or a file outside a repository reads as "clean".
  const dirty = config<boolean>('containers.gitAware', false) && marker
    ? await isFileDirty(path.dirname(target.fsPath), target.fsPath)
    : false;
  const gitNote = dirty ? '\n\nThis program has uncommitted changes in your git repository.' : '';
  // the write gate: uploads on, not write-locked in RUKUS, confirmed (Cancel first), logged
  const kind = targetKindLabel(targetKindOfHost(c.profile.host));
  const gate = await passWriteGate({
    action: 'Upload', object: `${file} to ${c.profile.device}`, robot: { name, host: c.profile.host },
    detail: `${kind} controller ${name}${kind === 'Virtual' ? ' (on this PC)' : ''}. If a program of that name already exists it is replaced (its current copy is kept on this PC first, and put back if the controller refuses the new one); otherwise it is created. The controller compiles it as it lands and refuses it if the program is selected on the pendant or write-protected.${diags.length ? `\nThis file has ${diags.length} error${diags.length === 1 ? '' : 's'} in Problems.` : ''}${gitNote ? '\nThis program has uncommitted changes in your git repository.' : ''}\nNothing else on the robot changes.`,
  }, fanucWriteState(s, name, !opts.confirm), fanucGateHost(robots, dirty ? { label: 'Open Source Control', command: 'workbench.view.scm' } : undefined));
  if (!gate.pass) {
    if (gate.reason) { audit('Refused', 0, { error: gate.reason }); vscode.window.showWarningMessage(gate.reason); }
    return false;
  }
  let text = '';
  let data = Buffer.alloc(0);
  let started = Date.now();
  let digest = '';
  const policy = config<PullAfterPush>('containers.pullAfterPush', 'always');
  // A source push can skip the compiled partner separately; the general setting still wins.
  const sourcePush = /\.(ls|kl)$/i.test(file);
  const partner = config<string>('containers.pullPartnerAfterPush', 'always') !== 'never'
    && (!sourcePush || config<boolean>('containers.pullCompiledAfterSourcePush', true));
  let run: PushRun | undefined;
  try {
    run = await robots.withTransfer(name,
      { kind: 'push', label: `Push ${progName} → ${name}`, file },
      async (signal, item) => vscode.window.withProgress(
        { location: opts.quiet ? vscode.ProgressLocation.Window : vscode.ProgressLocation.Notification, title: `Pushing ${progName} to ${name}`, cancellable: true },
        (progress, token) => {
          const cancelled = () => signal.aborted || token.isCancellationRequested;
          const report = (message: string) => { item.report(message); progress.report({ message }); };
          return withSyncLock(lockKey, () => robots.withSession(c.profile, c.profile.device, async (session): Promise<PushRun> => {
            // A queued push may outlive the editor: read the file as it is when the entry starts.
            const liveDoc = vscode.workspace.textDocuments.find(d => d.uri.toString() === target.toString())
              ?? await vscode.workspace.openTextDocument(target);
            if (liveDoc.isDirty && !(await liveDoc.save())) return { kind: 'refused', message: `${path.basename(target.fsPath)} could not be saved, so it was not uploaded.` };
            text = liveDoc.getText();
            data = Buffer.from(text.replace(/\r?\n/g, '\r\n'), 'latin1');
            started = Date.now();
            digest = createHash('sha256').update(data).digest('hex').slice(0, 16);
            const proto = session.protocol.toUpperCase();
            const refuse = (message: string, log?: string): PushRun => { item.fail(message); if (log) robots.log(name, log); return { kind: 'refused', message }; };
            report(`Checking ${name} (${proto})`);
            // Is the controller at this address still the profile's? Two can share an address; the F number decides.
            try { await robots.verifyIdentity(name, session); }
            catch (e: any) { return refuse(`Nothing was uploaded. ${e?.message ?? e}`, `UPLOAD ${file} REFUSED: ${e?.message ?? e}`); }
            // Read the task states now (one small file), so the guard does not depend on someone
            // having pressed Get on the robot page; a read that fails leaves the controller's own
            // refusal as the guard.
            await robots.fetch(name, ['tasks'], session).catch(() => undefined);
            const active = robots.activeTpTasks().find(t => t.robot === name && t.task.stack.some(f => f.program.toUpperCase() === progName));
            if (active) return refuse(`${progName} is ${active.task.status.toLowerCase()} on ${name} (task ${active.task.taskNo}, line ${active.task.current?.line}). The controller will not take a program that is running or paused; abort it on the pendant first.`);
            // A .LS only loads on a controller with Ascii Upload (R507) or Ascii Program Loader (R796).
            const options = await readControllerOptions({ readText: (_p, f, d) => robots.readText(c.profile, f, d ?? c.profile.device, session) }, c.profile);
            if (options && !canLoadAscii(options)) {
              return refuse(`${name} has neither Ascii Upload (${ASCII_UPLOAD}) nor Ascii Program Loader (${ASCII_PROGRAM_LOADER}), so it cannot load a .LS program and nothing was sent. Load it as a compiled .TP (e.g. from ROBOGUIDE or a backup), or have one of the options added to the controller.`, `UPLOAD ${file} REFUSED: ${ORDER_FILE} lists neither ${ASCII_UPLOAD} (Ascii Upload) nor ${ASCII_PROGRAM_LOADER} (Ascii Program Loader)`);
            }
            if (cancelled()) return { kind: 'cancelled' };
            // The push gate, normalized: line numbers and metadata are irrelevant; a real text
            // change on the robot still holds the push. This read is also the pre-push backup.
            report(`Reading ${file} (${proto})`);
            const gate = marker && (guard || preBackup)
              ? await checkPushGate(s, marker, c, file, target.fsPath, { session, normalized: true })
              : undefined;
            if (gate?.kind === 'error') {
              const hint = connectionHint(gate.error, c.profile);
              return refuse(`${name} did not report its copy of ${progName}: ${gate.error}.${hint ? ` ${hint}` : ''} The push is held; nothing is sent until the robot's copy can be read.`);
            }
            if (gate?.kind === 'conflict') {
              // Close the session before the dialog: the queue entry stays active.
              if (guard) return { kind: 'conflict', robotText: gate.robotText, diff: gate.diff };
              robots.log(name, `gate: ${file} differs on the robot (guard is off) - continuing`);
            }
            item.technical(gate?.kind === 'ok' ? 'compare: normalized equal' : gate?.kind === 'no-snapshot' ? 'compare: no snapshot yet' : `compare: ${gate && 'diff' in gate ? gate.diff.changed + gate.diff.added + gate.diff.deleted : 0} line(s) differ`);
            // the copy just read says it is write-protected: the controller would refuse it
            if ((gate?.kind === 'ok' || gate?.kind === 'no-snapshot') && WRITE_PROTECTED.test(gate.robotText)) {
              return refuse(`${progName} is write-protected on ${name} (PROTECT = READ), so the controller would refuse it and nothing was sent. Turn Write protect OFF on the pendant (SELECT, ${progName}, DETAIL), then push again.`, `UPLOAD ${file} REFUSED: ${progName} is write-protected on ${name} (PROTECT = READ)`);
            }
            if (marker && preBackup && gate && 'robotText' in gate) {
              try { recordPushBackup(marker.root, file, gate.robotText, { robot: name, host: c.profile.host, device: c.profile.device }); item.technical(`backup: write .robocode-robot/push-backup/${file}`); }
              catch (e: any) { robots.log(name, `push backup: ${e?.message ?? e}`); }
            }
            if (gate?.kind === 'no-snapshot' && marker) {
              // no baseline yet: the robot's current copy becomes the first snapshot entry
              const snapPath = captureRobotCopy(s, marker, file, gate.robotText);
              await s.index.refreshUri(vscode.Uri.file(snapPath));
              await s.containers.refresh();
              comparedChanged.fire();
            }
            if (cancelled()) return { kind: 'cancelled' };
            // Keep the robot's current program first: a refused .LS takes it off the robot.
            report(`Keeping ${name}'s copy of ${progName} (${proto})`);
            const keep = await keepBeforeSend(robots, c.profile, session, file, gate && 'robotText' in gate ? gate.robotText : undefined);
            if ('refuse' in keep) return refuse(keep.refuse, `UPLOAD ${file} REFUSED: ${keep.refuse}`);
            if (keep.dir) item.technical(`kept: ${keep.kept.map(k => k.file).join(', ')} in ${keep.dir}`);
            if (cancelled()) return { kind: 'cancelled' };
            report(`Uploading ${file} (${proto})`);
            // From here the write is never aborted; a cancel only reaches the final pull.
            const refused = await sendKeepingProgram(robots, c.profile, session, file, data, keep, report);
            if (refused) { item.fail(`${name} refused ${file}`); return { kind: 'rejected', refused }; }
            audit('Ok', Date.now() - started, { newValue: `${data.length} bytes sha256:${digest}` });
            robots.log(name, `UPLOAD ${file} (${data.length} bytes) to ${c.profile.device} over ${proto} - ${vscode.workspace.asRelativePath(target)}${opts.confirm ? '' : ' (live edit)'}${session.fallback ? ' (fallback)' : ''}`);
            if (!marker) {
              report(`Verifying the controller's copy (${proto})`);
              const back = await robots.readText(c.profile, file, c.profile.device, session);
              const change = diffProgram(progName, name, target.fsPath, back, text);
              const verdict = !change ? 'read back identical' : change.kind === 'positions-only' ? `read back: ${change.positions.length} position(s) differ` : `read back: ${change.linesAdded} line(s) added, ${change.linesRemoved} removed on the controller's copy`;
              return { kind: 'done', result: { ok: true, identical: !change, metadataOnly: false, normalizedDiffers: !!change, pulled: false, decision: 'off' as const, robotText: back, verdict } };
            }
            const res = await completePush(s, marker, c, file, text, {
              pull: policy, explicit: opts.confirm, workingPath: target.fsPath, preserveFocus: !!opts.quiet,
              onPhase: message => { item.report(message); progress.report({ message }); },
              session, partner, cancelPull: () => cancelled(),
            });
            if (!res.ok) item.fail('could not verify the controller copy');
            if (res.ok) {
              for (const p of res.snapshotPaths ?? []) await s.index.refreshUri(vscode.Uri.file(p));
              await s.containers.refresh();
              comparedChanged.fire();
            }
            return { kind: 'done', result: res };
          }, { write: true })).then(async (result): Promise<PushRun> => {
            if (result.kind !== 'conflict') return result;
            item.waiting('Waiting for your decision');
            await handlePushConflict(s, marker!, name, file, doc, result.robotText, result.diff, {
              onPhase: message => { item.running(message); progress.report({ message }); },
              signal,
            });
            return { kind: 'conflict', robotText: result.robotText, diff: result.diff };
          });
        }));
  } catch (e: any) {
    if (e?.name === 'AbortError' || /aborted/i.test(e?.message ?? '')) {
      vscode.window.setStatusBarMessage('$(circle-slash) Push cancelled - nothing was written', 6000);
      return false;
    }
    audit('Failed', Date.now() - started, { error: e?.message ?? String(e), newValue: `${data.length} bytes sha256:${digest}` });
    robots.log(name, `UPLOAD ${file} FAILED: ${e?.message ?? e}`);
    await reportPushFailure(s, c, file, e?.message ?? String(e));
    return false;
  }
  if (!run || run.kind === 'cancelled') {
    vscode.window.setStatusBarMessage(`$(circle-slash) Push cancelled - nothing was written`, 6000);
    return false;
  }
  if (run.kind === 'refused') {
    audit('Refused', Date.now() - started, { error: run.message });
    if (run.log) robots.log(name, run.log);
    vscode.window.showWarningMessage(run.message);
    return false;
  }
  if (run.kind === 'rejected') {
    audit('Failed', Date.now() - started, { error: run.refused.refusal?.alarms ?? run.refused.error, newValue: `${data.length} bytes sha256:${digest}` });
    await showRefused(s, c.profile, target, file, progName, run.refused);
    return false;
  }
  if (run.kind === 'conflict') return false;
  const done = run.result;
  const { verdict, pulled, decision, robotText } = done;
  robots.log(name, `upload ${file}: ${verdict}${pulled ? ' (workspace updated)' : ''}`);
  if (!done.ok) {
    // The write was sent but the read-back failed: say so, and offer the backup.
    const pick = await vscode.window.showWarningMessage(
      `${progName} was sent to ${name}, but its copy could not be read back (${verdict}). It may have landed; check before trusting it.`,
      'Restore Pre-Push Copy', 'Open Output');
    if (pick === 'Restore Pre-Push Copy') await restorePrePush(s, robots, target);
    else if (pick === 'Open Output') s.output.show(true);
    return true;
  }
  // The pull is the last step: only its failure or a cancel prompts a revert.
  if (done.pullError) {
    const why = done.pullError === 'cancelled' ? 'the final sync to your working file was cancelled' : `the final sync to your working file failed (${done.pullError})`;
    const pick = await vscode.window.showWarningMessage(
      `${progName} is on ${name}, but ${why}. Revert the push on the robot?`,
      'Revert Push', 'Keep');
    if (pick === 'Revert Push') await restorePrePush(s, robots, target);
    return true;
  }
  const summary = `${progName} is on ${name} - ${verdict}${pulled ? ' · workspace updated' : ''} · FTP`;
  if (opts.quiet) {
    // live edit: quiet, status bar only
    vscode.window.setStatusBarMessage(`$(cloud-upload) ${summary}`, 8000);
  } else if (pulled && done.normalizedDiffers) {
    // The controller rewrote something the normalized compare counts (line numbers, variable
    // labels, real edits) - not merely a re-stamped DATE/MODIFIED, which is already reported as
    // identical. The working file was synced to the controller's copy; say so and let them look.
    const pick = await vscode.window.showWarningMessage(
      `${progName} pushed to ${name}. The controller's copy differs from what you sent (${verdict}), so the working file was synced to the controller's copy. Ctrl+Z undoes it.`,
      'Show Diff', 'Compare with Snapshot');
    if (pick === 'Show Diff' && robotText !== undefined) await showSentVsControllerDiff(progName, text, robotText);
    else if (pick === 'Compare with Snapshot') void vscode.commands.executeCommand('robotCode.sync.compareFile', target);
  } else if (pulled) {
    // normalized-identical (a metadata-only round trip is identical too): nothing to report
    vscode.window.setStatusBarMessage(`$(cloud-upload) ${summary}`, 8000);
  } else if (decision === 'keep' && robotText !== undefined) {
    const pick = await vscode.window.showWarningMessage(
      `${progName} is on ${name}, but the controller's copy differs from what you sent (${verdict}). Your working file was left unchanged.`,
      'Pull Robot Copy', 'Show Diff');
    if (pick === 'Pull Robot Copy') {
      await writeWorkingCopy(target, robotText, '\n', { stripListingStates: config<boolean>('tp.stripListingStatesOnPull', false) });
      await s.index.refreshUri(target);
      comparedChanged.fire();
      vscode.window.setStatusBarMessage(`$(cloud-upload) ${progName}: working copy synced to ${name}'s copy · Ctrl+Z undoes it`, 8000);
    } else if (pick === 'Show Diff') {
      await showSentVsControllerDiff(progName, text, robotText);
    }
  } else if (done.normalizedDiffers) {
    // `pullAfterPush: never`: the push succeeded, the read-back is different, and the working
    // file was intentionally left alone. Warn only.
    const pick = await vscode.window.showWarningMessage(
      `${progName} is on ${name}, but the controller's copy differs from what you sent (${verdict}). Your working file was left unchanged.`,
      'Show Diff');
    if (pick === 'Show Diff' && robotText !== undefined) await showSentVsControllerDiff(progName, text, robotText);
  } else {
    vscode.window.setStatusBarMessage(`$(cloud-upload) ${summary}`, 8000);
  }
  return true;
}

/**
 * Put the pre-push copy back on the controller. This is the recovery for a push whose final
 * pull failed or was cancelled, and it is also a normal command. The working file is left as
 * the user had it (their edits) so they can retry; the snapshot is advanced from the read-back.
 */
async function restorePrePush(s: FanucServices, robots: RobotManager, uri?: vscode.Uri): Promise<void> {
  if (!config<boolean>('live.upload', false)) { uploadsOff('nothing was restored'); return; }
  const target = uri ?? vscode.window.activeTextEditor?.document.uri;
  if (!target || target.scheme !== 'file') { vscode.window.showInformationMessage('Open the program whose pre-push copy you want to restore.'); return; }
  const marker = s.containers.markerOf(target.fsPath);
  if (!marker) { vscode.window.showInformationMessage('That file is not in a robot container.'); return; }
  const backup = readPushBackup(marker.root);
  if (!backup) { vscode.window.showInformationMessage(`No pre-push copy is kept for ${marker.name}.`); return; }
  const name = backup.meta.robot;
  const c = robots.get(name);
  if (!c || c.state !== 'connected') { vscode.window.showWarningMessage(`${name} is not connected, so the pre-push copy cannot be restored.`); return; }
  const file = backup.meta.file;
  const gate = await passWriteGate({
    action: 'Restore', object: `${file} on ${c.profile.device} from the pre-push copy`, robot: { name, host: c.profile.host },
    detail: `This writes the controller copy read before the last push (${backup.meta.at}) back over ${file} on ${c.profile.device}. Your working file is left as it is.`,
  }, fanucWriteState(s, name, false), fanucGateHost(robots));
  if (!gate.pass) { if (gate.reason) vscode.window.showWarningMessage(gate.reason); return; }
  const progName = file.replace(/\.[^.]+$/, '').toUpperCase();
  const data = Buffer.from(backup.text.replace(/\r?\n/g, '\r\n'), 'latin1');
  try {
    const snapPath = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: `Restoring ${file} on ${name}` },
      () => robots.withTransfer(name,
        { kind: 'restore', label: `Restore ${file} �+' ${name}`, file },
        () => withSyncLock(marker.root.toLowerCase(), () => robots.withSession(c.profile, c.profile.device, async session => {
        await robots.verifyIdentity(name, session);
        await robots.fetch(name, ['tasks'], session).catch(() => undefined);
        const active = robots.activeTpTasks().find(t => t.robot === name && t.task.stack.some(f => f.program.toUpperCase() === progName));
        if (active) throw new Error(`${progName} is ${active.task.status.toLowerCase()} on ${name}; abort it on the pendant first.`);
        // the restore replaces the robot's program too: keep it first, put it back if refused
        const keep = await keepBeforeSend(robots, c.profile, session, file);
        if ('refuse' in keep) throw new Error(keep.refuse);
        const refused = await sendKeepingProgram(robots, c.profile, session, file, data, keep, () => undefined);
        if (refused) return { refused };
        const back = await robots.readText(c.profile, file, c.profile.device, session);
        const rel = recordSnapshotFile(s, marker, file, back);
        robots.log(name, `RESTORE ${file} from the pre-push copy (${data.length} bytes)`);
        return path.join(marker.snapshotDir, rel);
      }, { write: true }))));
    if (snapPath === undefined) return;
    if (typeof snapPath !== 'string') { await showRefused(s, c.profile, undefined, file, progName, snapPath.refused); return; }
    await s.index.refreshUri(vscode.Uri.file(snapPath));
    await s.containers.refresh();
    comparedChanged.fire();
    vscode.window.setStatusBarMessage(`$(history) ${file} restored on ${name} from the pre-push copy`, 8000);
    void vscode.window.showInformationMessage(`Restored ${file} on ${name} from the pre-push copy.`);
  } catch (e: any) {
    const why = e?.message ?? String(e);
    const hint = connectionHint(why, c.profile);
    vscode.window.showErrorMessage(`Could not restore ${file} on ${name}: ${why}${hint ? ` ${hint}` : ''}`);
  }
}

// ---------------------------------------------------------------- keep, send, put back

/** Where the robot's copies are kept before a send replaces them (set from the extension's storage). */
let keptRoot = path.join(os.tmpdir(), 'robot-code-kept-before-send');

/** What was kept of the robot's program before a send: its copies (on this PC too) and the device listing. */
interface KeptBeforeSend { kept: KeptCopy[]; before?: string[]; dir?: string }

/**
 * Keep the robot's current program before it is replaced: a FANUC controller takes the old
 * program away when it starts loading a .LS, and keeps nothing when it then refuses the file
 * (ROBOGUIDE V9.40, 2026-11-07). The compiled .TP (when the controller hands it out) and the
 * .LS listing are read in this session and saved on this PC. A program the robot has whose copy
 * cannot be read is a refusal: nothing is sent that could not be put back.
 */
async function keepBeforeSend(robots: RobotManager, p: RobotProfile, session: TransferSession, file: string, lsText?: string): Promise<KeptBeforeSend | { refuse: string }> {
  let before: string[] | undefined;
  try { before = (await session.list()).filter(f => !f.isDir).map(f => f.name); } catch { before = undefined; }
  const prog = file.replace(/\.[^.]*$/, '').toUpperCase();
  const listed = before ? !!onRobot(file, before) : undefined;
  if (listed === false) return { kept: [], before };   // a new program: nothing to lose
  const kept: KeptCopy[] = [];
  let lsError: string | undefined;
  const tp = compiledForm(file);
  if (tp && (!before || before.some(n => n.toUpperCase() === tp))) {
    try { kept.push({ file: tp, data: await robots.readBinary(p, tp, p.device, session) }); }
    catch { /* not handed out on this controller: the .LS is the copy */ }
  }
  if (lsText !== undefined) kept.push({ file: file.toUpperCase(), data: Buffer.from(lsText, 'latin1') });
  else {
    try { kept.push({ file: file.toUpperCase(), data: Buffer.from(await robots.readText(p, file, p.device, session), 'latin1') }); }
    catch (e: any) { if (!isMissingOnRobotError(e?.message ?? '')) lsError = e?.message ?? String(e); }
  }
  if (!kept.length) {
    // listed, or a read that failed for another reason than "no such file": the program is there
    if (listed || lsError) return { refuse: `${prog} is on ${p.name}, but its current copy could not be read${lsError ? ` (${lsError})` : ''}, so nothing was sent: a refused upload would leave the robot without it.` };
    return { kept: [], before };
  }
  let dir: string | undefined;
  try {
    dir = path.join(keptRoot, p.name.replace(/[^\w.-]+/g, '_'), historyStamp());
    fs.mkdirSync(dir, { recursive: true });
    for (const k of kept) { k.path = path.join(dir, k.file); fs.writeFileSync(k.path, k.data); }
    pruneKept(path.dirname(dir), 20);
  } catch (e: any) { robots.log(p.name, `kept copy: could not save it on this PC (${e?.message ?? e}); it is kept in memory for this send`); }
  return { kept, before, dir };
}

/** Keep the newest `n` kept-before-send folders of one robot. */
function pruneKept(robotDir: string, n: number): void {
  try {
    const dirs = fs.readdirSync(robotDir).sort();
    for (const d of dirs.slice(0, Math.max(0, dirs.length - n))) fs.rmSync(path.join(robotDir, d), { recursive: true, force: true });
  } catch { /* a folder that cannot be tidied is not worth a message */ }
}

/**
 * The robot's files for a put-back, on this session and - once a READ on it fails (a refusal can
 * leave the FTP session out of step) - on a fresh one. A write or a delete is never retried
 * (sessionFallbackIo): its failure is reported, and putting the program back is then the user's
 * next command. close() ends the fresh session.
 */
function putBackIo(robots: RobotManager, p: RobotProfile, session: TransferSession): PutBackIo & { readText(file: string): Promise<string>; close(): Promise<void> } {
  const io = (x: TransferSession): SessionIo => ({
    list: async () => (await x.list()).filter(f => !f.isDir).map(f => f.name),
    write: (file, data) => robots.writeBinary(p, file, data, p.device, x),
    remove: file => x.remove(file),
    readText: file => robots.readText(p, file, p.device, x),
    close: () => x.close(),
  });
  return sessionFallbackIo(io(session), async () => io((await robots.openSession(p, p.device, { write: true })).session));
}

/** A send the controller did not take, with what was done about it. */
interface SendRefused { error: string; refusal?: Refusal; putBack: PutBackResult; keep: KeptBeforeSend }

/**
 * Send `data` as `file`; when the controller refuses it, read why (ERRALL.LS, before anything
 * else raises an alarm), put the robot's previous copy back if the program is gone, and delete
 * the -TMPASC- leftovers this send created. undefined when the controller took it.
 */
async function sendKeepingProgram(robots: RobotManager, p: RobotProfile, session: TransferSession, file: string, data: Uint8Array, keep: KeptBeforeSend, report: (m: string) => void): Promise<SendRefused | undefined> {
  try {
    await robots.writeBinary(p, file, data, p.device, session);
    return undefined;
  } catch (e: any) {
    if (e?.name === 'AbortError') throw e;
    const error = e?.message ?? String(e);
    const prog = file.replace(/\.[^.]*$/, '').toUpperCase();
    report(`${p.name} refused ${file} - checking ${prog} is still there`);
    const io = putBackIo(robots, p, session);
    try {
      let refusal: Refusal | undefined;
      try { refusal = refusalFromAlarms(await io.readText('ERRALL.LS')); } catch { /* no alarm log: the reply is all there is */ }
      const putBack = await putBackAfterRefusal(io, file, keep.kept, keep.before);
      robots.invalidateListing(p.name);
      robots.log(p.name, `UPLOAD ${file} REFUSED: ${refusal ? refusal.alarms : error}`
        + (putBack.needed ? (putBack.restored ? ` - ${prog} was gone; put back from ${putBack.from?.file}` : ` - ${prog} IS GONE: put-back failed (${putBack.error}); kept copy ${putBack.from?.path ?? '(not saved)'}`) : putBack.stillThere ? ` - ${prog} unchanged on the robot` : '')
        + (putBack.removed.length ? ` - removed ${putBack.removed.join(', ')}` : '') + (putBack.left.length ? ` - left ${putBack.left.join(', ')}` : ''));
      return { error, refusal, putBack, keep };
    } finally { await io.close(); }
  }
}

/** Put the caret on the line (and column) the controller stopped at, in the program that was sent. */
async function revealRefusedLine(target: vscode.Uri, refusal: Refusal | undefined, progName: string): Promise<void> {
  if (!refusal?.line || (refusal.program && refusal.program.toUpperCase() !== progName)) return;
  try {
    const doc = await vscode.workspace.openTextDocument(target);
    const line = Math.min(doc.lineCount - 1, refusal.line - 1);
    const col = Math.max(0, Math.min(doc.lineAt(line).text.length, (refusal.column ?? 1) - 1));
    const at = new vscode.Position(line, col);
    const ed = await vscode.window.showTextDocument(doc, { preserveFocus: false, preview: false });
    ed.selection = new vscode.Selection(at, at);
    ed.revealRange(new vscode.Range(at, at), vscode.TextEditorRevealType.InCenterIfOutsideViewport);
  } catch { /* the message still names the line */ }
}

/** Show a refused send: an error, a modal one when the robot lost the program; the editor (`target`, the file that was sent) goes to the line. */
async function showRefused(s: FanucServices, profile: RobotProfile, target: vscode.Uri | undefined, file: string, progName: string, r: SendRefused): Promise<void> {
  const words = refusedWords(profile.name, file, r, connectionHint(r.error, profile));
  if (target) await revealRefusedLine(target, r.refusal, progName);
  if (words.lost) {
    // the .LS is the copy a person can open and send again
    const saved = r.keep.kept.find(k => /\.LS$/i.test(k.file))?.path ?? r.putBack.from?.path;
    const pick = await vscode.window.showErrorMessage(words.text, { modal: true }, ...(saved ? ['Open Saved Copy'] : []), 'Open Output');
    if (pick === 'Open Saved Copy' && saved) await vscode.window.showTextDocument(vscode.Uri.file(saved), { preview: false });
    else if (pick === 'Open Output') s.output.show(true);
    return;
  }
  const buttons = ['Open Output'];
  if (s.rukus?.available) buttons.push('Error Watcher in RUKUS');
  const pick = await vscode.window.showErrorMessage(words.text, ...buttons);
  if (pick === 'Open Output') s.output.show(true);
  if (pick === 'Error Watcher in RUKUS') await vscode.commands.executeCommand('robotCode.rukus.alarms', profile.name);
}

/** a program's /ATTR saying the controller will not let it be replaced */
const WRITE_PROTECTED = /^\s*PROTECT\s*=\s*READ\s*;/m;

/** A temp diff of what was sent against what the controller read back, for the post-push warning. */
async function showSentVsControllerDiff(progName: string, sent: string, controller: string): Promise<void> {
  const dir = vscode.Uri.file(path.join(os.tmpdir(), 'robot-code-diffs'));
  await vscode.workspace.fs.createDirectory(dir);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const a = vscode.Uri.joinPath(dir, `${progName}_${stamp}_sent.LS`);
  const b = vscode.Uri.joinPath(dir, `${progName}_${stamp}_controller.LS`);
  await vscode.workspace.fs.writeFile(a, Buffer.from(sent, 'latin1'));
  await vscode.workspace.fs.writeFile(b, Buffer.from(controller, 'latin1'));
  await vscode.commands.executeCommand('vscode.diff', a, b, `${progName}: sent ⟷ controller read-back`);
}

/**
 * A push was refused because the robot's copy differs from the snapshot. Offer to capture
 * the robot's change (the reflog keeps the snapshot's old copy), or to look at it first.
 * Nothing is pushed either way - the user fetches, reviews and pushes again.
 */
async function handlePushConflict(
  s: FanucServices, marker: RobotMarker, robotName: string, file: string, doc: vscode.TextDocument,
  robotText: string, diff: VerbatimDiff,
  opts: { onPhase?: (message: string) => void; signal?: AbortSignal } = {},
): Promise<void> {
  const n = diff.changed + diff.added + diff.deleted;
  const what = diff.metadataOnly ? 'only metadata (date/time) differs' : `${n} line${n === 1 ? '' : 's'} differ`;
  const pick = await vscode.window.showWarningMessage(
    `The robot's copy of ${file} differs from the snapshot - it changed on the pendant and was never fetched.`,
    {
      modal: true,
      detail: `Normalized compare: ${what}. Pushing now would overwrite that change, so it is refused.\n\nFetch the robot's copy into the snapshot, review the diff, then push again.`,
    },
    'Update Snapshot from Robot', 'Show Diff');
  if (pick === 'Show Diff') {
    const dir = vscode.Uri.joinPath(vscode.Uri.file(marker.root), ROBOT_DIR, SNAPSHOT_HISTORY_DIR);
    const tmp = vscode.Uri.joinPath(dir, `${historyStamp()}_${file}`);
    await vscode.workspace.fs.createDirectory(dir);
    await vscode.workspace.fs.writeFile(tmp, Buffer.from(robotText, 'latin1'));
    await vscode.commands.executeCommand('vscode.diff', tmp, doc.uri, `${file}: robot (just read) ? your working copy`);
    return;
  }
  if (pick === 'Update Snapshot from Robot') {
    opts.onPhase?.('Updating snapshot');
    // One file, one index entry: the old full data+index refresh was the ~10 s silence.
    const snapPath = captureRobotCopy(s, marker, file, robotText);
    if (!opts.signal?.aborted) {
      await s.index.refreshUri(vscode.Uri.file(snapPath));
      comparedChanged.fire();
    }
    vscode.window.setStatusBarMessage(`$(cloud-download) Snapshot: ${file} captured from ${robotName} - review, then push again`, 8000);
  }
}

/**
 * A push the controller refused: report why, and - over HTTP, where the error log can be
 * read - pull the controller's current errors automatically so the reason is right there.
 * With RUKUS installed the Error Watcher is offered instead of a weaker copy here.
 */
async function reportPushFailure(s: FanucServices, conn: { profile: { name: string; useFtp: boolean } }, file: string, message: string): Promise<void> {
  // Read the controller's error log over whichever transport the profile uses: an FTP push
  // that the controller refused usually explains itself only in the alarm list (ERRACT, or
  // ERRALL where ERRACT is missing; ERRCURR is not an alarm list).
  const alarms = await fetchControllerErrors(s, conn as any).catch(() => []);
  const first = alarms[0];
  // The newest alarm is not necessarily this push's (ROBOGUIDE 2026-10-01: a write-protect 550
  // came back with an unrelated SRVO-408 e-stop on top), so it is labelled as such and the hint
  // from the reply itself is always given.
  const alarm = first ? ` Latest controller alarm (may be unrelated): ${[first.code, first.message].filter(Boolean).join(' ')}.` : '';
  const hint = connectionHint(message, conn.profile);
  const buttons = ['Open Output'];
  if (s.rukus?.available) buttons.push('Error Watcher in RUKUS');
  const pick = await vscode.window.showErrorMessage(`${conn.profile.name} did not take ${file}: ${message.replace(/\.?\s*$/, '.')}${hint ? ` ${hint}` : ''}${alarm}`, ...buttons);
  if (pick === 'Open Output') s.output.show(true);
  if (pick === 'Error Watcher in RUKUS') await vscode.commands.executeCommand('robotCode.rukus.alarms', conn.profile.name);
}

/**
 * Live edit (beta list 2, item 3) - the nearest thing to ABB's hot edit a FANUC controller
 * allows from outside: while it is on for a program, EVERY SAVE sends the program to the
 * robot, so the pendant runs what the editor shows. The controller compiles each upload as
 * it lands, and refuses one while that program is selected or running; there is no
 * changing a line of a running program over FTP, and this does not pretend otherwise. The
 * pairing is asked for once, when it is switched on; each save then goes with the same
 * guards as Upload Program minus the modal, and a failed send says so and keeps live edit
 * on. Only a save the user makes (Ctrl+S, Save) is sent: an auto-save after a pause in typing
 * stays local. A status bar item shows every pairing whichever editor is in front, and switches
 * it off on click; disconnecting the robot switches it off too, and says so.
 */
class LiveEdit implements vscode.Disposable {
  //#region Fields

  private readonly pairs = new Map<string, string>();   // document uri -> robot name
  private readonly status: vscode.StatusBarItem;
  private readonly subs: vscode.Disposable[] = [];
  private busy = new Set<string>();
  /** documents whose save in progress was made by the user (not auto-save) */
  private readonly manual = new Set<string>();
  /** pairings already told that auto-saves stay local */
  private readonly toldAutoSave = new Set<string>();

  //#endregion

  //#region Constructor

  constructor(private readonly s: FanucServices, private readonly robots: RobotManager) {
    this.status = vscode.window.createStatusBarItem('robotCode.liveEdit', vscode.StatusBarAlignment.Left, 49);
    this.status.command = 'robotCode.live.liveEdit';
    this.subs.push(
      this.status,
      vscode.workspace.onWillSaveTextDocument(e => { if (e.reason === vscode.TextDocumentSaveReason.Manual) this.manual.add(e.document.uri.toString()); }),
      vscode.workspace.onDidSaveTextDocument(d => void this.onSave(d)),
      vscode.window.onDidChangeActiveTextEditor(() => this.render()),
      vscode.workspace.onDidCloseTextDocument(d => { if (this.pairs.delete(d.uri.toString())) this.render(); }),
      robots.onDidChange(() => {
        for (const [uri, robot] of [...this.pairs]) if (robots.get(robot)?.state !== 'connected') {
          this.pairs.delete(uri);
          const file = decodeURIComponent(uri.split('/').pop() ?? uri);
          robots.log(robot, `live edit off for ${file}: robot disconnected`);
          void vscode.window.showWarningMessage(`Live edit stopped: ${robot} disconnected. Saves of ${file} now stay on this PC.`);
        }
        this.render();
      }),
    );
  }

  //#endregion

  //#region Methods

  dispose() { for (const d of this.subs) d.dispose(); }

  isOn(doc: vscode.TextDocument): string | undefined { return this.pairs.get(doc.uri.toString()); }

  async toggle(uri?: vscode.Uri): Promise<void> {
    const target = uri instanceof vscode.Uri ? uri : vscode.window.activeTextEditor?.document.uri;
    if (!target || !/\.ls$/i.test(target.path) || target.scheme !== 'file') { vscode.window.showInformationMessage('Live edit works on a local TP (.ls) program.'); return; }
    const key = target.toString();
    const on = this.pairs.get(key);
    if (on) { this.pairs.delete(key); this.robots.log(on, `live edit off for ${path.basename(target.fsPath)}`); this.render(); vscode.window.setStatusBarMessage(`$(circle-slash) Live edit off - ${path.basename(target.fsPath)} stays local`, 5000); return; }
    if (!config<boolean>('live.upload', false)) { uploadsOff('live edit cannot be turned on'); return; }
    const name = await pickConnected(this.s, this.robots, target);
    if (!name) return;
    const c = this.robots.get(name)!;
    const doc = await vscode.workspace.openTextDocument(target);
    const progName = (this.s.tp.get(doc).header.name ?? path.basename(target.fsPath).replace(/\.[^.]+$/, '')).toUpperCase();
    // pairing is a push: the same verbatim gate, once, before the pairing is made
    const marker = this.s.containers.markerForRobot(name);
    const file = `${progName}.LS`;
    if (config<boolean>('containers.guardUpload', true) && marker) {
      const gate = await checkPushGate(this.s, marker, c, file, target.fsPath);
      if (gate.kind === 'error') { vscode.window.showWarningMessage(`${name} did not report its copy of ${progName}: ${gate.error}. Live edit was not started.`); return; }
      if (gate.kind === 'conflict') { await handlePushConflict(this.s, marker, name, file, doc, gate.robotText, gate.diff); return; }
      if (gate.kind === 'no-snapshot') {
        const snapPath = captureRobotCopy(this.s, marker, file, gate.robotText);
        await this.s.index.refreshUri(vscode.Uri.file(snapPath));
        await this.s.containers.refresh();
        comparedChanged.fire();
      }
    }
    const kind = targetKindLabel(targetKindOfHost(c.profile.host)).toLowerCase();
    const gate = await passWriteGate({
      action: 'Start Live Edit', object: `${progName} (${kind} controller)`, robot: { name, host: c.profile.host },
      detail: `Every save you make (Ctrl+S) of ${path.basename(target.fsPath)} is sent to ${c.profile.device} on ${name} and REPLACES ${progName} on the controller - with no further question until you switch it off.\nThe controller refuses a program that is selected or running on the pendant, so a save while it runs is reported and not applied; abort the program first.\nThe status bar shows the pairing; click it to stop.`,
    }, fanucWriteState(this.s, name, false), fanucGateHost(this.robots));
    if (!gate.pass) { if (gate.reason) vscode.window.showWarningMessage(gate.reason); return; }
    this.pairs.set(key, name);
    this.toldAutoSave.delete(key);
    this.robots.log(name, `live edit ON for ${path.basename(target.fsPath)} (${progName})`);
    this.render();
    if (doc.isDirty || !(await this.matchesRobot(doc, name, progName))) await sendProgram(this.s, this.robots, doc, name, { confirm: false, quiet: true });
  }

  /** the copy on the robot already is the local text (so a fresh pairing does not upload for nothing) */
  private async matchesRobot(doc: vscode.TextDocument, name: string, progName: string): Promise<boolean> {
    try { const back = await this.robots.readText(this.robots.get(name)!.profile, `${progName}.LS`); return normalizeEol(back) === normalizeEol(doc.getText()); } catch { return false; }
  }

  private async onSave(doc: vscode.TextDocument): Promise<void> {
    const key = doc.uri.toString();
    const byUser = this.manual.delete(key);
    const name = this.pairs.get(key);
    if (!name) return;
    if (!byUser) {
      // an auto-save is not a decision to change the robot
      if (!this.toldAutoSave.has(key)) { this.toldAutoSave.add(key); vscode.window.setStatusBarMessage(`$(info) Auto-save kept ${path.basename(doc.uri.fsPath)} local - press Ctrl+S to send it to ${name}`, 8000); }
      return;
    }
    if (this.busy.has(doc.uri.toString())) return;
    this.busy.add(doc.uri.toString());
    try { await sendProgram(this.s, this.robots, doc, name, { confirm: false, quiet: true }); }
    finally { this.busy.delete(doc.uri.toString()); }
  }

  /** Shown while any program is paired, whichever editor is in front: a write mode must not hide. */
  private render() {
    const doc = vscode.window.activeTextEditor?.document;
    const name = doc ? this.pairs.get(doc.uri.toString()) : undefined;
    void vscode.commands.executeCommand('setContext', 'robotCode.liveEditOn', !!name);
    if (!this.pairs.size) { this.status.hide(); return; }
    const files = [...this.pairs].map(([uri, robot]) => `${decodeURIComponent(uri.split('/').pop() ?? uri)} → ${robot}`);
    const robotsOn = [...new Set(this.pairs.values())];
    this.status.text = `$(broadcast) LIVE → ${robotsOn.join(', ')}${this.pairs.size > 1 ? ` (${this.pairs.size} files)` : ''}`;
    this.status.tooltip = `Live edit: every save you make of these is sent to the robot:\n${files.join('\n')}\n\n${name ?'Click to stop live edit for this file.' : 'Open a paired file and click to stop.'}`;
    this.status.color = new vscode.ThemeColor('statusBarItem.warningForeground');
    this.status.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
    this.status.show();
  }

  //#endregion
}

// ---------------------------------------------------------------- shared

function tpEditor(): vscode.TextEditor | undefined {
  const ed = vscode.window.activeTextEditor;
  if (!ed || ed.document.languageId !== 'fanuc-tp') { vscode.window.showInformationMessage('Open a FANUC TP (.ls) file first.'); return undefined; }
  return ed;
}

/**
 * One fresh `CURPOS.DG`, or nothing.
 *
 * Always a read, never the cached snapshot: teaching from a position the robot left ten
 * minutes ago is exactly the silent mistake the age stamps everywhere else exist to
 * prevent. And `RobotManager.fetch` returns "no failures" without reading anything when
 * that robot is already busy, so the fetch timestamp is checked rather than trusted —
 * otherwise a teach during a refresh would quietly use whatever was in the snapshot.
 */
async function readCurrentPosition(robots: RobotManager, name: string) {
  const c = robots.get(name)!;
  const before = c.snapshot?.fetchedAt.get('position');
  const failed = await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Window, title: `Reading current position from ${name}` },
    () => robots.fetch(name, ['position']));
  if (failed.length) { void showRecoverableError(`Could not read CURPOS.DG from ${name}.`, { show: () => robots.showLog() }); return undefined; }

  const after = c.snapshot?.fetchedAt.get('position');
  if (after === undefined || after === before) {
    vscode.window.showWarningMessage(`${name} was busy with another read, so the position was not refreshed. Try again in a moment — teaching from a stale reading is not worth the risk.`);
    return undefined;
  }
  const pos = c.snapshot?.position;
  if (!pos) { vscode.window.showErrorMessage(`${name} returned a position file that could not be read.`); return undefined; }
  return pos;
}

/**
 * Which robot to act on for a file. A `fanuc://` document or a file inside a robot container
 * names its own robot: it is used directly and connected on demand, never asked about. Only a
 * file in no container (or whose container names no known robot) is worth a pick.
 */
async function pickConnected(s: FanucServices, robots: RobotManager, near?: vscode.Uri): Promise<string | undefined> {
  const bound = near ? boundRobot(s, near) : undefined;
  const all = robots.list();
  const match = bound ? profileNamed(all, bound.name) : undefined;
  if (match) {
    const name = match.profile.name;
    if (robots.get(name)?.state === 'connected') return name;
    await vscode.commands.executeCommand('robotCode.live.connect', name);
    return robots.get(name)?.state === 'connected' ? name : undefined;
  }
  if (bound?.pinned) {
    const pick = await vscode.window.showWarningMessage(
      `This file is bound to ${bound.name}, but no robot profile of that name exists. Add it in the Controllers view.`,
      'Open Controllers');
    if (pick) await vscode.commands.executeCommand('robotCode.live.focusView');
    return undefined;
  }
  const wanted = bound?.name;
  const list = robots.connected();
  // The one connected robot is the obvious answer ONLY when the file does not name another.
  if (list.length === 1 && !wanted) return list[0].profile.name;
  if (!all.length) { vscode.window.showInformationMessage('No robots are configured. Add one in the Controllers view (+).'); return undefined; }
  const isWanted = (name: string) => name.toLowerCase() === wanted?.toLowerCase();
  const connected = (name: string) => robots.get(name)?.state === 'connected';
  const pick = await vscode.window.showQuickPick(
    all.map(c => ({
      label: connected(c.profile.name) ? `$(check) ${c.profile.name}` : `$(plug) Connect to ${c.profile.name}`,
      description: `${c.profile.host}${connected(c.profile.name) ? ' · connected' : c.state === 'error' ? ` · last attempt failed: ${c.error}` : ''}${isWanted(c.profile.name) ? ' · this file names it' : ''}`,
      name: c.profile.name,
    })).sort((a, b) => Number(isWanted(b.name)) - Number(isWanted(a.name)) || Number(connected(b.name)) - Number(connected(a.name))),
    { placeHolder: wanted && !connected(wanted) ? `No profile matches "${wanted}". Act on which robot?` : list.length ? 'Act on which robot?' : 'No robot is connected. Connect to which one?' });
  if (!pick) return undefined;
  if (!connected(pick.name)) await vscode.commands.executeCommand('robotCode.live.connect', pick.name);
  return connected(pick.name) ? pick.name : undefined;
}

/** the position the cursor is on or in, else ask */
async function resolvePosition(ed: vscode.TextEditor, prog: TpProgram, index?: number): Promise<number | undefined> {
  if (index !== undefined) return index;
  const line = ed.selection.active.line;
  const inBlock = prog.positions.find(p => line >= p.line && line <= p.endLine);
  if (inBlock) return inBlock.index;
  const ref = prog.posRefs.find(r => r.line === line);
  if (ref) return ref.index;
  if (!prog.positions.length) { vscode.window.showInformationMessage('This program has no taught positions.'); return undefined; }
  const pick = await vscode.window.showQuickPick(
    prog.positions.map(p => ({ label: `P[${p.index}]${p.comment ? `  ${p.comment}` : ''}`, description: describeGroup(p.groups[0]), index: p.index })),
    { placeHolder: 'Which position?', matchOnDescription: true });
  return pick?.index;
}

function describeGroup(g?: { uf?: number; ut?: number; kind: 'cartesian' | 'joint' | 'unknown' }): string {
  return frameLabel(g);
}

function round(n: number): string { return (Math.round(n * 1000) / 1000).toString(); }

function normalizeEol(s: string): string { return s.replace(/\r\n/g, '\n').replace(/\s+$/, ''); }
