/* robotManager.ts - RUKUS Robotic Extensions
 * Robot profiles, connections, snapshots and every read/write to a FANUC controller (HTTP and FTP sessions).
 * Created 2026-10-04 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - auto-refresh interval at least 2000 ms from every source (D17)
 *          2026-12-11 Samuel Martinez - withHeldPassword: a password held in memory for the form's Test (D16)
 *          2026-12-11 Samuel Martinez - the connect probe reports a 404 from the home page as the wrong Web port (D-205) instead of connecting
 *          2026-12-11 Samuel Martinez - one FTP login per Get / auto-refresh tick for every kind; LIST takes a pattern (LIST *.TP); readBinaryMany takes listing entries (their sizes) and a session already open; regions
 *          2026-12-11 Samuel Martinez - every device and file name is checked before it reaches an FTP command or HTTP path
 * Known issues: none
 */
/**
 * Robot profiles, connections and the ON-DEMAND fetch model.
 *
 * Read-only: nothing here writes to a robot. And nothing here reads from a robot
 * unless somebody asked for that specific piece of data. A FANUC controller
 * GENERATES each .DG diagnostic file at the moment it is requested, so a background
 * poll is real work for the robot, forever, for data nobody is looking at. Connecting
 * therefore costs one static page, and every panel stays empty until its Get button
 * is pressed. Auto-refresh exists but is off by default and, when on, only re-fetches
 * the units that already have data.
 */
import * as vscode from 'vscode';
import { robotConnectionsEnabled } from '../experimental';
import { httpGet, httpGetText, httpGetBinary, httpList, deviceToPath } from './http';
import type { TransferHandle, TransferKind, TransferQueue, TransferVisibility } from '../transferQueue';
import { FtpClient, globToRegExp } from './ftp';
import { checkRemoteName, refName, refSizes, type RemoteRef } from './remoteNames';
import { robotUri } from './fs';
import { parseControllerInfo, parseCurPos, parsePrgState, parseIoState } from './parsers';
import { isNoAnswer, isFtpAuthFailure, probeAnswer, WrongWebPortError } from './connectionHints';
import { protocolOrder } from './protocol';
import { config } from '../util';
import { tcpOpen } from './netScan';
import { FETCH_KINDS, pollIntervalOf } from './types';
import type { RobotProfile, LiveSnapshot, ConnectionState, RemoteFile, FetchKind, ControllerOptionEntry, OptionHighlight, TransferProtocol, TransferSample } from './types';
import type { CellControllerSpec } from '../robotContainers';
import { upsertCellController, removeCellController } from '../robotContainers';
import { getBoundSecret, storeBoundSecret, deleteBoundSecret, HeldSecrets } from './boundSecrets';
import { fanucIdentityMismatch, fanucExpectationOf, type ExpectedFanuc } from './fanucIdentity';
import type { ControllerInfo } from './types';
import { errorDetail } from '../errors';

/**
 * What this extension has asked of one controller since VS Code started.
 *
 * Kept because "does this bog the robot down?" should be answerable rather than
 * believed. Every read goes through readText / readBinary / listFiles, so a request
 * that is not counted here is a request that bypassed the transport - which is exactly
 * the bug this would be watching for.
 */
export interface RobotTraffic {
  /** requests issued, including the connect probe and failed ones */
  requests: number;
  /** bytes received, as counted by the transport */
  bytes: number;
  /** when the last request was issued, or undefined if none yet */
  lastAt?: number;
  /** what the last request asked for, for the tooltip */
  lastWhat?: string;
}

/**
 * One open transport for a logical operation. A push keeps one of these for its
 * preflight, gate, write and read-back, so the controller sees one login instead of
 * one per step. Reads may be HTTP; writes are FTP-only.
 */
/** What a queued transfer calls itself in the status bar / QuickPick. */
export interface TransferMeta {
  kind: TransferKind;
  label: string;
  file?: string;
  visibility?: TransferVisibility;
}

export interface TransferSession {
  readonly protocol: TransferProtocol;
  /** this session used the non-preferred transport */
  readonly fallback: boolean;
  readonly device: string;
  readonly id: number;
  readText(file: string): Promise<string>;
  readBinary(file: string): Promise<Buffer>;
  write(file: string, data: Uint8Array): Promise<void>;
  /** the device's files; `pattern` (`*.TP`) asks a FANUC for real sizes and dates */
  list(pattern?: string): Promise<RemoteFile[]>;
  /** deletes one file on the device (FTP DELE); only the put-back after a refused program uses it */
  remove(file: string): Promise<void>;
  readMany(files: readonly RemoteRef[], onFile: (name: string, result: { data: Uint8Array } | { error: string }, index: number) => void, isCancelled?: () => boolean, signal?: AbortSignal): Promise<void>;
  close(): Promise<void>;
}

export interface RobotConnection {
  profile: RobotProfile;
  source: 'workspace' | 'user';
  state: ConnectionState;
  error?: string;
  snapshot?: LiveSnapshot;
  timer?: NodeJS.Timeout;
  busy: boolean;
  traffic: RobotTraffic;
  /** last heartbeat result: true = the controller answered, false = it did not; undefined = not checked yet */
  reachable?: boolean;
  /** when the last heartbeat ran, ms */
  pingedAt?: number;
  /** the heartbeat is queued/paused while a transfer owns the robot; do not read this as "disconnected" */
  heartbeatPaused?: boolean;
}

/**
 * Thrown by `connect` when an HTTP profile's web server accepts the TCP connection but never
 * answers - a FANUC controller's HTTP server can wedge like this after a transfer is cut
 * mid-flight - while FTP on the same controller does answer. The command layer turns it into an
 * offer to read over FTP instead.
 */
export class WebServerUnreachableError extends Error {
  constructor(public readonly robot: string, public readonly host: string, public readonly cause?: string) {
    super(`the web server at ${host} is not answering`);
    this.name = 'WebServerUnreachableError';
  }
}

/** The fetch kinds whose file is a register dump, read by the brand's own parser. */
export type RegisterFetchKind = 'numregs' | 'strregs' | 'posregs' | 'ualarms';

/**
 * Readers for the register dumps, installed by the brand that talks to this controller
 * (FANUC: NUMREG.VA, STRREG.VA, POSREG.VA). Core fetches the file; the brand reads it. Until
 * the live layer becomes a per-brand connector (monorepo phase 4) this is the one seam.
 */
export const registerReaders: Partial<Record<RegisterFetchKind, (snap: LiveSnapshot, text: string) => void>> = {};

/**
 * One fetch unit = one Get button = one file off the controller.
 *
 * `fallback` is only used when the primary 404s. Every unit also fills in whatever
 * controller info the file header happens to carry, because that costs nothing extra.
 */
export interface FetchUnit {
  kind: FetchKind;
  label: string;
  file: string;
  fallback?: string;
  apply(snap: LiveSnapshot, text: string): void;
}

