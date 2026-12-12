/**
 * A TP motion line part by part, for Edit Line and Change Speed (Sam, 2026-12-08: the same as RUKUS's D-208/D-209,
 * "like how abb can do it"): a one-line move taken apart (motion type, P[n] or PR[n] with its comment, speed and unit,
 * termination, the options after it), checked, and written back in the controller's layout; one speed set on the
 * motion lines of a range, each line's unit kept unless one is typed, a speed that does not fit a line left out.
 * Pure, no vscode import, so the tests can use it.
 */
import type { TpProgram } from './parser';

/** A one-line move, part by part. */
export interface MotionLine {
  /** what comes before the motion letter, as written ("   4:") */
  lead: string;
  type: 'J' | 'L' | 'C' | 'A';
  kind: 'P' | 'PR';
  index: number;
  /** the point's comment, '' for none */
  comment: string;
  /** a number, R[n], AR[n] or max_speed */
  speed: string;
  /** %, mm/sec, cm/min, inch/min, deg/sec, sec or msec; '' with max_speed */
  unit: string;
  /** FINE, CNTn, CNT R[n] (as CNTR[n]) or CRn */
  termination: string;
  /** what follows the termination (ACC80 Offset,PR[5] ...), as written; '' for none */
  options: string;
}

/** The units a J move takes. */
export const JOINT_UNITS = ['%', 'sec', 'msec'] as const;
/** The units an L, C or A move takes. */
export const PATH_UNITS = ['mm/sec', 'cm/min', 'inch/min', 'deg/sec', 'sec', 'msec'] as const;

/** The options offered as switches, and what each starts as when switched on. */
export const KNOWN_OPTIONS: readonly { key: string; added: string }[] = [
  { key: 'ACC', added: 'ACC100' }, { key: 'Offset', added: 'Offset' }, { key: 'Tool_Offset', added: 'Tool_Offset,PR[1]' },
  { key: 'Wjnt', added: 'Wjnt' }, { key: 'INC', added: 'INC' }, { key: 'PTH', added: 'PTH' }, { key: 'Skip', added: 'Skip,LBL[1]' },
];

const MOVE = /^(\s*\d+:\s*)([JLCA])\s+(PR|P)\[(\d+)(?::([^\]]*))?\]\s+(?:(\d+(?:\.\d+)?|R\[\d+(?::[^\]]*)?\]|AR\[\d+\])(mm\/sec|cm\/min|inch\/min|deg\/sec|%|msec|sec)|(max_speed))\s+(FINE|CNT\s*\d+|CNT\s*R\[\d+\]|CR\s*\d+)([^;]*?)\s*;?\s*$/i;
const SPEED = /^(?:\d+(?:\.\d+)?|R\[\d+(?::[^\]]*)?\]|AR\[\d+\])$/i;
const TYPED_SPEED = /^(\d+(?:\.\d+)?|R\[\d+\]|AR\[\d+\])\s*(mm\/sec|cm\/min|inch\/min|deg\/sec|%|sec|msec)?$/i;

const squeeze = (t: string) => t.trim().replace(/\s+/g, '').toUpperCase();

/** The line taken apart; undefined for anything but a one-line move (an instruction, a remark, an arc's first line). */
export function parseMotionLine(raw: string): MotionLine | undefined {
  const m = MOVE.exec(raw);
  if (!m) return undefined;
  return {
    lead: m[1], type: m[2].toUpperCase() as MotionLine['type'], kind: m[3].toUpperCase() as MotionLine['kind'], index: parseInt(m[4], 10),
    comment: m[5] ?? '', speed: m[6] ?? m[8], unit: m[7] ?? '', termination: squeeze(m[9]), options: m[10].trim(),
  };
}

/** The point as written: PR[3:Above]. */
export function motionTarget(m: MotionLine): string {
  return `${m.kind}[${m.index}${m.comment ? ':' + m.comment : ''}]`;
}

/** The whole line in the controller's layout: "   4:L PR[3:Above] 500mm/sec CNT50 ACC80 ;". */
export function motionLineText(m: MotionLine): string {
  return `${m.lead}${m.type} ${motionTarget(m)} ${m.speed}${m.unit} ${m.termination}${m.options ? ' ' + m.options : ''} ;`;
}

/** The units `type` takes, in the order offered. */
export function unitsFor(type: string): readonly string[] {
  return type === 'J' ? JOINT_UNITS : PATH_UNITS;
}

