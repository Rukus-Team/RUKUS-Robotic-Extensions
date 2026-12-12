/**
 * What the cursor is on in a TP program, and the commands that fit it, for "For This Line..." at the top of the
 * RUKUS right-click menu (Sam 2026-11-30: right-clicking a J or L line gave the same thirty commands as anywhere else).
 * It is a list opened by a command, not `when` clauses on a context key: VS Code moves the cursor to the click and
 * builds the menu in the same step, so a key set from the cursor was always one click behind (seen on screen, the
 * first try). The command runs after the cursor has moved. Pure: the editor side is in commands.ts.
 */
import type { TpProgram } from './parser';

/**
 * - `motion`: a motion instruction (J / L / C / A ... P[n] or PR[n]).
 * - `pos`: inside the /POS section (a position's data).
 * - `data`: the cursor is on a register or an I/O signal (R[5], PR[2], DI[101], F[3] ...).
 * - `call`: a line that calls or runs a program.
 * - `label`: a label, or a jump to one.
 * - `line`: any other line of the program's instructions.
 * - `header`: above /MN (the program's name and attributes), or outside the program.
 */
export type TpMenuPlace = 'motion' | 'pos' | 'data' | 'call' | 'label' | 'line' | 'header';

/** The commands that fit each place, in menu order (ids without the `robotCode.tp.` prefix). */
export const TP_HERE: Readonly<Record<TpMenuPlace, readonly string[]>> = {
  // Edit Motion first; it holds J <-> L and the termination, so those are left to FANUC TP (Sam 2026-12-08, as RUKUS D-211:
  // "it lets you do the speeds and all the other stuff all at once"); the teach entries stay; Change Speed is for picked lines
  motion: ['editLine', 'teachPosition', 'recordPosition', 'teachFromPosReg', 'changeSpeed', 'offsetPositions'],
  pos: ['teachFromPosReg', 'offsetPositions', 'setAxisValues', 'convertFrame', 'mirrorPositions', 'relabelFrames', 'cleanupPositions', 'comparePositions'],
  data: ['remapRegister', 'syncCommentsFromController', 'removeListingStates'],
  call: ['inlineProgram', 'showCallGraph'],
  label: ['renumberLabels', 'showFlow'],
  line: [],
  header: ['insertHeader', 'renumber', 'stripPositions'],
};

/** What "For This Line..." offers first at `place`: its own commands, those for picked lines, and the two for any line. */
export function tpCommandsHere(place: TpMenuPlace, hasSelection: boolean): string[] {
  const inInstructions = place !== 'pos' && place !== 'header';
  const all = [
    ...TP_HERE[place],
    ...(hasSelection && inInstructions ? ['extractProgram', 'renumberOnes'] : []),
    ...(inInstructions ? ['toggleRemark'] : []),
    'showFlow',
  ];
  return [...new Set(all)];
}

const DATA = /\b(?:PR|SR|AR|GI|GO|AI|AO|DI|DO|RI|RO|UI|UO|SI|SO|WI|WO|R|F|M)\[[^\]]*\]/g;
const CALL = /(?:^|[,\s])(?:CALL|RUN)\s+[A-Za-z_]/;
const LABEL = /(?:^LBL\[|JMP\s+LBL\[)/;

/** Where the cursor (zero-based `line`, `col`) is in `prog`; `text` is that line's text. */
export function tpMenuPlace(prog: TpProgram, text: string, line: number, col: number): TpMenuPlace {
  const { mn, pos, end } = prog.sections;
  if (mn === undefined || line <= mn) return 'header';
  if (pos !== undefined && line > pos) return end !== undefined && line >= end ? 'header' : 'pos';
  if (pos !== undefined && line === pos) return 'pos';
  const at = prog.lines.find(l => l.line === line);
  if (!at) return 'line';
  if (at.kind === 'motion') return 'motion';
  // a wrapped instruction's later lines belong to the line that opened it
  const owner = at.kind === 'continuation' ? [...prog.lines].reverse().find(l => l.line < line && l.kind !== 'continuation') ?? at : at;
  if (owner.kind === 'motion') return 'motion';
  for (const m of text.matchAll(DATA)) if (col >= m.index && col <= m.index + m[0].length) return 'data';
  if (CALL.test(owner.body)) return 'call';
  if (LABEL.test(owner.body)) return 'label';
  return 'line';
}
