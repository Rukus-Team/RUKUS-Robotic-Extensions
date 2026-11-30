/**
 * What the lines at the top of a TP listing (.LS) mean: the section markers (/PROG, /ATTR, /MN ...) and
 * the header's attributes (OWNER, PROTECT, the TCD task settings, DEFAULT_GROUP ...), for the hover.
 * Pure: no editor types, so the VS Code extension and RUKUS's worker read it the same way.
 * The TCD details (bit values, typical defaults, alarm numbers) are from Sam's TCD reference. Where a value changes the meaning (PROTECT = READ, a group mask,
 * a TCD number that is not the default), the hover says what THIS program's value means.
 */

export interface HeaderDoc {
  /** The word hovered, as it is written (`TASK_PRIORITY`, `/MN`). */
  name: string;
  /** Markdown lines for the hover. */
  lines: string[];
  /** Columns of the word on its line (end exclusive). */
  start: number;
  end: number;
}

interface Entry {
  title: string;
  text: string[];
  /** What this program's value means, when it says more than the text; undefined for nothing to add. */
  value?: (value: string) => string | undefined;
}

const num = (v: string): number | undefined => (/^-?\d+$/.test(v.trim()) ? parseInt(v.trim(), 10) : undefined);

/** What each bit of ABORT_REQUEST switches off (Sam's TCD reference, confirmed by him 2026-11-29). */
export const ABORT_BITS: readonly [number, string][] = [
  [1, 'CSTOPI, the cycle stop input from the PLC / UOP'],
  [2, 'ABORT ALL on the teach pendant (FCTN menu)'],
  [4, 'an abort raised by error / alarm recovery'],
];

/** What each bit of PAUSE_REQUEST switches off. */
export const PAUSE_BITS: readonly [number, string][] = [
  [1, 'HOLD (the UOP / PLC input or the pendant\'s HOLD key)'],
  [2, 'SFSPD, the safety speed input (fence open)'],
  [4, 'a pause caused by a system alarm or fault'],
];

/** The table of a bit mask's values, as hover lines. */
function bitTable(bits: readonly [number, string][]): string[] {
  return ['', '| Value | Ignores |', '|---|---|', ...bits.map(([b, what]) => `| \`${b}\` | ${what} |`), '| `7` | all of them (1 + 2 + 4) |', '', 'Add the values to combine them.'];
}

/** What a mask value ignores, in words: `3` -> the first two sources. Undefined for 0 or a value with no known bit. */
export function ignoredBy(value: number, bits: readonly [number, string][]): string | undefined {
  const on = bits.filter(([b]) => (value & b) !== 0).map(([, what]) => what);
  return on.length ? on.join('; ') : undefined;
}

/** `1,*,*,*,*` -> the groups switched on, 1-based. */
export function groupsOf(mask: string): number[] {
  return mask.split(',').map((g, i) => (g.trim() === '1' ? i + 1 : 0)).filter(n => n > 0);
}

const SECTIONS: Record<string, Entry> = {
  '/PROG': { title: 'Program name', text: ['Starts the listing. The name after it is the name the controller stores the program under.'] },
  '/ATTR': { title: 'Program header', text: ['The program\'s attributes, as the pendant shows them on the program DETAIL screen: who made it, its comment, dates, protection, task settings and motion groups.'] },
  '/APPL': { title: 'Application data', text: ['Settings an application package keeps with the program (handling, arc, spot ...). Written by the controller.'] },
  '/MN': { title: 'Program lines', text: ['The program\'s instructions, one numbered line each. A line that starts with `:` continues the line above.'] },
  '/POS': { title: 'Positions', text: ['The positions `P[n]` the motion lines use, each with its group, frames (UF, UT), configuration and coordinates.'] },
  '/END': { title: 'End of the program', text: ['Nothing after this line is read.'] },
};

