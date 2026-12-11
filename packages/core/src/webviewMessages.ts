/* webviewMessages.ts - RUKUS Robotic Extensions
 * Checks what a webview posts back before the extension acts on it: known types, bounded fields.
 * Created 2026-12-11 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - first version: robot page, ABB page, robot form, Cell page, register table (D12)
 * Known issues: none
 */
// A webview's script runs on data that came from a controller or a file, so its messages are
// untrusted input: each is parsed once here, and anything unknown, too long or the wrong shape
// is dropped (undefined) instead of reaching a command.

//#region Field checks

/** a plain object (not null, not an array) */
export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** printable text of at most `max` characters, or undefined */
export function textField(v: unknown, max: number): string | undefined {
  // eslint-disable-next-line no-control-regex -- the point is to refuse control characters
  return typeof v === 'string' && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v) ? v : undefined;
}

/** text that matches `pattern` (anchored by the caller), or undefined */
export function patternField(v: unknown, pattern: RegExp): string | undefined {
  return typeof v === 'string' && v.length <= 256 && pattern.test(v) ? v : undefined;
}

/** a whole number in [min, max], or undefined */
export function intField(v: unknown, min: number, max: number): number | undefined {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : undefined;
}

/** the message's `type` when it is one of `known` */
function typeOf<T extends string>(m: Record<string, unknown>, known: readonly T[]): T | undefined {
  return (known as readonly unknown[]).includes(m.type) ? m.type as T : undefined;
}

/** a profile from the form: at most 32 keys, each a short string, number or boolean */
export function profileField(v: unknown): Record<string, string | number | boolean> | undefined {
  if (!isRecord(v)) return undefined;
  const entries = Object.entries(v);
  if (entries.length > 32) return undefined;
  const out: Record<string, string | number | boolean> = {};
  for (const [k, x] of entries) {
    const ok = typeof x === 'number' ? Number.isFinite(x) : typeof x === 'boolean' || textField(x, 512) !== undefined;
    if (ok && /^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(k)) out[k] = x as string | number | boolean;
  }
  return out;
}

//#endregion

//#region Robot page (core/live/dashboard.ts)

const PROGRAM = /^[A-Za-z0-9_$-]{1,36}$/;
const REG_KIND = /^[A-Za-z]{1,8}$/;

export const DASHBOARD_COMMANDS = ['ready', 'connect', 'disconnect', 'refresh', 'getAll', 'getPosition', 'getTasks', 'getRegisters',
  'getIo', 'getInfo', 'toggleAuto', 'edit', 'cellPage', 'backup', 'snapshot', 'compare', 'openFile', 'registers', 'revealRunning',
  'rukusMonitor', 'rukusAlarms', 'getOptions', 'showOptions'] as const;

export type DashboardMessage =
  | { type: typeof DASHBOARD_COMMANDS[number] }
  | { type: 'taskLine'; program: string; line: number; kind?: string }
  | { type: 'findUses'; kind: string; index: number }
  | { type: 'optionInfo'; label: string };

/** a robot page message, or undefined when it is not one the page sends */
export function parseDashboardMessage(raw: unknown): DashboardMessage | undefined {
  if (!isRecord(raw)) return undefined;
  const plain = typeOf(raw, DASHBOARD_COMMANDS);
  if (plain) return { type: plain };
  switch (raw.type) {
    case 'taskLine': {
      const program = patternField(raw.program, PROGRAM), line = intField(raw.line, 0, 99999);
      const noKind = raw.kind === undefined || raw.kind === '';
      const kind = noKind ? undefined : patternField(raw.kind, REG_KIND);
      return program && line !== undefined && (noKind || kind) ? { type: 'taskLine', program, line, kind } : undefined;
    }
    case 'findUses': {
      const kind = patternField(raw.kind, REG_KIND), index = intField(raw.index, 0, 999999);
      return kind && index !== undefined ? { type: 'findUses', kind, index } : undefined;
    }
    case 'optionInfo': {
      const label = textField(raw.label, 200);
      return label ? { type: 'optionInfo', label } : undefined;
    }
  }
  return undefined;
}

//#endregion

//#region ABB controller page (abb/live/dashboard.ts)

const RAPID_NAME = /^[A-Za-z][A-Za-z0-9_]{0,31}$/;

export const ABB_PAGE_COMMANDS = ['ready', 'connect', 'disconnect', 'getAll', 'getState', 'getTasks', 'getPosition', 'getSignals',
  'getEvents', 'getNetwork', 'edit', 'backup', 'eventPage', 'signalPage'] as const;

export type AbbPageMessage =
  | { type: typeof ABB_PAGE_COMMANDS[number] }
  | { type: 'optionInfo'; index: number }
  | { type: 'module'; task: string; module: string; moduleType?: string }
  | { type: 'action'; cmd: string }
  | { type: 'pointer'; task: string; which: 'program' | 'motion' };