/** % is for J (1 to 100 for a number), mm/sec, cm/min, inch/min and deg/sec for L, C and A, sec and msec for any. */
export function speedFits(type: string, value: string, unit: string): boolean {
  if (unit === '%') return type === 'J' && (!/^\d/.test(value) || (parseFloat(value) >= 1 && parseFloat(value) <= 100));
  if (unit === 'sec' || unit === 'msec') return true;
  return type !== 'J';
}

/** FINE, CNT0 to CNT100, CNT R[n], or CRn. */
export function terminationOk(termination: string): boolean {
  const t = squeeze(termination);
  if (t === 'FINE' || /^CNTR\[\d+\]$/.test(t)) return true;
  const m = /^(CNT|CR)(\d{1,4})$/.exec(t);
  return !!m && (m[1] === 'CR' || parseInt(m[2], 10) <= 100);
}

/** What is wrong with an edited line, in words; undefined when it can be written. */
export function motionLineProblem(m: MotionLine): string | undefined {
  if (!Number.isInteger(m.index) || m.index < 1) return 'The point number is a whole number from 1.';
  if (/[[\]"']/.test(m.comment)) return 'The comment cannot hold a bracket or a quote.';
  if (m.speed === 'max_speed') return m.unit === '' ? undefined : 'max_speed takes no unit.';
  if (!SPEED.test(m.speed)) return `The speed "${m.speed}" is not a number, R[n] or AR[n].`;
  if (!speedFits(m.type, m.speed, m.unit)) return `${m.speed}${m.unit} does not fit a ${m.type} move (J: %, sec, msec; L, C, A: mm/sec, cm/min, inch/min, deg/sec, sec, msec; % from 1 to 100).`;
  return terminationOk(m.termination) ? undefined : `The termination "${m.termination}" is FINE, CNT 0 to 100, CNT R[n] or CRn.`;
}

/** The termination as its kind (FINE, CNT, CR) and value ("50"; '' for FINE). */
export function splitTermination(termination: string): { kind: 'FINE' | 'CNT' | 'CR'; value: string } {
  const t = squeeze(termination);
  if (t.startsWith('CNT')) return { kind: 'CNT', value: t.slice(3) };
  if (t.startsWith('CR')) return { kind: 'CR', value: t.slice(2) };
  return { kind: 'FINE', value: '' };
}

/** A termination from its kind and value: FINE, CNT50, CR10. */
export function joinTermination(kind: string, value: string): string {
  return kind === 'FINE' ? 'FINE' : kind + value.trim();
}

// an option's token: the key at a word start, then its value (ACC80, Offset,PR[5]); never inside another name
const optionToken = (key: string, flags = 'i') => new RegExp(`(?<![\\w])${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z_])\\S*`, flags);

/** Whether `options` holds the option `key` (Offset is not Tool_Offset). */
export function hasOption(options: string, key: string): boolean {
  return optionToken(key).test(options);
}

/** The options with `key` taken out when there, else added as `added` at the end. */
export function toggleOption(options: string, key: string, added: string): string {
  if (hasOption(options, key)) return options.replace(optionToken(key, 'gi'), '').replace(/\s+/g, ' ').trim();
  return `${options.trim()} ${added}`.trim();
}

/** A speed as typed for Change Speed: the value (a number, R[n] or AR[n]) and its unit, undefined when none was typed. */
export interface TypedSpeed { value: string; unit?: string }

/** "100", "500mm/sec", "50 %", "R[5]", "R[5]mm/sec" as a speed; undefined for anything else. */
export function parseTypedSpeed(typed: string): TypedSpeed | undefined {
  const m = TYPED_SPEED.exec(typed.trim());
  if (!m) return undefined;
  return { value: m[1].toUpperCase(), unit: m[2]?.toLowerCase() };
}

/** One speed replaced on a line: where, and the new text. */
export interface SpeedEdit { line: number; col: number; len: number; newText: string }

/**
 * One speed on the motion lines of 0-based document lines `start`..`end`: a speed typed without a unit keeps each
 * line's own; a line it does not fit (speedFits) is left as it is and counted; a line with no speed written
 * (max_speed) is left.
 */
export function planSetSpeed(prog: TpProgram, start: number, end: number, speed: TypedSpeed): { edits: SpeedEdit[]; skipped: number } {
  const edits: SpeedEdit[] = [];
  let skipped = 0;
  for (const l of prog.lines) {
    const sp = l.motion?.speed;
    if (!sp || l.line < start || l.line > end) continue;
    const unit = speed.unit ?? sp.unit;
    if (!speedFits(l.motion!.type, speed.value, unit)) { skipped++; continue; }
    const newText = speed.value + unit;
    if (newText !== sp.value + sp.unit) edits.push({ line: sp.span.line, col: sp.span.col, len: sp.span.len, newText });
  }
  return { edits, skipped };
}