export const FETCH_UNITS: Record<FetchKind, FetchUnit> = {
  // VERSION.DG is the cheapest identity file; PRGSTATE.DG's header carries the same
  // fields on controllers that do not publish it.
  info: { kind: 'info', label: 'Controller info', file: 'VERSION.DG', fallback: 'PRGSTATE.DG', apply: () => { /* header only, and that is applied for every unit */ } },
  position: { kind: 'position', label: 'Current position', file: 'CURPOS.DG', apply: (s, t) => { s.position = parseCurPos(t); } },
  tasks: { kind: 'tasks', label: 'Tasks / running line', file: 'PRGSTATE.DG', apply: (s, t) => { s.tasks = parsePrgState(t); } },
  numregs: { kind: 'numregs', label: 'Numeric registers', file: 'NUMREG.VA', apply: (s, t) => registerReaders.numregs?.(s, t) },
  io: { kind: 'io', label: 'I/O state', file: 'IOSTATE.DG', apply: (s, t) => { s.io = new Map(parseIoState(t).map(p => [`${p.kind}:${p.index}`, p])); } },
  strregs: { kind: 'strregs', label: 'String registers', file: 'STRREG.VA', apply: (s, t) => registerReaders.strregs?.(s, t) },
  posregs: { kind: 'posregs', label: 'Position registers', file: 'POSREG.VA', apply: (s, t) => registerReaders.posregs?.(s, t) },
  // the user alarm texts live in SYSTEM.VA with every other system variable: megabytes, so only on request
  ualarms: { kind: 'ualarms', label: 'User alarms', file: 'SYSTEM.VA', apply: (s, t) => registerReaders.ualarms?.(s, t) },
};

/** what "Get values" on the Registers node pulls in one go */
export const REGISTER_KINDS: FetchKind[] = ['numregs', 'strregs', 'posregs'];

export class RobotManager implements vscode.Disposable {
  //#region Fields and Events

  private readonly _onDidChange = new vscode.EventEmitter<string | undefined>();
  /** fires with the robot name whose data changed (undefined = profile list changed) */
  readonly onDidChange = this._onDidChange.event;
  private readonly _onDidConnect = new vscode.EventEmitter<string>();
  /**
   * Fires once a robot is connected, so the command layer can pull whatever
   * robotCode.live.fetchOnConnect asks for. An event rather than a call inside connect()
   * because one of those things is the file listing, which is the tree's, not ours - and
   * because auto-connect at startup has to take the same path as a button press.
   */
  readonly onDidConnect = this._onDidConnect.event;
  readonly connections = new Map<string, RobotConnection>();
  private readonly disposables: vscode.Disposable[] = [];
  /** guards against a heartbeat overlap while one is still running */
  private heartbeating = false;
  /** one queue per robot: a bulk transfer runs alone, so two sessions never share the wire */
  private readonly transferChains = new Map<string, Promise<unknown>>();
  /** the transport that last worked for a robot, so a fallback is not retried every time */
  private readonly protocolPref = new Map<string, TransferProtocol>();
  /** recent transfers, for the hidden stats command */
  private readonly samples: TransferSample[] = [];
  /** ids of the sessions currently open; the smallest free id is reused (s1 when nothing is open) */
  private readonly activeSessions = new Set<number>();

  //#endregion

  //#region Session Ids

  private allocSessionId(): number {
    let id = 1;
    while (this.activeSessions.has(id)) id++;
    this.activeSessions.add(id);
    return id;
  }

  private releaseSession(id: number): void { this.activeSessions.delete(id); }

  //#endregion

  //#region Fields

  /** Resolves the cell.json root path for workspace-scoped controller storage. Set by Services. */
  cellRootResolver?: () => string | undefined;

  //#endregion

  //#region Lifetime

  constructor(private ctx: vscode.ExtensionContext, private output: vscode.OutputChannel, private queue?: TransferQueue) {
    this.loadProfiles();
    this.disposables.push(vscode.workspace.onDidChangeConfiguration(e => { if (e.affectsConfiguration('robotCode.robots')) this.loadProfiles(); }));
    // trusting the folder lets its own controllers (workspace settings, cell.json) in
    this.disposables.push(vscode.workspace.onDidGrantWorkspaceTrust(() => this.loadProfiles()));
    this.disposables.push(vscode.workspace.onDidChangeConfiguration(e => {
      // untick the experimental switch and every open session ends with it
      if (e.affectsConfiguration('robotCode.experimental.robotConnections') && !robotConnectionsEnabled()) for (const c of this.connections.values()) this.disconnect(c.profile.name);
    }));
    if (robotConnectionsEnabled()) for (const c of this.connections.values()) if (c.profile.autoConnect) void this.connect(c.profile.name).catch(() => { /* the error shows on the node */ });
  }

  dispose() { for (const c of this.connections.values()) this.stopAuto(c); for (const d of this.disposables) d.dispose(); this._onDidChange.dispose(); this._onDidConnect.dispose(); }

  //#endregion

  //#region Profiles

  // ---- profiles ----
  /**
   * Read profiles from VS Code settings. When cellRoot exists, only workspace-scoped profiles are returned.
   * An untrusted folder's own controllers are left out: a cloned repo must not choose the hosts this
   * PC connects to (and sends saved passwords to). `robotCode.robots` is a restricted setting, so
   * `get` already skips the folder's value; `inspect` does not, hence the check.
   */
  static readProfiles(cellRoot?: string): RobotProfile[] {
    const cfg = vscode.workspace.getConfiguration('robotCode');
    let raw: any[];
    if (cellRoot && vscode.workspace.isTrusted) {
      // Cell.json is the source of truth for workspace controllers — only load workspace-scoped settings
      const insp = cfg.inspect<any[]>('robots');
      raw = insp?.workspaceValue ?? [];
    } else {
      raw = cfg.get<any[]>('robots', []);
    }
    const seen = new Set<string>();
    const out: RobotProfile[] = [];
    for (const r of raw) {
      if (!r || typeof r.host !== 'string' || !r.host.trim()) continue;
      const name = String(r.name || r.host).trim();
      if (seen.has(name)) continue; seen.add(name);
      out.push({
        name, host: r.host.trim(), httpPort: Number(r.httpPort) || 80, ftpPort: Number(r.ftpPort) || 21, ftpUser: String(r.ftpUser ?? ''),
        device: String(r.device || 'MD:'), useFtp: !!r.useFtp, pollIntervalMs: pollIntervalOf(r.pollIntervalMs),
        autoConnect: !!r.autoConnect, autoRefresh: !!r.autoRefresh,
      });
    }
    return out;
  }

  private loadProfiles() {
    const cellRoot = this.cellRootResolver?.();
    const profiles = RobotManager.readProfiles(cellRoot);
    const names = new Set(profiles.map(p => p.name));
    for (const [name, c] of this.connections) if (!names.has(name)) { this.stopAuto(c); this.connections.delete(name); }
    for (const p of profiles) {
      const existing = this.connections.get(p.name);
      if (existing) { existing.profile = p; this.armAuto(existing); }
      else this.connections.set(p.name, { profile: p, source: 'user', state: 'disconnected', busy: false, traffic: { requests: 0, bytes: 0 } });
    }
    this._onDidChange.fire(undefined);
  }

