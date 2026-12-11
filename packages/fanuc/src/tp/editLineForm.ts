/* editLineForm.ts - RUKUS Robotic Extensions
 * The Edit Line form webview.
 * Created 2026-12-08 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - only the page's own scripts carry the CSP nonce (D11)
 * Known issues: none
 */
/**
 * The Edit Line form (Sam, 2026-12-08: as RUKUS's D-209, "like how abb can do it"): one webview for a TP motion line -
 * motion type, P or PR with number and comment, the point's values, speed with the units the motion type takes,
 * termination, options as switches and as text - with the line as it will be written at the top. A PR's values are
 * shown greyed out (this extension writes no position registers; D-210, "Greyed, read-only"). Apply changes the line
 * and a P[n]'s values in the file as one undo step; nothing is sent to a robot. The logic is editLine.ts and
 * motionLine.ts; this is the UI, and every message from the page is checked before it is used.
 */
import * as path from 'node:path';
import * as vscode from 'vscode';
import { WEBVIEW_BASE_CSS, withCsp, scriptTag } from '@core/webviewStyle';
import type { FanucServices } from '../services';
import { parseMotionLine, motionLineText, motionLineProblem, unitsFor, KNOWN_OPTIONS, type MotionLine } from './motionLine';
import { pointValues, planEditLine, type PointValues } from './editLine';

let panel: vscode.WebviewPanel | undefined;

/** Opens Edit Line on 0-based `docLine` of `ed`; says why when the line is not a one-line move. */
export function openEditLine(s: FanucServices, ed: vscode.TextEditor, docLine: number): void {
  const doc = ed.document;
  const original = parseMotionLine(doc.lineAt(docLine).text);
  if (!original) {
    void vscode.window.showInformationMessage(`Edit Motion takes a one-line move (J, L, C or A with P[n] or PR[n], a speed and a termination); line ${docLine + 1} is not one.`);
    return;
  }
  const file = path.basename(doc.fileName);
  const posreg = original.kind === 'PR' ? s.data.dataset(doc.uri)?.posreg(original.index) : undefined;
  const values = pointValues(s.tp.get(doc), original, file, posreg);
  const version = doc.version;
  const number = original.lead.trim().replace(/:$/, '');
  panel?.dispose();
  panel = vscode.window.createWebviewPanel('robotCode.editLine', `Edit Motion, Line ${number} · ${file}`, vscode.ViewColumn.Beside, { enableScripts: true, localResourceRoots: [] });
  const page = panel;
  page.onDidDispose(() => { if (panel === page) panel = undefined; });
  page.webview.onDidReceiveMessage(async (m: unknown) => {
    const msg = (m ?? {}) as Record<string, unknown>;
    if (msg.type === 'ready') await page.webview.postMessage({ type: 'init', line: original, values, options: KNOWN_OPTIONS, title: `Edit Motion, Line ${number} · ${file}` });
    else if (msg.type === 'preview') await page.webview.postMessage(preview(lineFrom(original, msg.line)));
    else if (msg.type === 'cancel') page.dispose();
    else if (msg.type === 'apply') await apply(page, doc, { docLine, version, original, values }, msg);
  });
  page.webview.html = withCsp(html, page.webview.cspSource);
}

/** The line as the page says it now: each part checked and bounded; what is not right stays as it was. */
function lineFrom(original: MotionLine, raw: unknown): MotionLine {
  const o = (raw ?? {}) as Record<string, unknown>;
  const text = (v: unknown, keep: string) => (typeof v === 'string' ? v.trim().slice(0, 200) : keep);
  const type = text(o.type, original.type);
  const kind = text(o.kind, original.kind);
  const index = typeof o.index === 'string' && /^\d{1,5}$/.test(o.index.trim()) ? parseInt(o.index, 10) : 0;
  return {
    lead: original.lead, type: (['J', 'L', 'C', 'A'].includes(type) ? type : original.type) as MotionLine['type'],
    kind: (kind === 'P' || kind === 'PR' ? kind : original.kind), index, comment: text(o.comment, original.comment),
    speed: text(o.speed, original.speed), unit: text(o.unit, original.unit), termination: text(o.termination, original.termination).toUpperCase().replace(/\s+/g, ''),
    options: text(o.options, original.options),
  };
}