const ATTRIBUTES: Record<string, Entry> = {
  OWNER: {
    title: 'Owner', text: ['Who made the program.'],
    value: v => (/^MNEDITOR$/i.test(v) ? '`MNEDITOR`: made or last edited on the teach pendant.' : /^ASCBIN$/i.test(v) ? '`ASCBIN`: loaded from a text listing (.LS).' : undefined),
  },
  COMMENT: { title: 'Comment', text: ['The program\'s comment, shown beside its name in the SELECT list.'] },
  PROG_SIZE: { title: 'Program size', text: ['The size of the program in bytes, as the controller wrote it. The controller works it out again when the program is loaded.'] },
  CREATE: { title: 'Created', text: ['The date and time the program was made.'] },
  MODIFIED: { title: 'Modified', text: ['The date and time the program was last changed.'] },
  FILE_NAME: { title: 'Copy source', text: ['The program this one was copied from. Empty for a program made new.'] },
  VERSION: { title: 'Version', text: ['A version number kept with the program. 0 unless someone set it.'] },
  LINE_COUNT: { title: 'Line count', text: ['How many numbered lines /MN has. The controller counts them again when the program is loaded.'] },
  MEMORY_SIZE: { title: 'Memory size', text: ['The memory the program takes on the controller, in bytes.'] },
  PROTECT: {
    title: 'Write protection', text: ['Whether the program can be changed on the controller.'],
    value: v => (/^READ_WRITE$/i.test(v) ? '`READ_WRITE`: it can be edited.' : /^READ$/i.test(v) ? '`READ`: write-protected. It cannot be edited or deleted on the pendant until protection is switched off on its DETAIL screen.' : undefined),
  },
  TCD: { title: 'Task control data', text: ['How the program runs as a task: its stack, its priority, its time slice, whether it lights the BUSY lamp, and which abort and pause requests it ignores.'] },
  STACK_SIZE: {
    title: 'Stack size', text: ['Working memory for the task, in 32-bit words. `0` = the controller\'s default (typically 500 words). Raise it (for example `1000` to `4000`) only when the program stops with a stack overflow alarm (`INTP-311` or `MEMO-073`): deeply nested CALLs, heavy math.'],
    value: v => (num(v) ? `This program asks for a stack of ${num(v)}.` : undefined),
  },
  TASK_PRIORITY: {
    title: 'Task priority', text: ['The program\'s turn among programs running at the same time (RUN, background tasks). `50` = the default, for normal motion programs. A lower number runs first: `1` to `49` for time-critical monitoring or fast PLC / I/O handshakes, `51` to `99` for logging and housekeeping that may wait.'],
    value: v => { const n = num(v); return n === undefined || n === 50 ? undefined : n < 50 ? `${n}: runs before programs of the default priority.` : `${n}: runs after programs of the default priority.`; },
  },
  TIME_SLICE: {
    title: 'Time slice', text: ['How long the task runs before another task of the same priority gets its turn, in milliseconds. `0` = the controller\'s default (typically 8 or 16 ms), or it gives way at WAIT and motion statements. A number (`8`, `16`, `32`) makes it give way after that long, so a tight loop without WAIT does not starve the others.'],
    value: v => (num(v) ? `This program gives way after ${num(v)} ms.` : undefined),
  },
  BUSY_LAMP_OFF: {
    title: 'BUSY lamp', text: ['`0` = the BUSY lamp is on while this program runs. `1` = this program does not light it (a background task, so the panel does not look busy while the arm stands still).'],
    value: v => (num(v) === 1 ? 'This program does not light the BUSY lamp.' : undefined),
  },
  ABORT_REQUEST: {
    title: 'Ignored abort requests', text: ['Which abort requests the program ignores, as a sum of bit values. `0` = none: every abort ends it. Used for a background task that must keep running when the production program is aborted.', ...bitTable(ABORT_BITS)],
    value: v => { const n = num(v); const what = n ? ignoredBy(n, ABORT_BITS) : undefined; return !n ? undefined : (n & 7) === 7 ? 'This program ignores every abort request.' : what ? `This program ignores: ${what}.` : undefined; },
  },
  PAUSE_REQUEST: {
    title: 'Ignored pause requests', text: ['Which pause requests the program ignores: the DETAIL screen\'s **Ignore pause**. `0` = none: HOLD, IMSTP or a fault pauses it. Used for a task without motion that must keep talking to a PLC while the robot is held or faulted (a heartbeat, monitoring).', ...bitTable(PAUSE_BITS)],
    value: v => { const n = num(v); const what = n ? ignoredBy(n, PAUSE_BITS) : undefined; return !n ? undefined : (n & 7) === 7 ? 'This program keeps running when the robot is held or faulted (Ignore pause is on).' : what ? `This program ignores: ${what}.` : undefined; },
  },
  DEFAULT_GROUP: {
    title: 'Motion groups (group mask)', text: ['The motion groups the program controls, one place per group: `1` = it moves that group, `*` = it does not. A program with no group (`*,*,*,*,*`) has no motion and may run while another program moves the robot.'],
    value: v => { const g = groupsOf(v); return /[1*]/.test(v) ? (g.length ? `This program moves group${g.length === 1 ? '' : 's'} ${g.join(', ')}.` : 'This program moves no group.') : undefined; },
  },
  CONTROL_CODE: { title: 'Control code', text: ['Flags the controller keeps for the program. Leave them as written.'] },
};

/** `NAME = value;` / `NAME = value,` on a header line: the value, without its end mark and quotes. */
function valueAfter(text: string, end: number): string | undefined {
  const m = /^\s*=\s*(.*?)\s*[;,]?\s*$/.exec(text.slice(end));
  return m ? m[1].replace(/^"(.*)"$/, '$1') : undefined;
}

function entryDoc(name: string, entry: Entry, value: string | undefined, start: number): HeaderDoc {
  const lines = [`**${name}** — ${entry.title}`, '', ...entry.text];
  const says = value !== undefined && value !== '' ? entry.value?.(value) : undefined;
  if (says) lines.push('', says);
  return { name, lines, start, end: start + name.length };
}

/**
 * The header help for the word at `character` of `text`. `inHeader`: the line is above /MN (attribute
 * names mean something only there; a section marker is explained wherever it starts a line).
 */
export function headerDocAt(text: string, character: number, inHeader: boolean): HeaderDoc | undefined {
  const section = /^(\/[A-Z]+)\b/.exec(text);
  if (section && SECTIONS[section[1]] && character < section[1].length) return entryDoc(section[1], SECTIONS[section[1]], undefined, 0);
  if (!inHeader) return undefined;
  for (const m of text.matchAll(/[A-Z][A-Z_]*/g)) {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    if (character < start || character >= end) continue;
    const entry = ATTRIBUTES[m[0]];
    // an attribute is a name at the start of its line (or after `TCD:`), not a word inside a comment's text
    if (!entry || !/^(\s*|\s*TCD:\s*)$/.test(text.slice(0, start))) return undefined;
    return entryDoc(m[0], entry, m[0] === 'TCD' ? undefined : valueAfter(text, end), start);
  }
  return undefined;
}

/** Every header word that has help (tests, and the list of what the hover covers). */
export const HEADER_WORDS: readonly string[] = [...Object.keys(SECTIONS), ...Object.keys(ATTRIBUTES)];
