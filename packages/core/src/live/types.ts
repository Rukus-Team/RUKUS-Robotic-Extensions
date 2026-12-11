/* types.ts - RUKUS Robotic Extensions
 * Live-controller types shared by the read-only tier.
 * Created 2026-10-04 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - pollIntervalOf: auto-refresh at least every 2000 ms (D17)
 * Known issues: none
 */
/** Live-controller types shared by the read-only tier. */

/**
 * The shortest auto-refresh interval. Each tick makes the controller generate its .DG files;
 * faster than this loads the controller's web server for nothing a person can read.
 */
export const MIN_POLL_MS = 2000;
export const DEFAULT_POLL_MS = 5000;

/** an auto-refresh interval from a setting, a form or a container file: a number, at least MIN_POLL_MS */
export function pollIntervalOf(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.max(MIN_POLL_MS, Math.round(n)) : DEFAULT_POLL_MS;
}

export interface RobotProfile {
  /** display name, also the SecretStorage key and the fanuc:// authority */
  name: string;
  host: string;
  httpPort: number;
  ftpPort: number;
  ftpUser: string;
  /** device that holds programs and generated diagnostics, e.g. "MD:" */
  device: string;
  /** prefer FTP for file reads (HTTP is the default because it needs no login) */
  useFtp: boolean;
  /** interval used ONLY while auto-refresh is switched on for this robot (off by default) */
  pollIntervalMs: number;
  autoConnect: boolean;
  /**
   * Re-fetch on a timer instead of only when asked. OFF by default and off on every
   * new profile: a controller generates each .DG file on demand, so a background poll
   * is real load on the robot for data nobody is looking at.
   */
  autoRefresh: boolean;
}

export interface JointPosition { joints: number[]; ext: number[] }
export interface CartPosition { x: number; y: number; z: number; w: number; p: number; r: number; config?: string; ext: number[] }
export interface CurrentPosition {
  group: number;
  joint?: JointPosition;
  userFrame?: CartPosition;
  world?: CartPosition;
  frameNo?: number;
  toolNo?: number;
  timestamp?: string;
}

export type TaskStatus = 'RUNNING' | 'PAUSED' | 'ABORTED' | 'ABORTING' | 'PAUSING' | 'UNKNOWN';
export interface TaskFrame { program: string; line: number; type: string; routine?: string; depth?: number }
export interface TaskState {
  taskNo: number;
  name: string;
  status: TaskStatus;
  /** current frame (innermost) */
  current?: TaskFrame;
  stack: TaskFrame[];
}

export interface IoPoint { kind: string; index: number; value: 'ON' | 'OFF' | number; simulated: boolean; comment: string }

export interface AlarmEntry {
  seq: number; time: string; code?: string; message: string; severity: string; isReset: boolean;
  /** the row's second column when it has one: the loader's cause under "ASBN-009 on line 26" ("ASBN-098 Invalid encoding of line") */
  cause?: string;
}

export interface ControllerInfo { fNumber?: string; version?: string; application?: string; robotName?: string; date?: string }

/**
 * One independently fetchable piece of controller state. Nothing is read until the
 * user asks for that piece by name, so opening the Robots view costs the robot nothing.
 */
export type FetchKind = 'info' | 'position' | 'tasks' | 'numregs' | 'io' | 'strregs' | 'posregs' | 'ualarms';

/** what Get everything reads; user alarms (SYSTEM.VA, megabytes) only on their own Get */
export const FETCH_KINDS: FetchKind[] = ['info', 'position', 'tasks', 'numregs', 'io', 'strregs', 'posregs'];

export interface LiveSnapshot {
  robot: string;
  /** per-unit time of the last successful fetch; a missing key means "never asked for" */
  fetchedAt: Map<FetchKind, number>;
  info: ControllerInfo;
  numregs: Map<number, { value: number | string; comment: string }>;
  posregs: Map<number, { comment: string; summary: string; kind: string }>;
  strregs: Map<number, { value: string; comment: string }>;
  /** user alarm messages ($UALRM_MSG) with their severity by name ($UALRM_SEV: WARN, STOP.L...) */
  ualarms: Map<number, { message: string; severity?: string }>;
  io: Map<string, IoPoint>;
  tasks: TaskState[];
  position?: CurrentPosition;
  /** fetch unit → last fetch error, for the UI */
  errors: Map<FetchKind, string>;
  /** the controller's installed software options, read by the brand (FANUC: MD:ORDERFIL.DAT) */
  options?: ControllerOptionEntry[];
  /** what the brand thinks is worth calling out about those options (can it load a .LS, KAREL…) */
  optionHighlights?: OptionHighlight[];
  optionsAt?: number;
}

export interface ControllerOptionEntry { code: string; name: string }
/** `ok` true = installed, false = missing, undefined = a plain fact (application, robot model) */
export interface OptionHighlight { label: string; ok?: boolean; detail: string }

export interface RemoteFile { name: string; size?: number; mtime?: number; isDir: boolean }

/** Which transport moved a file. Reads may fall back; writes are FTP-only. */
export type TransferProtocol = 'ftp' | 'http';

/** One measured request, for the transfer log and the hidden stats command. */
export interface TransferSample {
  at: number;
  robot: string;
  op: string;
  file?: string;
  bytes: number;
  protocol: TransferProtocol;
  /** this read used the non-preferred transport */
  fallback: boolean;
  /** session id, so several files read over one login can be grouped */
  session: number;
  ms: number;
  /** time spent opening the session, when this call opened one */
  loginMs?: number;
}

export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';
