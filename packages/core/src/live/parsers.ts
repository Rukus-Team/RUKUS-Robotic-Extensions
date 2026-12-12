/**
 * Parsers for the controller-generated diagnostic files used by the live tier.
 * Formats verified against an R-30iB Plus (V9.40) SpotTool+ backup.
 */
import type { CurrentPosition, CartPosition, TaskState, TaskStatus, TaskFrame, IoPoint, AlarmEntry, ControllerInfo } from './types';

export function parseControllerInfo(text: string): ControllerInfo {
  const info: ControllerInfo = {};
  const f = /^F Number:\s*(\S+)/m.exec(text); if (f) info.fNumber = f[1];
  const v = /^\$VERSION:\s*(.+?)\s*$/m.exec(text); if (v) info.version = v[1].trim();
  const a = /^\s*VERSION\s*:\s*(.+?)\s*$/m.exec(text); if (a) info.application = a[1].trim();
  const d = /^DATE:\s*(.+?)\s*$/m.exec(text); if (d) info.date = d[1].trim();
  const n = /Robot Name\s+(\S+)/.exec(text); if (n) info.robotName = n[1];
  return info;
}

/**
 * CURPOS.DG:
 *   CURRENT JOINT POSITION:  Joint   1:   -101.43 ...  EXTAXS: 1:    100.00
 *   Frame #:   1  Tool #:   1
 *   CURRENT USER FRAME POSITION:  CFG: N U T, 0, 0, 0  X: ... R: ...
 *   CURRENT WORLD POSITION: ...
 */
export function parseCurPos(text: string): CurrentPosition | undefined {
  if (!/CURRENT (ROBOT|JOINT|WORLD|USER FRAME) POSITION/i.test(text)) return undefined;
  const pos: CurrentPosition = { group: 1 };
  const g = /Group #:\s*(\d+)/.exec(text); if (g) pos.group = parseInt(g[1], 10);
  const ft = /Frame #:\s*(\d+)\s+Tool #:\s*(\d+)/.exec(text); if (ft) { pos.frameNo = parseInt(ft[1], 10); pos.toolNo = parseInt(ft[2], 10); }
  const d = /^DATE:\s*(.+?)\s*$/m.exec(text); if (d) pos.timestamp = d[1].trim();

  const sections = text.split(/^(?=CURRENT [A-Z ]+POSITION:)/m);
  for (const sec of sections) {
    const head = /^CURRENT ([A-Z ]+) POSITION:/.exec(sec);
    if (!head) continue;
    const kind = head[1].trim();
    if (kind === 'JOINT') {
      const joints: number[] = [];
      for (const m of sec.matchAll(/Joint\s+(\d+):\s*(-?[\d.]+)/g)) joints[parseInt(m[1], 10) - 1] = parseFloat(m[2]);
      pos.joint = { joints, ext: parseExt(sec) };
    } else if (kind === 'USER FRAME' || kind === 'WORLD') {
      const cart = parseCart(sec);
      if (cart) { if (kind === 'WORLD') pos.world = cart; else pos.userFrame = cart; }
    }
  }
  return pos;
}

function parseExt(sec: string): number[] {
  const ext: number[] = [];
  for (const m of sec.matchAll(/EXTAXS:\s*(\d+):\s*(-?[\d.]+)/g)) ext[parseInt(m[1], 10) - 1] = parseFloat(m[2]);
  return ext;
}

function parseCart(sec: string): CartPosition | undefined {
  const get = (k: string) => { const m = new RegExp(`^\\s*${k}:\\s*(-?[\\d.]+)`, 'm').exec(sec); return m ? parseFloat(m[1]) : undefined; };
  const x = get('X'), y = get('Y'), z = get('Z'), w = get('W'), p = get('P'), r = get('R');
  if ([x, y, z, w, p, r].some(v => v === undefined)) return undefined;
  const cfg = /CFG:\s*(.+?)\s*$/m.exec(sec);
  return { x: x!, y: y!, z: z!, w: w!, p: p!, r: r!, config: cfg?.[1].trim(), ext: parseExt(sec) };
}

