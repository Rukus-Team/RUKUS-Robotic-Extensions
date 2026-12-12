/**
 * Edit Line and Change Speed (packages/fanuc/src/tp/motionLine.ts; Sam 2026-12-08, as RUKUS D-208/D-209): a motion
 * line read part by part and written back in the controller's layout, what is not a one-line move, the units each
 * motion type takes, what is wrong with an edit, terminations split and joined, option switches that find their own
 * token only, and one speed set on a range. Wired in by test/run.ts: `run(check)`.
 */
import { parseTp } from '@fanuc/tp/parser';
import {
  parseMotionLine, motionLineText, unitsFor, speedFits, motionLineProblem, splitTermination, joinTermination, terminationOk,
  hasOption, toggleOption, parseTypedSpeed, planSetSpeed, JOINT_UNITS, PATH_UNITS,
} from '@fanuc/tp/motionLine';

const PR = '   4:L PR[3:Above] 500mm/sec CNT50 ACC80 Offset,PR[5] ;';

export function run(check: (cond: unknown, msg: string) => void): void {
  const line = parseMotionLine(PR)!;
  check(line.lead === '   4:' && line.type === 'L' && line.kind === 'PR' && line.index === 3 && line.comment === 'Above'
    && line.speed === '500' && line.unit === 'mm/sec' && line.termination === 'CNT50' && line.options === 'ACC80 Offset,PR[5]', 'motion line: every part read');
  check(motionLineText(line) === PR, `motion line: written back as it was (${motionLineText(line)})`);
  check(motionLineText(parseMotionLine('   1:J P[1] 100% FINE    ;')!) === '   1:J P[1] 100% FINE ;', 'motion line: the controller\'s layout');
  for (const [text, speed, term] of [['   2:J P[1] R[4:Speed]% CNT R[2] ;', 'R[4:Speed]', 'CNTR[2]'], ['   3:L P[2] max_speed CNT100 ;', 'max_speed', 'CNT100'], ['   5:A P[4] 2.5sec CR10 ;', '2.5', 'CR10']]) {
    const m = parseMotionLine(text);
    check(m?.speed === speed && m.termination === term && motionLineProblem(m) === undefined, `motion line: ${text} read (${m?.speed} ${m?.termination})`);
  }
  for (const text of ['   2:C P[2]    ', '    :  P[3] 500mm/sec CNT100    ;', '   6:  DO[1]=ON ;', '   7:  ! L P[2] 500mm/sec FINE ;'])
    check(parseMotionLine(text) === undefined, `motion line: not a one-line move: ${text}`);

  check(unitsFor('J') === JOINT_UNITS && unitsFor('L') === PATH_UNITS, 'motion line: each type its own units');
  check(speedFits('J', '100', '%') && !speedFits('J', '101', '%') && !speedFits('L', '50', '%') && !speedFits('J', '500', 'mm/sec') && speedFits('C', '2', 'sec'), 'motion line: units that fit');

  check(motionLineProblem({ ...line, index: 0 })?.includes('number') === true, 'motion line: a point number from 1');
  check(motionLineProblem({ ...line, comment: 'a]b' })?.includes('bracket') === true, 'motion line: no bracket in a comment');
  check(motionLineProblem({ ...line, speed: 'fast' })?.includes('fast') === true, 'motion line: a speed that is no number');
  check(motionLineProblem({ ...line, type: 'J' })?.includes('does not fit') === true, 'motion line: mm/sec on a J move');
  check(motionLineProblem({ ...line, termination: 'CNT101' })?.includes('CNT101') === true, 'motion line: CNT over 100');
  check(motionLineProblem({ ...line, type: 'J', unit: '%', speed: '40' }) === undefined, 'motion line: J 40% is right');

  const cnt = splitTermination('CNT 50'), cr = splitTermination('CR10'), fine = splitTermination('FINE');
  check(cnt.kind === 'CNT' && cnt.value === '50' && cr.kind === 'CR' && cr.value === '10' && fine.kind === 'FINE' && fine.value === '', 'motion line: terminations split');
  check(joinTermination('CNT', ' 25 ') === 'CNT25' && joinTermination('FINE', '50') === 'FINE', 'motion line: terminations joined');
  check(terminationOk('CNT R[2]') && !terminationOk('CNT'), 'motion line: CNT R[n] fits, a bare CNT does not');

  const opts = 'ACC80 Tool_Offset,PR[6]';
  check(!hasOption(opts, 'Offset') && hasOption(opts, 'Tool_Offset'), 'motion line: Offset is not Tool_Offset');
  check(toggleOption(opts, 'ACC', 'ACC100') === 'Tool_Offset,PR[6]', `motion line: a switch takes its option out (${toggleOption(opts, 'ACC', 'ACC100')})`);
  check(toggleOption(opts, 'Offset', 'Offset') === 'ACC80 Tool_Offset,PR[6] Offset', 'motion line: a switch adds its option at the end');

  const typed = parseTypedSpeed('500 MM/SEC');
  check(typed?.value === '500' && typed.unit === 'mm/sec' && parseTypedSpeed('r[5]')?.value === 'R[5]' && parseTypedSpeed('fast') === undefined, 'change speed: what is typed');
  const prog = parseTp(['/PROG  SPD', '/MN', '   1:J P[1] 100% FINE ;', '   2:L P[2] 800mm/sec CNT50 ;', '   3:L P[3] max_speed CNT100 ;', '   4:  WAIT 1.00(sec) ;', '/POS', '/END', ''].join('\n'));
  const forty = planSetSpeed(prog, 0, 10, { value: '40' });
  check(forty.edits.length === 2 && forty.edits[0].newText === '40%' && forty.edits[1].newText === '40mm/sec' && forty.skipped === 0, `change speed: 40 keeps each line's unit (${JSON.stringify(forty)})`);
  const pct = planSetSpeed(prog, 0, 10, { value: '50', unit: '%' });
  check(pct.edits.length === 1 && pct.edits[0].line === 2 && pct.skipped === 1, 'change speed: 50% fits the J line only, the L line is counted');
  check(planSetSpeed(prog, 3, 3, { value: '800' }).edits.length === 0, 'change speed: the same speed changes nothing');
}
