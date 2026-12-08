/**
 * Edit Line's logic (Sam, 2026-12-08: as RUKUS's D-209/D-210): the values shown for the line's point and whether they
 * can be changed - a P[n]'s from the program's /POS (group 1), a PR[n]'s from the controller data (posreg.va), always
 * greyed out: this extension writes no position registers ("Greyed, read-only", Sam) - then what is wrong with an edit,
 * and the edits that make it (the line, and the P[n] values that changed, in the controller's layout through
 * planSetAxes). Pure, no vscode import, so the tests can use it. The form is editLineForm.ts.
 */
import type { TpProgram } from './parser';
import type { PosRegEntry } from '../data/vaParser';
import { planSetAxes, type TeachTextEdit } from './teach';
import { motionLineProblem, motionLineText, type MotionLine } from './motionLine';

/** One value box: its axis (X, J1 ...), the value as text, and its unit. */
export interface PointField { axis: string; value: string; unit: string }

/** What the form shows of the point: the boxes, a heading, a note (why none, or why locked), and whether they are locked. */
export interface PointValues { fields: PointField[]; heading: string; note?: string; locked: boolean }

const shown = (v: number) => (Math.round(v * 1000) / 1000).toFixed(3);

/** The values of the line's point: a P[n]'s from /POS (editable), a PR[n]'s from the controller data (shown only). */
export function pointValues(prog: TpProgram, line: MotionLine, file: string, posreg?: PosRegEntry): PointValues {
  const name = `${line.kind}[${line.index}]`;
  if (line.kind === 'PR') return registerValues(name, posreg);
  const group = prog.positions.find(p => p.index === line.index)?.groups.find(g => g.group === 1);
  if (!group || group.untaught || !Object.keys(group.values).length)
    return { fields: [], heading: `${name} in ${file}`, note: `${name} has no taught values in this program's /POS.`, locked: false };
  const fields = Object.entries(group.values).map(([axis, v]) => ({ axis, value: shown(v.value), unit: v.unit }));
  const frames = `UF ${group.uf ?? '?'}, UT ${group.ut ?? '?'}${group.config ? `, ${group.config}` : ''}`;
  return { fields, heading: `${name} in ${file} (${frames}): changes in the file only`, locked: false };
}

/** A PR's values, greyed out with the note that says why; none when the controller data does not have it. */
function registerValues(name: string, posreg?: PosRegEntry): PointValues {
  const why = '⚠ Not written: this extension does not write position registers. The values are from the controller data (posreg.va) and are shown only; '
    + `change ${name} on the pendant, or in RUKUS with its companion installed.`;
  if (!posreg || posreg.kind === 'uninit' || !Object.keys(posreg.values).length)
    return { fields: [], heading: `${name} (controller data)`, note: `${why} The controller data has no taught values for ${name}.`, locked: true };
  const unit = (axis: string) => (/^[XYZ]$/.test(axis) ? 'mm' : 'deg');
  const fields = Object.entries(posreg.values).map(([axis, v]) => ({ axis, value: shown(v), unit: unit(axis) }));
  if (posreg.config) fields.push({ axis: 'Config', value: posreg.config, unit: '' });
  return { fields, heading: `${name}${posreg.comment ? `:${posreg.comment}` : ''} (controller data, UF ${posreg.uf ?? '?'}, UT ${posreg.ut ?? '?'})`, note: why, locked: true };
}

/** The first value box that is not a number, in words; undefined when all are (a locked point is not checked). */
export function valuesProblem(values: PointValues, typed: readonly string[]): string | undefined {
  if (values.locked) return undefined;
  const bad = values.fields.findIndex((f, i) => !/^-?\d+(?:[.,]\d+)?$/.test((typed[i] ?? '').trim()));
  return bad < 0 ? undefined : `${values.fields[bad].axis} "${typed[bad] ?? ''}" is not a number.`;
}

/** The edits Edit Line makes, or what is wrong. */
export type EditLinePlan = { problem: string } | { edits: TeachTextEdit[] };

/**
 * The edits for `edited` on 0-based document line `docLine` (was `original`), and the P[n] values typed when the point
 * is the same one: the line replaced when it changed, then only the values that changed. Nothing is planned for a
 * locked point (a PR) or one whose number or kind changed.
 */
export function planEditLine(text: string, docLine: number, original: MotionLine, edited: MotionLine, values: PointValues, typed: readonly string[]): EditLinePlan {
  const problem = motionLineProblem(edited);
  if (problem) return { problem };
  const samePoint = edited.kind === original.kind && edited.index === original.index;
  const bad = samePoint ? valuesProblem(values, typed) : undefined;
  if (bad) return { problem: bad };
  const raw = text.split(/\r?\n/)[docLine] ?? '';
  const edits: TeachTextEdit[] = [];
  const next = motionLineText(edited);
  if (next !== motionLineText(original)) edits.push({ line: docLine, col: 0, len: raw.length, newText: next });
  if (!samePoint || values.locked || edited.kind !== 'P') return { edits };
  const changed: Record<string, number> = {};
  values.fields.forEach((f, i) => { const v = parseFloat((typed[i] ?? '').replace(',', '.')); if (shown(v) !== f.value) changed[f.axis] = v; });
  if (!Object.keys(changed).length) return { edits };
  const plan = planSetAxes(text, edited.index, changed, {}, { group: 1 });
  if (!plan) return { problem: `${edited.kind}[${edited.index}] is not in this program's /POS.` };
  if (plan.blockers.length) return { problem: plan.blockers.join(' ') };
  return { edits: [...edits, ...plan.edits] };
}