/**
 * PRGSTATE.DG:
 *   TASK STATES:
 *   1      MHMENUC status = ABORTED
 *   ******  History Data  ******
 *   Routine depth: 0  Routine: MHMENUC
 *   Line:    75       Program: MHMENUC     Type: PC
 */
export function parsePrgState(text: string): TaskState[] {
  const out: TaskState[] = [];
  // Two head forms. An idle task: "7     LOADCELL status = ABORTED". An active one (V9.40, seen on
  // ROBOGUIDE SpotTool+ and HandlingTool 2026-10-01): "14  TOOL1MNT PAUSED @ 37 in TOOL1MNT of TOOL1MNT"
  // - no "status =", so it used to be skipped and a running or paused program went unseen.
  const blocks = text.split(/^(?=[ \t]*\d+[ \t]+(?:\S*[ \t]*status[ \t]*=|\S+[ \t]+[A-Z]+[ \t]*@[ \t]*\d+[ \t]+in[ \t]))/m);
  for (const b of blocks) {
    const idle = /^[ \t]*(\d+)[ \t]+(\S*?)[ \t]*status[ \t]*=[ \t]*([A-Z]+)/.exec(b);
    const active = idle ? null : /^[ \t]*(\d+)[ \t]+(\S+)[ \t]+([A-Z]+)[ \t]*@[ \t]*(\d+)[ \t]+in[ \t]+(\S+)[ \t]+of[ \t]+(\S+)/.exec(b);
    const head = idle ?? active;
    if (!head) continue;
    const status = normalizeStatus(head[3]);
    const task: TaskState = { taskNo: parseInt(head[1], 10), name: head[2] || '(empty slot)', status, stack: [] };
    let pendingRoutine: { depth: number; routine: string } | undefined;
    for (const line of b.split(/\r?\n/)) {
      const rd = /Routine depth:\s*(\d+)\s+Routine:\s*(\S+)/.exec(line);
      if (rd) { pendingRoutine = { depth: parseInt(rd[1], 10), routine: rd[2] }; continue; }
      const lp = /Line:\s*(\d+)\s+Program:\s*(\S+)\s+Type:\s*(\S+)/.exec(line);
      if (lp) {
        const frame: TaskFrame = { line: parseInt(lp[1], 10), program: lp[2], type: lp[3], routine: pendingRoutine?.routine, depth: pendingRoutine?.depth };
        task.stack.push(frame);
        pendingRoutine = undefined;
      }
    }
    // the active head line already says where it is, for a block that carries no Line: detail
    if (!task.stack.length && active) task.stack.push({ line: parseInt(active[4], 10), program: active[6], routine: active[5], type: 'TP' });
    task.current = task.stack[0];
    out.push(task);
  }
  return out;
}

function normalizeStatus(s: string): TaskStatus {
  const u = s.toUpperCase();
  if (u.startsWith('RUN')) return 'RUNNING';
  if (u === 'PAUSED') return 'PAUSED';
  if (u === 'PAUSING') return 'PAUSING';
  if (u === 'ABORTED') return 'ABORTED';
  if (u.startsWith('ABORT')) return 'ABORTING';
  return 'UNKNOWN';
}

const IO_PREFIX: Record<string, string> = {
  DIN: 'DI', DOUT: 'DO', RI: 'RI', RO: 'RO', RDI: 'RI', RDO: 'RO', GIN: 'GI', GOUT: 'GO', AIN: 'AI', AOUT: 'AO',
  UI: 'UI', UO: 'UO', UOPIN: 'UI', UOPOUT: 'UO', SI: 'SI', SO: 'SO', SOPIN: 'SI', SOPOUT: 'SO', FLG: 'F', MRK: 'M', WDI: 'WI', WDO: 'WO', WSI: 'WSI', WSO: 'WSO',
};