  async addProfile(p: RobotProfile, target?: vscode.ConfigurationTarget): Promise<void> {
    if (target === undefined) {
      const scope = vscode.workspace.getConfiguration('robotCode').get<string>('controllers.scope', 'workspace');
      const cellRoot = this.cellRootResolver?.();
      if (scope === 'workspace' && cellRoot) {
        // Write to cell.json — only connection details, not user preferences
        const spec: CellControllerSpec = { host: p.host };
        if (p.httpPort !== 80) spec.httpPort = p.httpPort;
        if (p.ftpPort !== 21) spec.ftpPort = p.ftpPort;
        if (p.ftpUser) spec.ftpUser = p.ftpUser;
        if (p.device !== 'MD:') spec.device = p.device;
        if (p.useFtp) spec.useFtp = p.useFtp;
        if (p.autoConnect) spec.autoConnect = p.autoConnect;
        if (p.autoRefresh) spec.autoRefresh = p.autoRefresh;
        if (p.pollIntervalMs !== 5000) spec.pollIntervalMs = p.pollIntervalMs;
        upsertCellController(cellRoot, p.name, spec);
        return;
      }
      target = vscode.ConfigurationTarget.Global;
    }
    const cfg = vscode.workspace.getConfiguration('robotCode');
    const cur = cfg.get<any[]>('robots', []).filter(x => x && x.name !== p.name);
    await cfg.update('robots', [...cur, p], target);
  }
  async removeProfile(name: string): Promise<void> {
    // Remove from cell.json if present
    const cellRoot = this.cellRootResolver?.();
    if (cellRoot) removeCellController(cellRoot, name);
    // Also remove from VS Code settings (workspace + global)
    const cfg = vscode.workspace.getConfiguration('robotCode');
    const insp = cfg.inspect<any[]>('robots');
    for (const [arr, target] of [[insp?.workspaceValue, vscode.ConfigurationTarget.Workspace], [insp?.globalValue, vscode.ConfigurationTarget.Global]] as const) {
      if (arr?.some(x => x?.name === name)) await cfg.update('robots', arr.filter(x => x?.name !== name), target);
    }
    await deleteBoundSecret(this.ctx.secrets, secretKey(name));
    await this.forgetIdentity(name);
  }

  /**
   * Merge cell.json controller definitions into the profile list.
   * Cell.json is the source of truth for controllers defined there: connection details
   * (host, ports, device, etc.) override settings. Profiles not in cell.json are untouched.
   * Passwords are never stored in cell.json — they stay in SecretStorage.
   *
   * When cell.json defines controllers, global-only profiles (from user settings) that
   * aren't in cell.json are pruned — only cell.json + workspace-scoped profiles survive.
   */
  mergeCellProfiles(defs: Record<string, CellControllerSpec>): void {
    // cell.json is part of the folder: an untrusted one does not get to pick controller hosts
    if (Object.keys(defs).length === 0 || !vscode.workspace.isTrusted) return;
    let changed = false;

    // Prune: remove connections that aren't in cell.json and aren't in workspace settings
    const insp = vscode.workspace.getConfiguration('robotCode').inspect<any[]>('robots');
    const workspaceNames = new Set((insp?.workspaceValue ?? []).filter(x => x?.name).map(x => x.name));
    for (const [name, c] of this.connections) {
      if (!defs[name] && !workspaceNames.has(name)) {
        this.stopAuto(c);
        this.connections.delete(name);
        changed = true;
      }
    }

    // Merge cell.json controllers (cell wins over settings)
    for (const [name, spec] of Object.entries(defs)) {
      const existing = this.connections.get(name);
      if (existing) {
        // Mark as workspace-sourced and update connection details (cell wins over settings)
        existing.source = 'workspace';
        const updated: RobotProfile = {
          ...existing.profile,
          host: spec.host,
          httpPort: spec.httpPort ?? existing.profile.httpPort,
          ftpPort: spec.ftpPort ?? existing.profile.ftpPort,
          ftpUser: spec.ftpUser ?? existing.profile.ftpUser,
          device: spec.device ?? existing.profile.device,
          useFtp: spec.useFtp ?? existing.profile.useFtp,
          autoConnect: spec.autoConnect ?? existing.profile.autoConnect,
          autoRefresh: spec.autoRefresh ?? existing.profile.autoRefresh,
          pollIntervalMs: pollIntervalOf(spec.pollIntervalMs ?? existing.profile.pollIntervalMs),
        };
        if (JSON.stringify(updated) !== JSON.stringify(existing.profile)) {
          existing.profile = updated;
          changed = true;
        }
      } else {
        // Create a new profile from cell.json definition
        const profile: RobotProfile = {
          name,
          host: spec.host,
          httpPort: spec.httpPort ?? 80,
          ftpPort: spec.ftpPort ?? 21,
          ftpUser: spec.ftpUser ?? '',
          device: spec.device ?? 'MD:',
          useFtp: spec.useFtp ?? false,
          autoConnect: spec.autoConnect ?? false,
          autoRefresh: spec.autoRefresh ?? false,
          pollIntervalMs: pollIntervalOf(spec.pollIntervalMs),
        };
        this.connections.set(name, { profile, source: 'workspace', state: 'disconnected', busy: false, traffic: { requests: 0, bytes: 0 } });
        changed = true;
      }
    }
    if (changed) this._onDidChange.fire(undefined);
  }

  get(name: string): RobotConnection | undefined { return this.connections.get(name); }
  list(): RobotConnection[] { return [...this.connections.values()].sort((a, b) => a.profile.name.localeCompare(b.profile.name)); }
  connected(): RobotConnection[] { return this.list().filter(c => c.state === 'connected' && c.snapshot); }

  // the password comes back only for the host it was saved for (boundSecrets.ts); another host gets none
  async setPassword(name: string, password: string, host = this.connections.get(name)?.profile.host): Promise<void> { await storeBoundSecret(this.ctx.secrets, secretKey(name), password, host); }
  async getPassword(name: string, host = this.connections.get(name)?.profile.host): Promise<string> {
    return this.heldPasswords.get(secretKey(name)) ?? (await getBoundSecret(this.ctx.secrets, secretKey(name), host)) ?? '';
  }
  /** run `fn` with `password` for `name` held in memory only (the form's Test); nothing is stored */
  withHeldPassword<T>(name: string, password: string, fn: () => Promise<T>): Promise<T> { return this.heldPasswords.hold(secretKey(name), password, fn); }
  private readonly heldPasswords = new HeldSecrets();

  //#endregion

  //#region Identity

  // ---- identity ----
  /**
   * The controller a profile is tied to, by F number (fanucIdentity.ts): remembered from the first
   * file header read, checked against every header read after and before every upload. Connect
   * itself reads no file, so the first check is the first Get (or the first upload).
   */
  expectedIdentity(name: string): ExpectedFanuc | undefined { return this.ctx.globalState.get<ExpectedFanuc>(identityKey(name)); }

  /** Forget the remembered controller, so the next read takes whichever one answers. */
  async forgetIdentity(name: string): Promise<void> {
    await this.ctx.globalState.update(identityKey(name), undefined);
    this.log(name, 'controller identity forgotten');
  }

