/**
 * Edit Line's logic (packages/fanuc/src/tp/editLine.ts; Sam 2026-12-08, as RUKUS D-209/D-210): a P[n]'s values from
 * /POS, editable; a PR[n]'s from the controller data, always greyed out with the note that says why; a box that is
 * not a number; the line and the changed values as edits, and nothing for a PR's values. Wired in by test/run.ts.
 */
import { parseTp } from '@fanuc/tp/parser';
import { applyTeachEdits } from '@fanuc/tp/teach';
import { parseMotionLine } from '@fanuc/tp/motionLine';
import { pointValues, valuesProblem, planEditLine } from '@fanuc/tp/editLine';
import type { PosRegEntry } from '@fanuc/data/vaParser';

const TEXT = ['/PROG  EDLN', '/MN', '   1:J P[1] 100% FINE ;', '   2:L PR[3:Above] 500mm/sec CNT50 ;', '/POS',
  'P[1]{', '   GP1:', "\tUF : 0, UT : 1,\t\tCONFIG : 'N U T, 0, 0, 0',", '\tX =  1000.000  mm,\tY =     0.000  mm,\tZ =   800.000  mm,',
  '\tW =   180.000 deg,\tP =     0.000 deg,\tR =     0.000 deg', '};', '/END', ''].join('\n');

const PR3: PosRegEntry = { index: 3, group: 1, comment: 'Above', kind: 'cartesian', summary: '', config: 'N U T, 0, 0, 0', uf: 0, ut: 1, values: { X: 1580, Y: -14, Z: 900.5, W: 180, P: 0, R: -30 } };

export function run(check: (cond: unknown, msg: string) => void): void {
  const prog = parseTp(TEXT);
  const j = parseMotionLine('   1:J P[1] 100% FINE ;')!;
  const p1 = pointValues(prog, j, 'EDLN.LS');
  check(!p1.locked && p1.fields.map(f => `${f.axis}=${f.value}`).join(' ') === 'X=1000.000 Y=0.000 Z=800.000 W=180.000 P=0.000 R=0.000', `edit line: P[1]'s values, editable (${JSON.stringify(p1.fields)})`);

  const l = parseMotionLine('   2:L PR[3:Above] 500mm/sec CNT50 ;')!;
  const pr = pointValues(prog, l, 'EDLN.LS', PR3);
  check(pr.locked && pr.fields.length === 7 && pr.fields[0].value === '1580.000' && pr.fields[6].axis === 'Config', 'edit line: a PR\'s values shown, locked');
  check(pr.note?.startsWith('⚠ Not written') === true && pr.note.includes('RUKUS'), 'edit line: the note says it is not written, with a sign and a word');
  const none = pointValues(prog, l, 'EDLN.LS');
  check(none.locked && none.fields.length === 0 && none.note?.includes('no taught values') === true, 'edit line: no controller data, no values, says why');

  check(valuesProblem(p1, ['1', '2', 'x', '4', '5', '6'])?.startsWith('Z "x"') === true, 'edit line: the box that is not a number is named');
  check(valuesProblem(pr, ['abc']) === undefined, 'edit line: a locked PR is not checked');

  // the line and X changed: one edit for the line, one for X in the controller's layout
  const typed = p1.fields.map(f => f.value); typed[0] = '1111';
  const plan = planEditLine(TEXT, 2, j, { ...j, type: 'L', speed: '250', unit: 'mm/sec', termination: 'CNT30' }, p1, typed);
  const out = 'edits' in plan ? applyTeachEdits(TEXT, plan.edits) : '';
  check(out.includes('   1:L P[1] 250mm/sec CNT30 ;') && out.includes('X =  1111.000  mm'), `edit line: the line and X changed (${JSON.stringify(plan)})`);

  check('problem' in planEditLine(TEXT, 2, j, { ...j, type: 'J', unit: 'mm/sec' }, p1, p1.fields.map(f => f.value)), 'edit line: mm/sec on a J move stops it');
  const same = planEditLine(TEXT, 2, j, j, p1, p1.fields.map(f => f.value));
  check('edits' in same && same.edits.length === 0, 'edit line: nothing changed, no edits');
  // a PR: the line changes, its typed values never do
  const prPlan = planEditLine(TEXT, 3, l, { ...l, speed: '300' }, pr, ['5555']);
  check('edits' in prPlan && prPlan.edits.length === 1 && prPlan.edits[0].newText === '   2:L PR[3:Above] 300mm/sec CNT50 ;', 'edit line: a PR line changes, its values are not written');
}