/** IOSTATE.DG:  DIN[  25] OFF  ZONE 1 CLR   /  GIN[   1] 0  PROG SELECT BITS  /  "ON *" or "SIM" marks simulated */
export function parseIoState(text: string): IoPoint[] {
  const out: IoPoint[] = [];
  // a V9.40 controller lists its flags two to a line ("FLG[   1] OFF      FLG[ 513] OFF"): the second is a point of
  // its own, of the same type, kept back until the type changes so the numbers stay in order
  let second: IoPoint[] = [];
  let columnKind: string | undefined;
  const point = (kind: string, m: RegExpMatchArray, comment: string): IoPoint => {
    const raw = m[4];
    const value: 'ON' | 'OFF' | number = raw === 'ON' || raw === 'OFF' ? raw : parseInt(raw, 10);
    return { kind, index: parseInt(m[2], 10), value, simulated: !!m[3] || !!m[5], comment: comment.trim() };
  };
  // [ \t] rather than \s: a trailing \s* would swallow the newline and the next row when the comment is blank
  for (const m of text.matchAll(/^[ \t]*([A-Z]+)\[[ \t]*(\d+)\][ \t]+(SIM[ \t]+)?(ON|OFF|-?\d+)([ \t]*\*)?[ \t]{0,3}([^\r\n]*?)[ \t]*$/gm)) {
    const kind = IO_PREFIX[m[1]];
    if (!kind) continue;
    if (kind !== columnKind) { out.push(...second); second = []; columnKind = kind; }
    // a second point on the same line: after two or more blanks, the same prefix, a value of its own (a comment
    // that names a signal, "SND RBT TO DO[1]: MAINT", has none)
    const next = [...m[6].matchAll(/[ \t]{2,}([A-Z]+)\[[ \t]*(\d+)\][ \t]+(SIM[ \t]+)?(ON|OFF|-?\d+)(?![^ \t*])([ \t]*\*)?[ \t]{0,3}(.*)$/g)].find(n => n[1] === m[1]);
    out.push(point(kind, m, next ? m[6].slice(0, next.index) : m[6]));
    if (next) second.push(point(kind, next, next[6]));
  }
  out.push(...second);
  return out;
}

/**
 * ERRALL.LS / ERRACT.LS rows (ERRACT.LS is the active list in ERRALL's row format):
 *   798" 23-AUG-26 13:20:34 " INTP-213 TeachMem still ON (-PMC-, 1) UALM[23]    " " WARN     00000000"    "
 *   94" 10-OCT-26 23:45:08 " SYST-212 Need to apply to DCS param   " " STOP.G      00100110"
 */