  /**
   * Check a header against the profile's controller; remember it on first sight. A different
   * controller ends the session (state error, with the reason) and the reason is returned.
   */
  private async checkIdentity(c: RobotConnection, seen: ControllerInfo): Promise<string | undefined> {
    const name = c.profile.name;
    const expected = this.expectedIdentity(name);
    const mismatch = fanucIdentityMismatch(name, c.profile.host, expected, seen);
    if (mismatch) {
      this.stopAuto(c);
      c.state = 'error'; c.error = mismatch; c.snapshot = undefined; c.reachable = undefined;
      this.log(name, `wrong controller: ${mismatch}`);
      this._onDidChange.fire(name);
      return mismatch;
    }
    const first = expected ? undefined : fanucExpectationOf(seen);
    if (first) { await this.ctx.globalState.update(identityKey(name), first); this.log(name, `controller identity remembered: F number ${first.fNumber}`); }
    return undefined;
  }

  /**
   * Before a write: read the identity file and check it. Throws when the controller at the
   * address is not this profile's. A header without an F number passes (nothing to compare).
   */
  async verifyIdentity(name: string, session?: TransferSession): Promise<void> {
    const c = this.connections.get(name);
    if (!c) throw new Error(`Unknown robot ${name}`);
    const unit = FETCH_UNITS.info;
    let text: string;
    try { text = await this.readText(c.profile, unit.file, c.profile.device, session); }
    catch { text = await this.readText(c.profile, unit.fallback!, c.profile.device, session); }
    const seen = parseControllerInfo(text);
    const mismatch = await this.checkIdentity(c, seen);
    if (mismatch) throw new Error(mismatch);
    if (c.snapshot) Object.assign(c.snapshot.info, stripEmpty(seen));
  }

  //#endregion

  //#region Connection

  // ---- connection ----
  /**
   * Connect = prove the controller answers, and nothing else. The probe is a static
   * web-server page (or a bare FTP login), never a .DG file, so the robot is not asked
   * to generate anything. The snapshot starts empty; every panel waits for its Get.
   * Which controller answered is checked on the first file read (checkIdentity).
   */
  async connect(name: string): Promise<void> {
    const c = this.connections.get(name);
    if (!c) throw new Error(`Unknown robot ${name}`);
    if (c.state === 'connected' || c.state === 'connecting') return;
    c.state = 'connecting'; c.error = undefined; this._onDidChange.fire(name);
    this.log(name, `connecting to ${c.profile.host} (${c.profile.useFtp ? 'FTP' : 'HTTP'})`);
    try {
      await this.probe(c.profile);
    } catch (e: any) {
      throw await this.failConnect(c, e);
    }
    c.snapshot = emptySnapshot(name);
    c.state = 'connected';
    c.reachable = true; c.pingedAt = Date.now();
    // Start the next connection on the profile's protocol; a previous fallback may have been
    // for a server that has since recovered.
    this.protocolPref.delete(name.toLowerCase());
    this.log(name, 'connected');
    this._onDidChange.fire(name);
    this._onDidConnect.fire(name);
    this.armAuto(c);
  }

  /**
   * Record a failed connect. When an HTTP profile's web server is unreachable but FTP answers,
   * say so distinctly: the controller's HTTP server is wedged and the answer is to read over FTP.
   */
  private async failConnect(c: RobotConnection, e: any): Promise<Error> {
    const msg = e?.message ?? String(e);
    // a wrong Web port is said as it is: FTP answering would not make the web server the robot's
    if (!c.profile.useFtp && !(e instanceof WrongWebPortError)) {
      try {
        await this.probeFtp(c.profile);
        c.state = 'error'; c.error = 'web server not answering (FTP is)';
        this.log(c.profile.name, 'connect failed: HTTP web server wedged, FTP reachable');
        this._onDidChange.fire(c.profile.name);
        return new WebServerUnreachableError(c.profile.name, c.profile.host, msg);
      } catch { /* FTP is not reachable either: report the HTTP failure below */ }
    }
    c.state = 'error'; c.error = msg;
    this.log(c.profile.name, `connect failed: ${c.error}`);
    this._onDidChange.fire(c.profile.name);
    return e instanceof Error ? e : new Error(msg);
  }

  /** cheapest "is anybody there" check that does not make the controller generate a file */
  private async probe(p: RobotProfile): Promise<void> {
    this.gate();
    if (p.useFtp) { await this.probeFtp(p); return; }
    this.count(p.name, 'connect probe');
    // An HTTP answer proves a web server is up; a 404 for the home page says it is not the
    // robot's (the wrong Web port, RUKUS D-205). A server that accepts the TCP connection and
    // then never answers hits httpGet's absolute timeout, so a wedged server is a bounded failure.
    const r = await httpGet({ host: p.host, port: p.httpPort }, '/');
    const wrong = probeAnswer(r.status, p.host, p.httpPort);
    if (wrong) throw wrong;
  }

  private async probeFtp(p: RobotProfile): Promise<void> {
    this.count(p.name, 'connect probe');
    const c = new FtpClient({ host: p.host, port: p.ftpPort, user: p.ftpUser, password: await this.getPassword(p.name, p.host) });
    try { await c.connect(); } finally { await c.quit().catch(() => { /* already closing */ }); }
  }

  /**
   * A heartbeat only asks whether the port answers. Logging in every ten seconds is a
   * session the controller does not need (login is the expensive part), so FTP is checked
   * with a bare TCP connect.
   */
  private async probeCheap(p: RobotProfile): Promise<void> {
    this.gate();
    if (!p.useFtp) { await this.probe(p); return; }
    this.count(p.name, 'heartbeat');
    if (!await tcpOpen(p.host, p.ftpPort, 3000)) throw new Error(`${p.host}:${p.ftpPort} did not answer`);
  }

  /** Keep the option list a brand read for a connected robot on its snapshot, and tell the views. */
  setOptions(name: string, options: ControllerOptionEntry[], highlights: OptionHighlight[] = []): void {
    const c = this.connections.get(name); if (!c?.snapshot) return;
    c.snapshot.options = options; c.snapshot.optionHighlights = highlights; c.snapshot.optionsAt = Date.now();
    this._onDidChange.fire(name);
  }

  disconnect(name: string) {
    const c = this.connections.get(name); if (!c) return;
    this.stopAuto(c);
    c.state = 'disconnected'; c.error = undefined; c.snapshot = undefined;
    c.reachable = undefined; c.pingedAt = undefined; c.heartbeatPaused = undefined;
    this.protocolPref.delete(name.toLowerCase());
    this.log(name, 'disconnected');
    this._onDidChange.fire(name);
  }

  /**
   * One cheap reachability check for every connected robot. `connect` proves the controller
   * answered once; this keeps the claim true, so the status bar's "connected" means *answering
   * now* and not *was connected once*. The same probe as connecting (a static web page over
   * HTTP, or a bare FTP login) - it never asks the controller to generate a file. Skipped while
   * a robot is busy (its own request is a check in itself), and sequential, so it never opens
   * FTP sessions on top of one another.
   */
  async heartbeat(): Promise<void> {
    if (this.heartbeating) return;
    this.heartbeating = true;
    try {
      for (const c of this.connections.values()) if (c.state === 'connected') {
        if (c.busy || this.queue?.isBusy(c.profile.name)) {
          // A transfer owns the wire: do not open a second session, and do not turn the
          // connection red just because the beat is queued.
          c.heartbeatPaused = true;
          this._onDidChange.fire(c.profile.name);
          continue;
        }
        c.heartbeatPaused = false;
        await this.probeConnection(c);
      }
    } finally { this.heartbeating = false; }
  }

