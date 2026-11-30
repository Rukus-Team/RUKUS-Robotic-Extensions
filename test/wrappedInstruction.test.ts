/**
 * A long instruction the controller wrapped onto `:` lines is read as one: a long IF ( ... ) THEN whose
 * THEN is on the `:` line still opens a block, so its ENDIF is not "without a matching IF" (seen in a
 * real program, compick02.ls). Wired in by test/run.ts.
 */
import { parseTp, wholeBody } from '@fanuc/tp/parser';
import { tpChecks, CODES } from '@fanuc/tp/checks';
import { buildFlow } from '@fanuc/tp/flow';

type Check = (cond: unknown, msg: string) => void;

export function run(check: Check): void {
  const wrap = (mn: string[]) => ['/PROG  T', '/ATTR', `LINE_COUNT\t= ${mn.filter(l => /^\s*\d+:/.test(l)).length};`, '/MN', ...mn, '/POS', '/END', ''].join('\n');
  // the lines of the program, as the controller wrote them
  const mn = [
    '   1:  DO[53:OFF:RBT @ PKUP POS 5]=ON ;',
    '   2:  IF (R[24:Uchan flip drop]=1 AND (F[20:OFF:ICE TABLE MACRO DONE]=OFF AND R[269:Tbl Pck ICE Wait]=0) AND',
    '    :  DO[45:OFF:Flip Uchan]=OFF) THEN ;',
    '   3:  IF (GI[1:0:PROG SELECT BITS]=21) THEN ;',
    '   4:  F[19:OFF:ICE TABLE MACRO START]=(ON) ;',
    '   5:  ELSE ;',
    '   6:  F[19:OFF:ICE TABLE MACRO START]=(ON) ;',
    '   7:  ENDIF ;',
    '   8:  ENDIF ;',
    '   9:  WAIT (DI[53:OFF:PICKUP COMP 5]=ON)    ;',
  ];
  const text = wrap(mn);
  const prog = parseTp(text);
  const head = prog.lines.find(l => l.num === 2)!;
  check(head.kind === 'instruction' && prog.lines[prog.lines.indexOf(head) + 1].kind === 'continuation', 'the `:` line under the long IF is its continuation');
  check(/^IF \(.*\) THEN$/.test(wholeBody(head)) && wholeBody(head).includes('AND DO[45:OFF:Flip Uchan]=OFF) THEN'), `the wrapped IF reads as one instruction: ${wholeBody(head)}`);
  check(prog.lines.find(l => l.num === 3)!.full === undefined && wholeBody(prog.lines.find(l => l.num === 3)!) === 'IF (GI[1:0:PROG SELECT BITS]=21) THEN', 'a line that is not wrapped is itself');
  const found = tpChecks(text, prog, {});
  check(!found.some(f => f.code === CODES.block), `no block finding: both ENDIFs have their IF: ${found.filter(f => f.code === CODES.block).map(f => f.message).join(' | ')}`);
  check(!found.some(f => f.code === CODES.missingOperand), 'the AND at the end of the first line is not a missing value');
  // still told when it is wrong: the wrapped IF without its ENDIF
  const open = wrap(mn.filter(l => !l.startsWith('   8:')));
  check(tpChecks(open, parseTp(open), {}).some(f => f.code === CODES.block && /never closed/.test(f.message)), 'a wrapped IF ... THEN without ENDIF is still reported');
  // and a wrapped IF that is not a block (no THEN) opens none
  const single = wrap(['   1:  IF (R[1]=1 AND R[2]=2 AND R[3]=3 AND R[4]=4 AND R[5]=5 AND R[6]=6 AND R[7]=7 AND R[8]=8 AND R[9]=9 AND', '    :  R[10]=10),JMP LBL[1] ;', '   2:  LBL[1] ;']);
  check(!tpChecks(single, parseTp(single), {}).some(f => f.code === CODES.block), 'a wrapped one-line IF opens no block');
  // the flow chart takes the wrapped IF as a branch
  check(buildFlow(prog).nodes.some(n => n.kind === 'branch'), 'the flow has a branch for the wrapped IF');
}
