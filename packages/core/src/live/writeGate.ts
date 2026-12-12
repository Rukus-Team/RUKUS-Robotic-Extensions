/* writeGate.ts - RUKUS Robotic Extensions
 * The one write gate: every change to a robot (FANUC upload/delete, ABB action/backup) is checked, confirmed and logged here.
 * Created 2026-12-11 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - first version: allowed check, RUKUS lock, confirmation naming action + object + robot + address, log line
 * Known issues: the put-back after a refused FANUC upload writes without a confirmation of its own (it is part of the confirmed upload)
 *
 * Read freely, write on purpose (engineering standards, Robots and controllers): a write happens
 * only on a user command, after a confirmation that names the action, the object, the robot and
 * its address, with Cancel as the default; it is refused when writes are off for that robot or
 * RUKUS has it write-locked; and every outcome is logged. The brands call `passWriteGate` (or
 * `throughWriteGate`) with their own state and confirmation; the decisions here are pure and
 * tested, the asking is the caller's `confirm` (confirmWrite.ts in VS Code).
 */

//#region Types

/** The robot a write goes to. */
export interface WriteTarget { readonly name: string; readonly host: string }

/** One write as the user will see it: "Upload" "MAIN.LS" to R1 (10.0.0.5). */
export interface WriteRequest {
  /** the outcome, as the button says it: "Upload", "Delete", "Motors On" */
  readonly action: string;
  /** what it touches: a file, a signal, a module */
  readonly object: string;
  readonly robot: WriteTarget;
  /** what else the user should know before saying yes */
  readonly detail?: string;
}

/** What the brand knows about the robot right now. */
export interface WriteState {
  /** undefined when writes to this robot are allowed; else why not (a setting that is off) */
  readonly notAllowed?: string;
  /** RUKUS has the robot write-locked */
  readonly locked?: boolean;
  /** the user confirmed this write already (a typed confirmation, a test run) */
  readonly confirmed?: boolean;
}

/** What the gate needs from its host: a confirmation and a log. */
export interface WriteGateHost {
  confirm(question: string, detail: string, action: string): Promise<boolean>;
  log(robot: string, line: string): void;
}

export type GateOutcome = { readonly pass: true } | { readonly pass: false; readonly reason?: string };

//#endregion

//#region Decisions

/** Why this write may not go ahead at all; undefined when it may (after the confirmation). */
export function writeRefusal(req: WriteRequest, state: WriteState): string | undefined {
  if (state.notAllowed) return state.notAllowed;
  if (state.locked) return `${req.robot.name} is write-locked in RUKUS, so nothing was sent to it. Unlock it in RUKUS (Edit Robot) first.`;
  return undefined;
}

/** The confirmation's question: the action, the object, the robot and its address. */
export function writeQuestion(req: WriteRequest): string {
  return `${whatOf(req)} on ${req.robot.name} (${req.robot.host})?`;
}

/** The rows a confirmation's detail becomes: one per paragraph or sentence, empty ones left out. */
export function detailRows(detail: string): string[] {
  return detail.split(/\n+|(?<=[.!?])\s+(?=[A-Z"(])/).map(s => s.trim()).filter(Boolean);
}

/** The log line for one outcome of one write. */
export function writeLogLine(req: WriteRequest, outcome: 'refused' | 'cancelled' | 'sent' | 'done' | 'failed', why?: string): string {
  return `WRITE ${outcome.toUpperCase()}: ${whatOf(req)} on ${req.robot.name} (${req.robot.host})${why ? ` - ${why}` : ''}`;
}

/** the action and its object, as one phrase (an ABB action names its object in the action) */
function whatOf(req: WriteRequest): string { return [req.action, req.object].filter(Boolean).join(' '); }

//#endregion

//#region Gate

/** Check, confirm (unless already confirmed) and log one write; nothing is sent here. */
export async function passWriteGate(req: WriteRequest, state: WriteState, host: WriteGateHost): Promise<GateOutcome> {
  const refusal = writeRefusal(req, state);
  if (refusal) { host.log(req.robot.name, writeLogLine(req, 'refused', refusal)); return { pass: false, reason: refusal }; }
  if (!state.confirmed && !(await host.confirm(writeQuestion(req), req.detail ?? '', req.action))) {
    host.log(req.robot.name, writeLogLine(req, 'cancelled'));
    return { pass: false };
  }
  host.log(req.robot.name, writeLogLine(req, 'sent'));
  return { pass: true };
}

/**
 * The gate, then the write, then its log line. Undefined when the gate stopped it (the reason,
 * if any, is thrown as an Error so the caller shows it where it shows a failed write).
 * A failed write is logged and rethrown, never retried.
 */
export async function throughWriteGate<T>(req: WriteRequest, state: WriteState, host: WriteGateHost, write: () => Promise<T>): Promise<T | undefined> {
  const gate = await passWriteGate(req, state, host);
  if (!gate.pass) { if (gate.reason) throw new Error(gate.reason); return undefined; }
  try {
    const result = await write();
    host.log(req.robot.name, writeLogLine(req, 'done'));
    return result;
  } catch (e) {
    host.log(req.robot.name, writeLogLine(req, 'failed', e instanceof Error ? e.message : String(e)));
    throw e;
  }
}

//#endregion