  /** Re-check one robot now (the status bar's click when it is not answering). */
  async ping(name: string): Promise<void> {
    const c = this.connections.get(name);
    if (!c || c.state !== 'connected') return;
    if (c.busy || this.queue?.isBusy(c.profile.name)) {
      c.heartbeatPaused = true;
      this._onDidChange.fire(c.profile.name);
      return;
    }
    c.heartbeatPaused = false;
    await this.probeConnection(c);
  }

  /** Does FTP answer for this robot right now? Used to offer an FTP fallback when HTTP is wedged. */
  async ftpReachable(name: string): Promise<boolean> {
    const c = this.connections.get(name);
    if (!c) return false;
    try { await this.probeFtp(c.profile); return true; } catch { return false; }
  }

  /**
   * Run a multi-request transfer as the robot's only in-flight work. A bulky read (Fetch All,
   * a folder fetch, a backup pull) walks many files; the heartbeat and auto-refresh already skip
   * a `busy` robot, so marking the transfer busy stops a probe from opening a second session
   * while the first is mid-flight - the overlap that can wedge a controller's single-session web
   * server. Overlapping transfers queue behind each other, one robot at a time.
   */
  async withTransfer<T>(
    name: string, meta: TransferMeta,
    fn: (signal: AbortSignal, item: TransferHandle) => PromiseLike<T> | T,
  ): Promise<T | undefined> {
    const c = this.connections.get(name);
    const run = async (signal: AbortSignal, item: TransferHandle): Promise<T> => {
      if (c) c.busy = true;
      try { return await fn(signal, item); }
      finally {
        if (c) {
          c.busy = false;
          c.heartbeatPaused = false;
          this._onDidChange.fire(name);
        }
      }
    };
    if (this.queue) {
      return this.queue.enqueue({ key: `robot:${name.toLowerCase()}`, robot: name, ...meta, run });
    }
    // No queue (a bare manager in a test): keep the old per-robot chain.
    const controller = new AbortController();
    const item: TransferHandle = {
      id: 0,
      get cancelled() { return controller.signal.aborted; },
      report: () => { /* no UI */ },
      technical: (line: string) => { this.output.appendLine(`[${name}] ${line}`); },
      waiting: () => { /* no UI */ },
      running: () => { /* no UI */ },
      fail: () => { /* no UI */ },
    };
    const prev = this.transferChains.get(name) ?? Promise.resolve();
    const chain = prev.then(() => run(controller.signal, item), () => run(controller.signal, item));
    this.transferChains.set(name, chain.then(() => undefined, () => undefined));
    return chain;
  }

  private async probeConnection(c: RobotConnection): Promise<void> {
    c.heartbeatPaused = false;
    try { await this.probeCheap(c.profile); c.reachable = true; c.error = undefined; }
    catch (e: any) { c.reachable = false; c.error = e?.message ?? String(e); }
    c.pingedAt = Date.now();
    this._onDidChange.fire(c.profile.name);
  }

  //#endregion

  //#region On-demand Fetching

  // ---- on-demand fetching ----
  /** has this piece ever been fetched for this robot? */
  has(name: string, kind: FetchKind): boolean {
    return !!this.connections.get(name)?.snapshot?.fetchedAt.has(kind);
  }

  /**
   * Fetch exactly the units asked for - one controller file each - and nothing else.
   * Returns the units that failed, so the caller can surface a single message.
   */
  async fetch(name: string, kinds: FetchKind[], session?: TransferSession): Promise<FetchKind[]> {
    // Inside a push the session is already open and the push owns the queue entry.
    if (session) return this.doFetch(name, kinds, session);
    const result = await this.withTransfer(name,
      { kind: 'get', label: `Get ${kinds.join(', ')} from ${name}`, visibility: 'quick' },
      () => this.doFetch(name, kinds));
    return result ?? [];
  }

  /**
   * One login for every kind asked for: without a session passed in, one is opened for the
   * whole Get (or auto-refresh tick) - it used to be one login per file. A login that fails
   * fails every kind, as each read would have.
   */
  private async doFetch(name: string, kinds: FetchKind[], session?: TransferSession): Promise<FetchKind[]> {
    const c = this.connections.get(name);
    if (!c || c.state !== 'connected' || !c.snapshot) return kinds;
    if (session) return this.fetchKinds(c, kinds, session);
    try { return await this.withSession(c.profile, c.profile.device, s => this.fetchKinds(c, kinds, s)); }
    catch (e) { return this.loginFailed(c, kinds, e); }
  }

  /** the session could not be opened: every kind failed with that reason */
  private loginFailed(c: RobotConnection, kinds: FetchKind[], e: unknown): FetchKind[] {
    const msg = errorDetail(e);
    if (isNoAnswer(e)) { c.reachable = false; c.error = msg; c.pingedAt = Date.now(); }
    for (const kind of kinds) c.snapshot?.errors.set(kind, msg);
    this.log(c.profile.name, `Get: ${msg}`);
    this._onDidChange.fire(c.profile.name);
    return kinds;
  }

  private async fetchKinds(c: RobotConnection, kinds: FetchKind[], session: TransferSession): Promise<FetchKind[]> {
    const name = c.profile.name;
    if (!c.snapshot) return kinds;
    const failed: FetchKind[] = [];
    for (const kind of kinds) {
      const unit = FETCH_UNITS[kind];
      try {
        let text: string;
        try { text = await this.readText(c.profile, unit.file, c.profile.device, session); }
        catch (e) { if (!unit.fallback) throw e; text = await this.readText(c.profile, unit.fallback, c.profile.device, session); }
        // Free: every controller file header carries F number / version / date - and so says
        // whether this is still the profile's controller. A different one ends the session.
        const seen = parseControllerInfo(text);
        if (await this.checkIdentity(c, seen)) { failed.push(...kinds.slice(kinds.indexOf(kind))); break; }
        unit.apply(c.snapshot!, text);
        Object.assign(c.snapshot!.info, stripEmpty(seen));
        c.snapshot.fetchedAt.set(kind, Date.now());
        if (kind !== 'info') c.snapshot.fetchedAt.set('info', Date.now());
        c.snapshot.errors.delete(kind);
        c.reachable = true;
      } catch (e: any) {
        failed.push(kind);
        // no answer at all (refused, timed out, unreachable): red now, not at the next heartbeat
        if (isNoAnswer(e)) { c.reachable = false; c.error = e?.message ?? String(e); c.pingedAt = Date.now(); }
        c.snapshot.errors.set(kind, e?.message ?? String(e));
        this.log(name, `${unit.label}: ${e?.message ?? e}`);
      }
    }
    this._onDidChange.fire(name);
    return failed;
  }

  /** re-fetch only what already has data; never pulls something nobody asked for */
  async refresh(name: string): Promise<FetchKind[]> {
    const c = this.connections.get(name);
    if (!c?.snapshot) return [];
    const loaded = FETCH_KINDS.filter(k => k !== 'info' && c.snapshot!.fetchedAt.has(k));
    if (!loaded.length) return [];
    return this.fetch(name, loaded);
  }

