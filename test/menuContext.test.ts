/**
 * The TP right-click menu knows where the cursor is (packages/fanuc/src/tp/menuContext.ts; Sam 2026-11-30: a J or L
 * line gave the same thirty commands as anywhere): the place the cursor is on, what "For This Line..." offers
 * there, and the menus in package.json (that entry first in RUKUS, every command in FANUC TP). Wired in by test/run.ts: `run(check)`.
 * 2026-12-08: a motion line offers Edit Motion (no J <-> L or termination beside it, RUKUS D-211) and Change Speed (Sam, as RUKUS D-208/D-209).
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseTp } from '@fanuc/tp/parser';
import { tpMenuPlace, tpCommandsHere, TP_HERE } from '@fanuc/tp/menuContext';

const LINES = [
  '/PROG  MENU',                                              // 0
  '/ATTR',                                                    // 1
  'COMMENT = "x";',                                           // 2
  '/MN',                                                      // 3
  '   1:J P[1] 100% FINE    ;',                               // 4
  '   2:L P[2:pick] 500mm/sec CNT50',                         // 5
  '    :  Offset,PR[3]    ;',                                 // 6
  '   3:  R[5:count]=R[5:count]+1 ;',                         // 7
  '   4:  CALL PLACE ;',                                      // 8
  '   5:  LBL[10:LOOP] ;',                                    // 9
  '   6:  IF DI[7:ready]=ON,JMP LBL[10] ;',                   // 10
  '   7:  WAIT    .50(sec) ;',                                // 11
  '   8:  IF (R[1]=1),CALL GRAB ;',                           // 12
  '/POS',                                                     // 13
  'P[1]{',                                                    // 14
  '   GP1:',                                                  // 15
  '};',                                                       // 16
  '/END',                                                     // 17
  '',
];

export function run(check: (cond: unknown, msg: string) => void): void {
  const prog = parseTp(LINES.join('\n'));
  const at = (line: number, col: number) => tpMenuPlace(prog, LINES[line], line, col);
  check(at(0, 3) === 'header' && at(2, 4) === 'header' && at(3, 1) === 'header', 'menu place: the name and the attributes are the header');
  check(at(4, 8) === 'motion' && at(5, 20) === 'motion', 'menu place: a J and an L line are motion');
  check(at(6, 10) === 'motion', 'menu place: the wrapped part of a motion line is still that motion');
  check(at(7, 9) === 'data', `menu place: on a register (${at(7, 9)})`);
  check(at(7, 3) === 'line', `menu place: beside the register, an ordinary line (${at(7, 3)})`);
  check(at(8, 10) === 'call' && at(12, 20) === 'call', 'menu place: a CALL, alone or after an IF');
  check(at(9, 9) === 'label' && at(10, 28) === 'label', 'menu place: a label, and a jump to one');
  check(at(10, 12) === 'data', 'menu place: the signal of an IF is data, the rest of that line its jump');
  check(at(11, 10) === 'line', 'menu place: a WAIT is an ordinary line');
  check(at(13, 1) === 'pos' && at(14, 2) === 'pos' && at(15, 4) === 'pos', 'menu place: /POS and what is in it');
  check(at(17, 1) === 'header', 'menu place: /END is outside the positions');

  // ---- "For This Line..." and the menu in package.json ----
  const manifest = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));
  type Entry = { command?: string; submenu?: string; when?: string; group?: string };
  const menu: Entry[] = manifest.contributes.menus['robotCode.tp.submenu'];
  const inMenu = new Set(menu.map(m => m.command!.replace('robotCode.tp.', '')));
  // Sam 2026-11-30: the line's own list is the default, one level up (RUKUS > For This Line...), above FANUC TP
  const rukus: Entry[] = manifest.contributes.menus['robotCode.menu'];
  const here = rukus.find(m => m.command === 'robotCode.tp.here');
  check(here?.when === 'editorLangId == fanuc-tp', 'tp menu: For This Line... is in the RUKUS menu of a TP program');
  check(rukus.every(m => m === here || (m.group ?? '') > (here?.group ?? '')), 'tp menu: For This Line... is the first entry of the RUKUS menu');
  check(!menu.some(m => m.command === 'robotCode.tp.here'), 'tp menu: For This Line... is not a second time inside FANUC TP');
  check(menu.length >= 30 && menu.every(m => m.command), `tp menu: every command is in the menu itself (${menu.length})`);
  check(!JSON.stringify(manifest.contributes.menus).includes('robotCode.tp.at'), 'tp menu: nothing depends on a key set from the cursor (it is one click behind)');
  check((manifest.contributes.commands as Array<{ command: string }>).some(c => c.command === 'robotCode.tp.here'), 'tp menu: For This Line... is a declared command');
  const places = ['motion', 'pos', 'data', 'call', 'label', 'line', 'header'] as const;
  for (const place of places) {
    const shown = tpCommandsHere(place, true);
    check(new Set(shown).size === shown.length, `here: no command twice at ${place}`);
    check(shown.every(c => inMenu.has(c)), `here: every command offered at ${place} is a menu command (${shown.filter(c => !inMenu.has(c)).join(', ')})`);
    check(shown.includes('showFlow'), `here: the flowchart is offered at ${place}`);
  }
  const motion = tpCommandsHere('motion', false);
  check(['editLine', 'teachPosition', 'recordPosition', 'changeSpeed', 'offsetPositions'].every(c => motion.includes(c)), `here: a motion line offers its position and motion commands (${motion.join(', ')})`);
  check(!motion.includes('convertMotion') && !motion.includes('setTermination'), 'here: Edit Motion holds J <-> L and the termination, so a motion line does not list them (RUKUS D-211)');
  check(!motion.some(c => ['mirrorPositions', 'renumberLabels', 'inlineProgram', 'remapRegister', 'insertHeader', 'cleanupPositions'].includes(c)), 'here: a motion line does not offer what belongs elsewhere');
  check(motion.length <= 10, `here: a motion line's list is short (${motion.length})`);
  check(tpCommandsHere('pos', false).includes('mirrorPositions') && !tpCommandsHere('pos', true).includes('toggleRemark'), 'here: /POS offers the position tools, not line tools');
  check(tpCommandsHere('call', false).includes('inlineProgram') && tpCommandsHere('label', false).includes('renumberLabels') && tpCommandsHere('data', false).includes('remapRegister'), 'here: a call, a label and a register each offer their own');
  check(tpCommandsHere('line', true).includes('extractProgram') && !tpCommandsHere('line', false).includes('extractProgram'), 'here: Extract is offered when lines are picked');
  check(Object.values(TP_HERE).flat().every(c => inMenu.has(c)), 'here: the table names only menu commands');
}