export function parseAlarms(text: string): AlarmEntry[] {
  const out: AlarmEntry[] = [];
  // message, then the second column (empty, or the loader's cause), then the severity (RUKUS Studio FanucText.AlarmRow):
  //   1" 07-NOV-26 14:02:11 " ASBN-009 on line 23, column 28 " ASBN-092 Undefined instruction " WARN 00000000"
  for (const m of text.matchAll(/^[ \t]*(\d+)"[ \t]*(\d{2}-[A-Z]{3}-\d{2}[ \t]+\d{2}:\d{2}:\d{2})[ \t]*"[ \t]*([^"\r\n]*?)[ \t]*"[ \t]*([^"\r\n]*?)[ \t]*"[ \t]*([A-Z]*)[^"\r\n]*"/gm)) {
    const message = m[3].replace(/\s+/g, ' ').trim();
    const isReset = /^R E S E T$/.test(message);
    const code = /^([A-Z]{2,5}-\d{3})/.exec(message)?.[1];
    const cause = m[4].replace(/\s+/g, ' ').trim() || undefined;
    out.push({ seq: parseInt(m[1], 10), time: m[2], code, message, severity: m[5] || (isReset ? 'RESET' : ''), isReset, ...(cause ? { cause } : {}) });
  }
  return out;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** "10-OCT-26 11:02:40" (dd-MMM-yy HH:mm:ss) as a sortable number; NaN when it does not parse */
export function alarmTime(time: string): number {
  const m = /^(\d{2})-([A-Z]{3})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/.exec(time.trim());
  const month = m ? MONTHS.indexOf(m[2]) : -1;
  if (!m || month < 0) return NaN;
  return Date.UTC(2000 + +m[3], month, +m[1], +m[4], +m[5], +m[6]);
}

/**
 * Alarm rows newest first. The file order is not assumed: an R-30iB Plus (V9.40) writes ERRALL.LS
 * newest first, older files oldest first. The first and last rows' own times decide; on equal
 * times the lower row number is the newer one.
 */
export function newestFirst(rows: AlarmEntry[]): AlarmEntry[] {
  if (rows.length < 2) return rows.slice();
  const first = alarmTime(rows[0].time), last = alarmTime(rows[rows.length - 1].time);
  const keep = first !== last && !isNaN(first) && !isNaN(last) ? first > last : rows[0].seq <= rows[rows.length - 1].seq;
  return keep ? rows.slice() : rows.slice().reverse();
}

/** Current errors: the newest rows up to (not including) the latest RESET, alarm codes only. */
export function activeAlarms(rows: AlarmEntry[], max = 8): AlarmEntry[] {
  const out: AlarmEntry[] = [];
  for (const a of newestFirst(rows)) {
    if (a.isReset) break;
    if (a.code) out.push(a);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * True when the text is the controller's ERRACT.LS listing (its header names it), not a page
 * the web server sent in its place (its home page answers any file name when not ready).
 */
export function isErrActListing(text: string): boolean {
  return /\bERRACT\.LS\b/i.test(text);
}

/**
 * The controller's active alarms. ERRACT.LS is the controller's own active list (ERRALL's row
 * format; only the header when nothing is active - R-30iB Plus V9.40, ROBOGUIDE 2026-10-13), so
 * when it answers it is the answer, empty included. Only where it is missing or unreadable are
 * ERRALL.LS's rows since the last RESET used instead. ERRCURR.LS is never read: on V9.40 it is
 * a version/feature dump, not an alarm list.
 */
export async function readActiveAlarms(read: (file: string) => Promise<string>, max = 8): Promise<AlarmEntry[]> {
  try {
    const act = await read('ERRACT.LS');
    if (isErrActListing(act)) return activeAlarms(parseAlarms(act), max);
  } catch { /* no ERRACT.LS: fall back to the log */ }
  try {
    return activeAlarms(parseAlarms(await read('ERRALL.LS')), max);
  } catch {
    return [];
  }
}

/** The one line Get Controller Errors shows: what is active now (ERRACT.LS), not a history. */
export function activeAlarmsMessage(robot: string, alarms: readonly AlarmEntry[]): string {
  if (!alarms.length) return `No active alarms on ${robot}.`;
  return `${alarms.length} active alarm${alarms.length === 1 ? '' : 's'} on ${robot}: ${alarms[0].message}`;
}

export type AlarmPriority ='High' | 'Medium' | 'Low' | 'Info';

/** Severity column as a priority: STOP/SERVO/ABORT/SYSTEM high, PAUSE medium, WARN low, else info. */
export function alarmPriority(severity: string): AlarmPriority {
  const s = severity.toUpperCase();
  if (/STOP|SERVO|ABORT|SYSTEM/.test(s)) return 'High';
  if (s.includes('PAUSE')) return 'Medium';
  if (s.includes('WARN')) return 'Low';
  return 'Info';
}

/** Priority as a symbol and a word, never colour alone. */
export function alarmPriorityLabel(severity: string): string {
  const p = alarmPriority(severity);
  return `${{ High: '■', Medium: '▲', Low: '●', Info: '○' }[p]} ${p}`;
}

/** Numeric summary for the tree/tooltips */
export function fmtCart(c: CartPosition): string {
  const f = (n: number) => n.toFixed(2);
  return `X ${f(c.x)}  Y ${f(c.y)}  Z ${f(c.z)}  W ${f(c.w)}  P ${f(c.p)}  R ${f(c.r)}${c.ext.length ? '  E' + c.ext.map((e, i) => `${i + 1} ${f(e)}`).join(' E') : ''}`;
}
export function fmtJoints(j: number[]): string { return j.map((v, i) => `J${i + 1} ${v.toFixed(2)}`).join('  '); }