  /** turn the timer on/off for one robot and persist it on the profile */
  async setAutoRefresh(name: string, on: boolean): Promise<void> {
    const c = this.connections.get(name); if (!c) return;
    c.profile = { ...c.profile, autoRefresh: on };
    await this.addProfile(c.profile, profileTarget(name));
    this.armAuto(c);
    this.log(name, `auto-refresh ${on ? `on (every ${c.profile.pollIntervalMs} ms)` : 'off'}`);
    this._onDidChange.fire(name);
  }

  /** switch a robot between HTTP and FTP for every read/write, and persist it on the profile */
  async setUseFtp(name: string, on: boolean): Promise<void> {
    const c = this.connections.get(name); if (!c) return;
    c.profile = { ...c.profile, useFtp: on };
    this.protocolPref.delete(name.toLowerCase());
    await this.addProfile(c.profile, profileTarget(name));
    this.log(name, `read files over ${on ? 'FTP' : 'HTTP'}`);
    this._onDidChange.fire(name);
  }

  private armAuto(c: RobotConnection) {
    this.stopAuto(c);
    if (!c.profile.autoRefresh || c.state !== 'connected') return;
    // A refresh that throws must not end the loop: the page would keep showing the last values
    // as if they were current. Log it and arm the next tick all the same.
    const tick = async () => {
      if (c.state !== 'connected' || !c.profile.autoRefresh) return;
      const started = Date.now();
      try { await this.refresh(c.profile.name); }
      catch (e) { this.log(c.profile.name, `auto-refresh failed: ${errorDetail(e)}`); }
      finally {
        if (c.state === 'connected' && c.profile.autoRefresh) c.timer = setTimeout(() => void tick(), Math.max(500, pollIntervalOf(c.profile.pollIntervalMs) - (Date.now() - started)));
      }
    };
    c.timer = setTimeout(() => void tick(), pollIntervalOf(c.profile.pollIntervalMs));
  }
  private stopAuto(c: RobotConnection) { if (c.timer) { clearTimeout(c.timer); c.timer = undefined; } }

  //#endregion

  //#region File Access

  // ---- file access (used by Get, the fanuc:// file system and backup pull) ----
  //
  // EVERY read from a controller goes through these three and the connect probe, and each
  // one is counted. That is what makes the traffic meter and the "no background requests"
  // smoke check meaningful: a request that does not appear in the count is a request that
  // went around the transport.

  /**
   * Every request to a controller starts here - the probe, reads, listings and the one write.
   * With the experimental switch off nothing leaves the PC, whichever path asked.
   */
  private gate() {
    if (!robotConnectionsEnabled()) throw new Error('Robot connections are an experimental feature and are turned off (Settings > RUKUS Robotic Extensions > Experimental: Robot Connections).');
  }

  /** record one request against a robot, whether it succeeded or not */
  private count(name: string, what: string, bytes = 0) {
    const c = this.connections.get(name);
    if (!c) return;
    c.traffic.requests++;
    c.traffic.bytes += bytes;
    c.traffic.lastAt = Date.now();
    c.traffic.lastWhat = what;
  }

  /** what this extension has asked of a robot since VS Code started */
  traffic(name: string): RobotTraffic | undefined { return this.connections.get(name)?.traffic; }

  //#endregion

  //#region Transfers

  // ---- transfers: one session per logical operation ----

  private fallbackEnabled(): boolean {
    return vscode.workspace.getConfiguration('robotCode.live').get<string>('protocolFallback', 'auto') !== 'off';
  }

  private sample(robot: string, op: string, file: string | undefined, bytes: number, session: TransferSession, ms: number, loginMs?: number): void {
    this.samples.push({ at: Date.now(), robot, op, file, bytes, protocol: session.protocol, fallback: session.fallback, session: session.id, ms, loginMs });
    if (this.samples.length > 2000) this.samples.splice(0, this.samples.length - 2000);
  }

  /** recent measured transfers, oldest first (hidden `robotCode.live._transferStats`) */
  transferSamples(): TransferSample[] { return [...this.samples]; }

  /** one technical line for the status bar/QuickPick: the real verb, session and path */
  private noteFile(p: RobotProfile, session: TransferSession, verb: string, file: string, device: string, bytes?: number, ms?: number): void {
    const suffix = bytes !== undefined ? ` (${bytes} B${ms !== undefined ? `, ${ms} ms` : ''})` : '';
    const line = session.protocol === 'ftp'
      ? `ftp(s${session.id}): ${verb} ${device}${file}${suffix}`
      : `http(s${session.id}): GET ${deviceToPath(device)}${file}${suffix}`;
    this.queue?.note(p.name, line);
  }

  private async openFtpSession(p: RobotProfile, device: string, fallback: boolean): Promise<{ session: TransferSession; loginMs: number }> {
    checkRemoteName(device);
    // every name goes into a command line: one a controller cannot have is refused before it is sent
    const named = (f: string) => { checkRemoteName(device, f); return f; };
    const c = new FtpClient({ host: p.host, port: p.ftpPort, user: p.ftpUser, password: await this.getPassword(p.name, p.host) });
    const id = this.allocSessionId();
    const started = Date.now();
    try {
      await c.connect();
      await c.cwd(device);
    } catch (e) {
      this.releaseSession(id);
      throw e;
    }
    const loginMs = Date.now() - started;
    this.queue?.note(p.name, `ftp(s${id}): login ${p.host}:${p.ftpPort} (${loginMs} ms)`);
    const session: TransferSession = {
      protocol: 'ftp', fallback, device, id,
      readText: async f => (await c.retrieveSized(named(f))).toString('latin1'),
      readBinary: f => c.retrieveSized(named(f)),
      write: (f, d) => c.store(named(f), d),
      list: pattern => c.list(pattern),
      remove: f => c.delete(named(f)),
      readMany: (files, onFile, isCancelled, signal) => c.retrieveMany(files.map(refName), onFile, () => !!isCancelled?.() || !!signal?.aborted, refSizes(files)),
      close: async () => { try { await c.quit(); } finally { this.releaseSession(id); } },
    };
    return { session, loginMs };
  }

  private openHttpSession(p: RobotProfile, device: string, fallback: boolean): { session: TransferSession; loginMs: number } {
    checkRemoteName(device);
    const named = (f: string) => { checkRemoteName(device, f); return f; };
    const http = { host: p.host, port: p.httpPort };
    const id = this.allocSessionId();
    this.queue?.note(p.name, `http(s${id}): ${p.host}:${p.httpPort}`);
    const session: TransferSession = {
      protocol: 'http', fallback, device, id,
      readText: async f => httpGetText(http, device, named(f)),
      readBinary: async f => httpGetBinary(http, device, named(f)),
      write: async () => { throw new Error('The controller web server does not accept uploads; FTP is required.'); },
      list: async pattern => { const all = await httpList(http, device); return pattern ? all.filter(f => globToRegExp(pattern).test(f.name)) : all; },
      remove: async () => { throw new Error('The controller web server does not delete files; FTP is required.'); },
      readMany: async (refs, onFile, isCancelled, signal) => {
        const files = refs.map(refName);
        for (let i = 0; i < files.length; i++) {
          if (isCancelled?.() || signal?.aborted) return;
          try { onFile(files[i], { data: await httpGetBinary(http, device, named(files[i]), signal) }, i); }
          catch (e: any) { onFile(files[i], { error: e?.message ?? String(e) }, i); }
        }
      },
      close: async () => { this.releaseSession(id); },
    };
    return { session, loginMs: 0 };
  }