/** The line as it will be written, what is wrong with it, and the units its motion type takes. */
function preview(line: MotionLine): { type: 'preview'; text: string; problem?: string; units: readonly string[] } {
  return { type: 'preview', text: motionLineText(line).trim(), problem: motionLineProblem(line), units: line.speed === 'max_speed' ? [''] : unitsFor(line.type) };
}

/** Where Edit Line was opened: the line, the file's version then, the line taken apart, and the point's values. */
interface Opened { docLine: number; version: number; original: MotionLine; values: PointValues }

/** Apply: checked, then the edits as one undo step; the page closes, or says what is wrong and stays. */
async function apply(page: vscode.WebviewPanel, doc: vscode.TextDocument, at: Opened, msg: Record<string, unknown>): Promise<void> {
  const say = (text: string) => page.webview.postMessage({ type: 'problem', text });
  if (doc.isClosed || doc.version !== at.version) { await say('The file changed since Edit Motion opened, so nothing was changed. Close this and open Edit Motion again.'); return; }
  const typed = Array.isArray(msg.values) ? msg.values.slice(0, 40).map(v => (typeof v === 'string' ? v.slice(0, 40) : '')) : [];
  const plan = planEditLine(doc.getText(), at.docLine, at.original, lineFrom(at.original, msg.line), at.values, typed);
  if ('problem' in plan) { await say(plan.problem); return; }
  const number = at.original.lead.trim().replace(/:$/, '');
  if (!plan.edits.length) { page.dispose(); void vscode.window.setStatusBarMessage(`Nothing on line ${number} changed.`, 4000); return; }
  const edit = new vscode.WorkspaceEdit();
  for (const e of plan.edits) edit.replace(doc.uri, new vscode.Range(e.line, e.col, e.line, e.col + e.len), e.newText);
  if (!await vscode.workspace.applyEdit(edit)) { await say('VS Code did not take the change (the file may be read-only).'); return; }
  page.dispose();
  void vscode.window.setStatusBarMessage(`Line ${number} changed (Ctrl+Z undoes it).`, 4000);
}