/** an ABB page message, or undefined when it is not one the page sends */
export function parseAbbPageMessage(raw: unknown): AbbPageMessage | undefined {
  if (!isRecord(raw)) return undefined;
  const plain = typeOf(raw, ABB_PAGE_COMMANDS);
  if (plain) return { type: plain };
  const task = patternField(raw.task, RAPID_NAME);
  switch (raw.type) {
    case 'optionInfo': { const index = intField(raw.index, 0, 9999); return index !== undefined ? { type: 'optionInfo', index } : undefined; }
    case 'action': { const cmd = patternField(raw.cmd, /^[A-Za-z][A-Za-z0-9]{0,47}$/); return cmd ? { type: 'action', cmd } : undefined; }
    case 'pointer': return task && (raw.which === 'program' || raw.which === 'motion') ? { type: 'pointer', task, which: raw.which } : undefined;
    case 'module': {
      const module = patternField(raw.module, RAPID_NAME);
      const noType = raw.moduleType === undefined || raw.moduleType === '';
      const moduleType = noType ? undefined : patternField(raw.moduleType, /^[A-Za-z]{1,16}$/);
      return task && module && (noType || moduleType) ? { type: 'module', task, module, moduleType } : undefined;
    }
  }
  return undefined;
}

//#endregion

//#region Robot form (core/live/robotForm.ts)

export interface RobotFormMessage {
  type: 'ready' | 'test' | 'save' | 'delete' | 'connect' | 'disconnect' | 'action';
  brand?: string;
  profile: Record<string, string | number | boolean>;
  /** kept in memory only; never logged */
  password?: string;
  name?: string;
  originalName?: string;
  connect?: boolean;
  id?: string;
}

const FORM_TYPES = ['ready', 'test', 'save', 'delete', 'connect', 'disconnect', 'action'] as const;

/** a robot form message, or undefined when its type or a field is not what the form sends */
export function parseRobotFormMessage(raw: unknown): RobotFormMessage | undefined {
  if (!isRecord(raw)) return undefined;
  const type = typeOf(raw, FORM_TYPES);
  const optional = (v: unknown, parse: (x: unknown) => string | undefined) => v === undefined || v === '' ? { ok: true, v: undefined } : { ok: parse(v) !== undefined, v: parse(v) };
  const brand = optional(raw.brand, v => patternField(v, /^[a-z][a-z0-9-]{0,23}$/));
  const password = optional(raw.password, v => textField(v, 256));
  const name = optional(raw.name, v => textField(v, 64));
  const originalName = optional(raw.originalName, v => textField(v, 64));
  const id = optional(raw.id, v => patternField(v, /^[A-Za-z0-9_.-]{1,64}$/));
  const profile = raw.profile === undefined ? {} : profileField(raw.profile);
  if (!type || !profile || ![brand, password, name, originalName, id].every(f => f.ok)) return undefined;
  return { type, brand: brand.v, profile, password: password.v, name: name.v, originalName: originalName.v, connect: raw.connect === true, id: id.v };
}

//#endregion

//#region Cell page (core/live/cellPage.ts)

export const CELL_PAGE_COMMANDS = ['ready', 'refresh', 'initCell', 'initRobot', 'addController', 'link', 'unlink'] as const;

export type CellPageMessage =
  | { type: typeof CELL_PAGE_COMMANDS[number] }
  | { type: 'setting'; key: string; value: boolean; scope: 'machine' | 'workspace' }
  | { type: 'editRobot' | 'removeRobot' | 'snapshot'; root: string }
  | { type: 'reveal'; path: string }
  | { type: 'removeController'; name: string };

/** a Cell page message; a setting must be one of `settingKeys` (the toggles the page shows) */
export function parseCellPageMessage(raw: unknown, settingKeys: readonly string[]): CellPageMessage | undefined {
  if (!isRecord(raw)) return undefined;
  const plain = typeOf(raw, CELL_PAGE_COMMANDS);
  if (plain) return { type: plain };
  switch (raw.type) {
    case 'setting': {
      const key = typeof raw.key === 'string' && settingKeys.includes(raw.key) ? raw.key : undefined;
      return key && typeof raw.value === 'boolean' ? { type: 'setting', key, value: raw.value, scope: raw.scope === 'machine' ? 'machine' : 'workspace' } : undefined;
    }
    case 'editRobot': case 'removeRobot': case 'snapshot': {
      const root = textField(raw.root, 4096);
      return root ? { type: raw.type, root } : undefined;
    }
    case 'reveal': { const p = textField(raw.path, 4096); return p ? { type: 'reveal', path: p } : undefined; }
    case 'removeController': { const name = textField(raw.name, 64); return name ? { type: 'removeController', name } : undefined; }
  }
  return undefined;
}

//#endregion

//#region Register table (fanuc/data/registerTable.ts)

export interface RegisterTableMessage {
  find?: { kind: string; index: number; folder: string };
  copy?: string;
  robot?: string;
}

/** a register table message: only the fields that pass are kept */
export function parseRegisterTableMessage(raw: unknown): RegisterTableMessage | undefined {
  if (!isRecord(raw)) return undefined;
  const out: RegisterTableMessage = {};
  if (isRecord(raw.find)) {
    const kind = patternField(raw.find.kind, REG_KIND), index = intField(raw.find.index, 0, 999999), folder = textField(raw.find.folder, 1024);
    if (kind && index !== undefined && folder !== undefined) out.find = { kind, index, folder };
  }
  const copy = textField(raw.copy, 4096);
  if (copy) out.copy = copy;
  const robot = textField(raw.robot, 1024);
  if (robot !== undefined) out.robot = robot;
  return out.find || out.copy || out.robot !== undefined ? out : undefined;
}

//#endregion