  /**
   * One transport for a logical operation.
   *
   * Bulk file work prefers FTP even when the profile uses HTTP for single reads
   * (`robotCode.transfers.preferFtp`). A read falls back to the other transport when
   * `robotCode.live.protocolFallback` is auto and the failure was a network one or an FTP login
   * refusal; writes are FTP only. Non-bulk reads keep the last transport that worked.
   */
  async openSession(p: RobotProfile, device = p.device, opts: { write?: boolean; bulk?: boolean } = {}): Promise<{ session: TransferSession; loginMs: number }> {
    this.gate();
    const key = p.name.toLowerCase();
    const order = protocolOrder({
      useFtp: p.useFtp,
      bulk: !!opts.bulk,
      write: !!opts.write,
      preferFtp: config<boolean>('transfers.preferFtp', true),
      sticky: opts.bulk ? undefined : this.protocolPref.get(key),
    });
    let last: unknown;
    for (let i = 0; i < order.length; i++) {
      const proto = order[i];
      try {
        const opened = proto === 'ftp'
          ? await this.openFtpSession(p, device, i > 0)
          : this.openHttpSession(p, device, i > 0);
        this.protocolPref.set(key, proto);
        return opened;
      } catch (e) {
        last = e;
        if (opts.write) throw e;
        if (i === order.length - 1) throw e;
        if (!this.fallbackEnabled()) throw e;
        if (!isNoAnswer(e) && !isFtpAuthFailure(e)) throw e;
        this.queue?.note(p.name, `${proto}: ${(e as Error)?.message ?? e} → ${order[i + 1]} fallback`);
      }
    }
    throw last;
  }

  /** Run `fn` on one open session; it is closed whatever happens. */
  async withSession<T>(p: RobotProfile, device: string, fn: (session: TransferSession) => Promise<T>, opts: { write?: boolean; bulk?: boolean } = {}): Promise<T> {
    const { session, loginMs } = await this.openSession(p, device, opts);
    this.sample(p.name, 'session', undefined, 0, session, loginMs, loginMs);
    try { return await fn(session); } finally { await session.close(); }
  }

  async readText(p: RobotProfile, file: string, device = p.device, session?: TransferSession): Promise<string> {
    this.gate();
    const started = Date.now();
    if (session) {
      this.noteFile(p, session, 'RETR', file, device);
      const text = await session.readText(file);
      this.count(p.name, `${device}${file}`, text.length);
      this.noteFile(p, session, 'RETR', file, device, text.length, Date.now() - started);
      this.sample(p.name, 'read', `${device}${file}`, text.length, session, Date.now() - started);
      return text;
    }
    const opened = await this.openSession(p, device);
    try {
      this.noteFile(p, opened.session, 'RETR', file, device);
      const text = await opened.session.readText(file);
      this.count(p.name, `${device}${file}`, text.length);
      this.noteFile(p, opened.session, 'RETR', file, device, text.length, Date.now() - started);
      this.sample(p.name, 'read', `${device}${file}`, text.length, opened.session, Date.now() - started, opened.loginMs);
      return text;
    } finally { await opened.session.close(); }
  }

  /**
   * The ONE write in this tier: a file onto the controller's device, over FTP (the
   * controller's web server takes no uploads). Only "Push to Robot" calls it,
   * after its own confirmation; the reply the controller gives when it refuses (program
   * selected, running, write-protected) comes back as the error.
   */
  async writeBinary(p: RobotProfile, file: string, data: Uint8Array, device = p.device, session?: TransferSession): Promise<void> {
    this.gate();
    const started = Date.now();
    if (session) {
      this.noteFile(p, session, 'STOR', file, device, data.length);
      await session.write(file, data);
      this.invalidateListing(p.name);
      this.count(p.name, `${device}${file} (upload)`, data.length);
      this.noteFile(p, session, 'STOR', file, device, data.length, Date.now() - started);
      this.sample(p.name, 'write', `${device}${file}`, data.length, session, Date.now() - started);
      return;
    }
    const opened = await this.openSession(p, device, { write: true });
    try {
      this.noteFile(p, opened.session, 'STOR', file, device, data.length);
      await opened.session.write(file, data);
      this.invalidateListing(p.name);
      this.count(p.name, `${device}${file} (upload)`, data.length);
      this.noteFile(p, opened.session, 'STOR', file, device, data.length, Date.now() - started);
      this.sample(p.name, 'write', `${device}${file}`, data.length, opened.session, Date.now() - started, opened.loginMs);
    } finally { await opened.session.close(); }
  }

  async readBinary(p: RobotProfile, file: string, device = p.device, session?: TransferSession): Promise<Uint8Array> {
    this.gate();
    const started = Date.now();
    if (session) {
      this.noteFile(p, session, 'RETR', file, device);
      const data = await session.readBinary(file);
      this.count(p.name, `${device}${file}`, data.length);
      this.noteFile(p, session, 'RETR', file, device, data.length, Date.now() - started);
      this.sample(p.name, 'read', `${device}${file}`, data.length, session, Date.now() - started);
      return data;
    }
    const opened = await this.openSession(p, device);
    try {
      this.noteFile(p, opened.session, 'RETR', file, device);
      const data = await opened.session.readBinary(file);
      this.count(p.name, `${device}${file}`, data.length);
      this.noteFile(p, opened.session, 'RETR', file, device, data.length, Date.now() - started);
      this.sample(p.name, 'read', `${device}${file}`, data.length, opened.session, Date.now() - started, opened.loginMs);
      return data;
    } finally { await opened.session.close(); }
  }

  /**
   * Many files, one session - the mget shape. The controller's cost is per login, not per
   * byte, so a backup is one session over FTP (or sequential GETs over HTTP).
   */
  async readBinaryMany(
    p: RobotProfile, files: readonly RemoteRef[], device: string,
    onFile: (name: string, result: { data: Uint8Array } | { error: string }, index: number) => void,
    opts: { isCancelled?: () => boolean; signal?: AbortSignal; session?: TransferSession } = {},
  ): Promise<TransferProtocol> {
    this.gate();
    const { isCancelled = () => false, signal } = opts;
    // a caller that already listed in a session reads in it too: one login for both
    const opened = opts.session ? { session: opts.session, loginMs: 0 } : await this.openSession(p, device, { bulk: true });
    const started = Date.now();
    const report: typeof onFile = (name, result, i) => {
      const bytes = 'data' in result ? result.data.length : 0;
      this.noteFile(p, opened.session, 'RETR', name, device, bytes);
      this.count(p.name, `${device}${name}`, bytes);
      this.sample(p.name, 'read', `${device}${name}`, bytes, opened.session, Date.now() - started, i === 0 ? opened.loginMs : undefined);
      onFile(name, result, i);
    };
    try { await opened.session.readMany(files, report, isCancelled, signal); }
    finally { if (!opts.session) await opened.session.close(); }
    return opened.session.protocol;
  }

  //#endregion

  //#region Device Listing