/** The page: built from the data the extension posts, with textContent only (no HTML from the file or the robot). */
function html(nonce: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${WEBVIEW_BASE_CSS}
  body { padding: 14px 18px; max-width: 760px }
  h2 { font-size: 15px; margin: 0 0 8px }
  .preview { font-family: var(--vscode-editor-font-family, monospace); border: 1px solid var(--rc-line); border-radius: 4px; padding: 6px 10px; margin-bottom: 12px; white-space: pre-wrap }
  .row { display: flex; flex-wrap: wrap; gap: 14px; align-items: flex-end; margin-bottom: 12px }
  label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--rc-muted) }
  .seg { display: inline-flex; gap: 2px } .seg button[aria-pressed="true"], .opt[aria-pressed="true"] { background: var(--vscode-button-background); color: var(--vscode-button-foreground) }
  .box { border: 1px solid var(--rc-line); border-radius: 6px; padding: 8px 10px 10px; margin-bottom: 12px }
  .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px }
  .grid .wide { grid-column: 1 / -1 }
  .note { margin: 4px 0 8px; font-size: 12px } .note.locked { color: var(--rc-warn) }
  .problem { color: var(--rc-bad); margin: 8px 0; min-height: 1em }
  .actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 8px }
  input:disabled { opacity: .6 }
  </style></head><body>
  <h2 id="title"></h2><div class="preview" id="preview" aria-live="polite"></div>
  <div class="row"><label>Motion Type<span class="seg" id="type"></span></label><label>Point<span class="seg" id="kind"></span></label>
    <label>Number<input id="index" size="5"></label><label>Comment<input id="comment" size="18"></label></div>
  <div class="box"><b id="heading"></b><div class="note" id="note"></div><div class="grid" id="values"></div></div>
  <div class="row"><label>Speed<input id="speed" size="9"></label><label>Unit<select id="unit"></select></label>
    <label>Termination<span class="seg" id="term"></span></label><label>Value<input id="termValue" size="5"></label></div>
  <div class="row" id="switches"></div>
  <label>Options<input id="options" style="width: 100%; box-sizing: border-box"></label>
  <div class="problem" id="problem" role="alert"></div>
  <div class="actions"><button id="cancel">Cancel</button><button class="primary" id="apply">Apply To Line</button></div>
  ${scriptTag(nonce)}
  const vscode = acquireVsCodeApi();
  const $ = id => document.getElementById(id);
  let state = { type: 'J', kind: 'P', term: 'FINE' }, unitKeep = '', options = [];
  function seg(id, items, key) {
    const box = $(id); box.textContent = '';
    for (const it of items) { const b = document.createElement('button'); b.textContent = it; b.setAttribute('aria-pressed', String(state[key] === it));
      b.onclick = () => { state[key] = it; seg(id, items, key); changed(); }; box.appendChild(b); }
  }
  function line() {
    const term = state.term === 'FINE' ? 'FINE' : state.term + $('termValue').value.trim();
    return { type: state.type, kind: state.kind, index: $('index').value, comment: $('comment').value, speed: $('speed').value, unit: $('unit').value, termination: term, options: $('options').value };
  }
  function switches() {
    const box = $('switches'); box.textContent = '';
    for (const o of options) { const b = document.createElement('button'); b.className = 'opt'; b.textContent = o.key;
      const on = new RegExp('(?<![\\\\w])' + o.key + '(?![A-Za-z_])', 'i').test($('options').value); b.setAttribute('aria-pressed', String(on));
      b.onclick = () => toggle(o, on); box.appendChild(b); }
  }
  function toggle(o, on) {
    const v = $('options').value;
    $('options').value = on ? v.replace(new RegExp('(?<![\\\\w])' + o.key + '(?![A-Za-z_])\\\\S*', 'gi'), '').replace(/\\s+/g, ' ').trim() : (v.trim() + ' ' + o.added).trim();
    changed();
  }
  function changed() { $('termValue').disabled = state.term === 'FINE'; unitKeep = $('unit').value || unitKeep; switches(); vscode.postMessage({ type: 'preview', line: line() }); }
  function units(list) {
    const sel = $('unit'), keep = sel.value || unitKeep;
    if ([...sel.options].map(o => o.value).join('|') === list.join('|')) return;
    sel.textContent = ''; for (const u of list) { const o = document.createElement('option'); o.value = u; o.textContent = u || '(none)'; sel.appendChild(o); }
    sel.value = list.includes(keep) ? keep : list[0];
  }
  window.addEventListener('message', e => {
    const m = e.data;
    if (m.type === 'init') {
      const l = m.line; options = m.options; $('title').textContent = m.title;
      state = { type: l.type, kind: l.kind, term: l.termination.startsWith('CNT') ? 'CNT' : l.termination.startsWith('CR') ? 'CR' : 'FINE' };
      $('index').value = String(l.index); $('comment').value = l.comment; $('speed').value = l.speed; $('options').value = l.options;
      $('termValue').value = state.term === 'CNT' ? l.termination.slice(3) : state.term === 'CR' ? l.termination.slice(2) : '';
      unitKeep = l.unit; units([l.unit]);
      seg('type', ['J', 'L', 'C', 'A'], 'type'); seg('kind', ['P', 'PR'], 'kind'); seg('term', ['FINE', 'CNT', 'CR'], 'term');
      $('heading').textContent = m.values.heading; $('note').textContent = m.values.note || ''; $('note').className = 'note' + (m.values.locked ? ' locked' : '');
      const grid = $('values'); grid.textContent = '';
      for (const f of m.values.fields) { const lab = document.createElement('label'); lab.textContent = f.axis + (f.unit ? ' (' + f.unit + ')' : '');
        if (f.axis === 'Config') lab.className = 'wide';
        const inp = document.createElement('input'); inp.value = f.value; inp.disabled = m.values.locked; inp.className = 'val'; inp.setAttribute('aria-label', f.axis);
        lab.appendChild(inp); grid.appendChild(lab); }
      for (const id of ['index', 'comment', 'speed', 'termValue', 'options']) $(id).oninput = changed;
      $('unit').onchange = changed;
      changed();
    } else if (m.type === 'preview') { $('preview').textContent = m.text; $('problem').textContent = m.problem || ''; units(m.units); }
    else if (m.type === 'problem') $('problem').textContent = m.text;
  });
  $('apply').onclick = () => vscode.postMessage({ type: 'apply', line: line(), values: [...document.querySelectorAll('.val')].map(i => i.value) });
  $('cancel').onclick = () => vscode.postMessage({ type: 'cancel' });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') vscode.postMessage({ type: 'cancel' }); });
  vscode.postMessage({ type: 'ready' });
  </script></body></html>`;
}