  // ---- the device listing, remembered ----
  //
  // Whoever lists a device (the Files panel, on Get) leaves the listing here, so a CALL in
  // a program opened off the robot can be resolved against it without another request.
  private readonly listings = new Map<string, RemoteFile[]>();
  /** a short-lived per-device listing, so a stat/directory open does not re-list the controller */
  private readonly listingCache = new Map<string, { at: number; files: RemoteFile[] }>();
  setFiles(name: string, files: RemoteFile[] | undefined) { if (files) this.listings.set(name.toLowerCase(), files); else this.listings.delete(name.toLowerCase()); }
  hasListing(name: string): boolean { return this.listings.has(name.toLowerCase()); }
  cachedFiles(name: string): RemoteFile[] | undefined { return this.listings.get(name.toLowerCase()); }
  private listingKey(name: string, device: string) { return `${name.toLowerCase()}|${device.toLowerCase()}`; }
  cachedListing(name: string, device: string, maxAgeMs = 10_000, pattern?: string): RemoteFile[] | undefined {
    const hit = this.listingCache.get(this.listingKey(name, device) + (pattern ? `|${pattern.toUpperCase()}` : ''));
    return hit && Date.now() - hit.at < maxAgeMs ? hit.files : undefined;
  }
  invalidateListing(name?: string) {
    if (!name) { this.listingCache.clear(); return; }
    const prefix = name.toLowerCase() + '|';
    for (const k of [...this.listingCache.keys()]) if (k.startsWith(prefix)) this.listingCache.delete(k);
  }

  /**
   * `NAME` → the file on the robot's device that is that program: the ASCII `.LS` first,
   * then the compiled `.TP`, then a KAREL `.PC`. Only from the remembered listing - never
   * a request. Robot names arrive lower-cased from a URI authority, so the match is loose.
   */
  resolveRemoteProgram(robot: string, name: string): { uri: vscode.Uri; kind: 'tp' | 'karel' | 'binary'; robot: string; device: string; file: string } | undefined {
    const c = this.connections.get(robot) ?? this.list().find(x => x.profile.name.toLowerCase() === robot.toLowerCase());
    const files = c && this.listings.get(c.profile.name.toLowerCase());
    if (!c || !files) return undefined;
    const upper = name.toUpperCase();
    for (const [ext, kind] of [['.LS', 'tp'], ['.TP', 'binary'], ['.PC', 'binary'], ['.KL', 'karel']] as const) {
      const f = files.find(x => !x.isDir && x.name.toUpperCase() === upper + ext);
      if (f) return { uri: robotUri(c.profile.name, c.profile.device, f.name), kind, robot: c.profile.name, device: c.profile.device, file: f.name };
    }
    return undefined;
  }

  /** The device's files; `opts.pattern` (`*.TP`) lists only those, with the sizes and dates a whole-folder FANUC listing leaves at 0. */
  async listFiles(p: RobotProfile, device = p.device, session?: TransferSession, opts: { bulk?: boolean; pattern?: string } = {}): Promise<RemoteFile[]> {
    this.gate();
    // Counted as one request even though httpList may read several index pages - the
    // interesting number is "how many times did we go and ask", and the bytes are exact.
    this.count(p.name, `list ${device}${opts.pattern ?? ''}`);
    const key = this.listingKey(p.name, device) + (opts.pattern ? `|${opts.pattern.toUpperCase()}` : '');
    const run = async (s: TransferSession) => {
      this.noteFile(p, s, 'LIST', opts.pattern ?? '', device);
      const files = await s.list(opts.pattern);
      this.listingCache.set(key, { at: Date.now(), files });
      return files;
    };
    if (session) return run(session);
    return this.withSession(p, device, run, { bulk: opts.bulk });
  }

  //#endregion

  //#region Lookups

  // ---- lookups used by hovers / decorations ----
  /**
   * Value of a register or I/O point from the first connected robot that has it.
   * Only ever reads the snapshot, so it costs the robot nothing - but the value is
   * as old as the last Get, which is why `age` is part of the result.
   */
  liveValue(kind: string, index: number): { robot: string; text: string; age: number } | undefined {
    for (const c of this.connected()) {
      const s = c.snapshot!;
      const age = (k: FetchKind) => { const t = s.fetchedAt.get(k); return t === undefined ? undefined : Date.now() - t; };
      if (kind === 'R') { const r = s.numregs.get(index); const a = age('numregs'); if (r && a !== undefined) return { robot: c.profile.name, text: String(r.value), age: a }; }
      else if (kind === 'SR') { const r = s.strregs.get(index); const a = age('strregs'); if (r && a !== undefined) return { robot: c.profile.name, text: `'${r.value}'`, age: a }; }
      else if (kind === 'UALM') { const r = s.ualarms.get(index); const a = age('ualarms'); if (r && a !== undefined) return { robot: c.profile.name, text: `'${r.message}'${r.severity ? ` (${r.severity})` : ''}`, age: a }; }
      else if (kind === 'PR') { const r = s.posregs.get(index); const a = age('posregs'); if (r && a !== undefined) return { robot: c.profile.name, text: r.kind === 'uninit' ? 'uninit' : r.summary, age: a }; }
      else { const p = s.io.get(`${kind}:${index}`); const a = age('io'); if (p && a !== undefined) return { robot: c.profile.name, text: `${p.value}${p.simulated ? ' (SIM)' : ''}`, age: a }; }
    }
    return undefined;
  }

  /** TP tasks that are running or paused, across connected robots that have fetched tasks */
  activeTpTasks(): Array<{ robot: string; task: LiveSnapshot['tasks'][number]; age: number }> {
    const out: Array<{ robot: string; task: LiveSnapshot['tasks'][number]; age: number }> = [];
    for (const c of this.connected()) {
      const at = c.snapshot!.fetchedAt.get('tasks');
      if (at === undefined) continue;
      for (const t of c.snapshot!.tasks) if ((t.status === 'RUNNING' || t.status === 'PAUSED' || t.status === 'PAUSING') && t.current) out.push({ robot: c.profile.name, task: t, age: Date.now() - at });
    }
    return out;
  }

  log(robot: string, msg: string) { this.output.appendLine(`[${new Date().toLocaleTimeString()}] [${robot}] ${msg}`); }
  /** bring the connection log to the front (an error's Open Output button) */
  showLog() { this.output.show(true); }

  //#endregion
}

function identityKey(name: string) { return `robotCode.live.identity.${name}`; }
function secretKey(name: string) { return `robotCode.ftpPassword.${name}`; }

/** write a profile back where it already lives, so a workspace profile stays in the workspace */
function profileTarget(name: string): vscode.ConfigurationTarget {
  const insp = vscode.workspace.getConfiguration('robotCode').inspect<any[]>('robots');
  return insp?.workspaceValue?.some(x => x?.name === name) ? vscode.ConfigurationTarget.Workspace : vscode.ConfigurationTarget.Global;
}

/** so a file without a Robot Name line does not blank out one we already have */
function stripEmpty<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Partial<T>;
}

export function emptySnapshot(robot: string): LiveSnapshot {
  return { robot, fetchedAt: new Map(), info: {}, numregs: new Map(), posregs: new Map(), strregs: new Map(), ualarms: new Map(), io: new Map(), tasks: [], errors: new Map() };
}
