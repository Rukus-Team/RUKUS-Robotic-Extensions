/* studio.ts - RUKUS Robotic Extensions
 * Reads RUKUS (Studio) workspaces: robots, clusters, addresses and which folders are backups.
 * Created 2026-11-07 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - addresses read like RUKUS's RobotAddress: ;ftp= is the FTP port, ;rws2 / ;rws1 the ABB protocol; filtered, archive and 3d-values are no backups (D-227 / D-230)
 * Known issues: none
 */
/**
 * RUKUS's data on disk, read by the extension. RUKUS (in this code "Studio", its working name
 * until 2026-11) is the successor of the older desktop app, RUKUS Classic; the extension reads
 * both, and RUKUS wins when both are on the PC. No vscode import - test/sideBar.test.ts runs
 * this against a folder shaped like the real thing.
 *
 * Where RUKUS keeps things (rukus-studio: Rukus.Core/RukusPaths.cs, ShellSettings.cs,
 * Workspace.cs), and where it kept them under its working name (still read: a PC that was
 * not updated yet, a workspace left in the old folder):
 *
 *     %LOCALAPPDATA%\Programs\RUKUS\Rukus.exe (+ Rukus-Run.exe)   the installed app
 *         was  Programs\RUKUS Studio\Rukus.Studio.exe
 *     %LOCALAPPDATA%\RUKUS\shell.json                             "workspace": the folder open last
 *         was  %LOCALAPPDATA%\RUKUS Studio\shell.json
 *     Documents\RUKUS\Workspace\                                  the default workspace folder
 *         was  Documents\RUKUS Studio\Workspace\
 *         rukus-workspace.json                                    clusters ("containers") and robots
 *         <cluster path>\<robot name>\<dated backup>\             a robot's folder and its backups
 *
 * RUKUS Classic installs to the same Programs\RUKUS as RUKUS.exe, so the program file alone
 * does not tell the two apart: Rukus-Run.exe beside it does (Classic has RUKUS.Scheduler.exe).
 *
 * A workspace's clusters nest ("Plant A/Line 2/Cell 1"); a robot sits in exactly one, or at the
 * top level ("" container). Passwords are never in the file (RUKUS keeps them in the OS store).
 */
import * as path from 'node:path';
import { realFs, deviceOf, type FsLike, type RukusCluster, type RukusRobot } from './store';

export const STUDIO_WORKSPACE_FILE = 'rukus-workspace.json';
export const STUDIO_PRODUCT_FOLDER = 'RUKUS';
export const STUDIO_EXE = 'Rukus.exe';
/** beside the exe in every RUKUS package; RUKUS Classic, in a folder of the same name, has none */
export const STUDIO_RUNNER = 'Rukus-Run.exe';
/** the folder and program names RUKUS had under its working name (before 2026-11-18) */
export const STUDIO_OLD_PRODUCT_FOLDER = 'RUKUS Studio';
export const STUDIO_OLD_EXE = 'Rukus.Studio.exe';
/** RUKUS's default workspace folder name under Documents\RUKUS */
export const STUDIO_DEFAULT_WORKSPACE = 'Workspace';

export interface StudioEnv {
  /** %LOCALAPPDATA% (undefined off Windows) */
  localAppData?: string;
  /** the user's Documents folder */
  documents: string;
  /** RUKUS_HOME (RUKUS_STUDIO_HOME before 2026-11-18): RUKUS's data folder when set (its own override) */
  studioHome?: string;
}

export interface StudioLocation {
  /** RUKUS's program file was found (Rukus.exe with its runner, or the older Rukus.Studio.exe) */
  installed: boolean;
  exe?: string;
  /** the workspace folder (holding rukus-workspace.json), when one was found */
  workspace?: string;
}

/**
 * Where RUKUS is: the exe in its per-user install folder, and the workspace it had open last
 * (shell.json), else the default Documents\RUKUS\Workspace when that holds a workspace file.
 * Today's names first, then the ones it had under its working name.
 */
export function locateStudio(env: StudioEnv, f: FsLike = realFs): StudioLocation {
  const exe = installedExe(env, f);
  const installed = !!exe;
  const dataRoots = env.studioHome ? [env.studioHome]
    : env.localAppData ? [STUDIO_PRODUCT_FOLDER, STUDIO_OLD_PRODUCT_FOLDER].map(n => pathsFor(env.localAppData!).join(env.localAppData!, n)) : [];
  const candidates: string[] = [];
  for (const dataRoot of dataRoots) {
    const shell = f.readText(pathsFor(dataRoot).join(dataRoot, 'shell.json'));
    if (!shell) continue;
    try {
      const ws = JSON.parse(shell)?.workspace;
      if (typeof ws === 'string' && ws.trim()) candidates.push(ws.trim());
    } catch { /* a half-written shell.json: the default below */ }
  }
  for (const n of [STUDIO_PRODUCT_FOLDER, STUDIO_OLD_PRODUCT_FOLDER]) candidates.push(pathsFor(env.documents).join(env.documents, n, STUDIO_DEFAULT_WORKSPACE));
  const workspace = candidates.find(c => isStudioWorkspace(c, f));
  return { installed, ...(exe ? { exe } : {}), ...(workspace ? { workspace } : {}) };
}

/** RUKUS's program file in its per-user install folder: Rukus.exe with its runner beside it, else the older Rukus.Studio.exe */
function installedExe(env: StudioEnv, f: FsLike): string | undefined {
  if (!env.localAppData) return undefined;
  const P = pathsFor(env.localAppData);
  const now = P.join(env.localAppData, 'Programs', STUDIO_PRODUCT_FOLDER);
  // RUKUS Classic is Programs\RUKUS\RUKUS.exe, the same path on Windows: the runner tells them apart
  if (f.exists(P.join(now, STUDIO_EXE)) && f.exists(P.join(now, STUDIO_RUNNER))) return P.join(now, STUDIO_EXE);
  const old = P.join(env.localAppData, 'Programs', STUDIO_OLD_PRODUCT_FOLDER, STUDIO_OLD_EXE);
  return f.exists(old) ? old : undefined;
}

/** a folder holding Studio's workspace file */
export function isStudioWorkspace(folder: string, f: FsLike = realFs): boolean {
  return f.exists(pathsFor(folder).join(folder, STUDIO_WORKSPACE_FILE));
}

export interface StudioRobot {
  id: string;
  name: string;
  /** "fanuc", "abb", ... lower-case */
  brand: string;
  /** host or host:port; undefined for a backup-only robot */
  address?: string;
  /** the cluster path, "" = top level */
  container: string;
  model?: string;
  notes?: string;
  software?: string;
  writeLocked: boolean;
}

export interface StudioWorkspace {
  root: string;
  /** every cluster path, as the file lists them */
  containers: string[];
  robots: StudioRobot[];
}

const normContainer = (c: unknown): string =>
  typeof c === 'string' ? c.split(/[\\/]/).map(s => s.trim()).filter(Boolean).join('/') : '';

/** rukus-workspace.json; undefined when the text is not one (or a newer version than 1) */
export function parseStudioWorkspace(text: string, root: string): StudioWorkspace | undefined {
  let raw: any;
  try { raw = JSON.parse(text); } catch { return undefined; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  if (typeof raw.version === 'number' && raw.version > 1) return undefined;
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const containers = (Array.isArray(raw.containers) ? raw.containers : []).map(normContainer).filter(Boolean);
  const robots: StudioRobot[] = [];
  const seen = new Set<string>();
  for (const r of Array.isArray(raw.robots) ? raw.robots : []) {
    if (!r || typeof r !== 'object') continue;
    const id = str(r.id), name = str(r.name);
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    const container = normContainer(r.container);
    if (container && !containers.some((c: string) => c.toLowerCase() === container.toLowerCase())) containers.push(container);
    robots.push({
      id, name, brand: (str(r.brandTag) ?? 'fanuc').toLowerCase(), address: str(r.address), container,
      model: str(r.model), notes: str(r.notes), software: str(r.software) ?? str(r.controller?.software), writeLocked: r.writeLocked === true,
    });
  }
  return { root, containers, robots };
}

/** A RUKUS address taken apart: the web port follows the host, the FTP port is the `;ftp=` option, `;rws2` / `;rws1` say the ABB protocol. */
export interface StudioAddress { host: string; port?: number; ftpPort?: number; rws?: 1 | 2 }

/**
 * "127.0.0.9:3080" -> host + port; "[::1]:80" too; a bare host has no port. The options after
 * ';' are read as RUKUS's RobotAddress reads them (D-128): `10.0.0.5:8080;ftp=2121` has web port
 * 8080 and FTP port 2121, `127.0.0.1:5466;rws2` is an RWS 2.0 (OmniCore) controller. A port that
 * is not 1-65535 is no port.
 */
export function splitAddress(address: string | undefined): StudioAddress {
  const text = (address ?? '').trim();
  if (!text || text.startsWith(';')) return { host: '' };
  const [rawHead, ...options] = text.split(';').map(p => p.trim()).filter(Boolean);
  const head = rawHead.replace(/^[a-z]+:\/\//i, '').replace(/\/+$/, '');
  const out: StudioAddress = hostAndPort(head);
  const ftp = options.map(o => /^ftp\s*=\s*(\d{1,5})$/i.exec(o)).find(m => m)?.[1];
  const ftpPort = portOf(ftp);
  if (ftpPort) out.ftpPort = ftpPort;
  if (options.some(o => /^(rws2|rws2\.0|omnicore)$/i.test(o))) out.rws = 2;
  else if (options.some(o => /^(rws1|rws1\.0|irc5)$/i.test(o))) out.rws = 1;
  return out;
}

function hostAndPort(head: string): StudioAddress {
  const v6 = /^\[([^\]]+)\](?::(\d+))?$/.exec(head);
  if (v6) return withPort(v6[1], v6[2]);
  const m = /^([^:]+):(\d+)$/.exec(head);
  return m ? withPort(m[1], m[2]) : { host: head };
}

function withPort(host: string, port: string | undefined): StudioAddress {
  const p = portOf(port);
  return p ? { host, port: p } : { host };
}

function portOf(text: string | undefined): number | undefined {
  const n = Number(text);
  return text && Number.isInteger(n) && n >= 1 && n <= 65535 ? n : undefined;
}

/** path functions for a workspace root: Windows ones for a Windows path (a drive letter or backslashes), so
 * the result is the same on a Linux build machine as on the Windows PC the path came from */
function pathsFor(root: string): typeof path.win32 { return /^[A-Za-z]:|\\/.test(root) ? path.win32 : path; }

/** the top-level robots' pseudo-cluster: named after the workspace folder */
export function topLevelName(ws: StudioWorkspace): string {
  return pathsFor(ws.root).basename(ws.root.replace(/[\\/]+$/, '')) || 'Workspace';
}

/**
 * Studio's clusters as the extension's cluster records, so the RUKUS Clusters view, Open Cluster
 * and the ABB pick-up read them like RUKUS's: one per cluster path that has robots (or is a leaf),
 * plus one named after the workspace folder for robots at the top level. `file` is the workspace
 * file; `folder` (on the returned map) is where the cluster's robot folders are.
 */
export function studioClusters(ws: StudioWorkspace): { clusters: RukusCluster[]; folders: Map<string, string> } {
  const folders = new Map<string, string>();
  const p = pathsFor(ws.root);
  const file = p.join(ws.root, STUDIO_WORKSPACE_FILE);
  const byContainer = new Map<string, StudioRobot[]>();
  for (const r of ws.robots) byContainer.set(r.container, [...(byContainer.get(r.container) ?? []), r]);
  const out: RukusCluster[] = [];
  const add = (name: string, container: string, robots: StudioRobot[]) => {
    out.push({ name, file, robots: robots.map(toRukusRobot), raw: { studio: true, container } });
    folders.set(name.toLowerCase(), container ? p.join(ws.root, ...container.split('/')) : ws.root);
  };
  // a cluster with robots, or a leaf (an empty cell is still a cell); a parent with only sub-clusters is not listed
  for (const c of ws.containers) {
    const robots = byContainer.get(c) ?? [];
    const leaf = !ws.containers.some(o => o.toLowerCase().startsWith(c.toLowerCase() + '/'));
    if (robots.length || leaf) add(c, c, robots);
  }
  const top = byContainer.get('') ?? [];
  if (top.length) {
    let name = topLevelName(ws);
    if (out.some(c => c.name.toLowerCase() === name.toLowerCase())) name = `${name} (top level)`;
    add(name, '', top);
  }
  return { clusters: out.sort((a, b) => a.name.localeCompare(b.name)), folders };
}

function toRukusRobot(r: StudioRobot): RukusRobot {
  const { host, port, ftpPort, rws } = splitAddress(r.address);
  const abb = r.brand === 'abb';
  // OmniCore runs RobotWare 7 and later; an unknown version is read as IRC5 (RWS 1.0), the
  // same default RUKUS cluster files have
  const rw = /RobotWare\s+(\d+)/i.exec(r.software ?? '');
  return {
    name: r.name, host, ftpUser: '', ftpDirectory: 'MD:/', device: deviceOf('MD:/'),
    isVirtual: /^(127\.|localhost$)/i.test(host) || /virtual/i.test(r.notes ?? ''),
    isWriteLocked: r.writeLocked, notes: r.notes, softwareVersion: r.software, make: r.brand,
    ...(!abb && port ? { httpPort: port } : {}),
    ...(!abb && ftpPort ? { ftpPort } : {}),
    ...(abb ? {
      abb: {
        // ;rws2 / ;rws1 in the address says it outright; else the RobotWare version decides
        family: rws === 2 || (rws === undefined && rw && Number(rw[1]) >= 7) ? 'omnicore' as const : 'irc5' as const,
        // RUKUS's own check: ;rws2 (or port 443) is HTTPS
        ...(port ? { port } : {}), https: rws === 2 || port === 443, user: 'Default User', mechUnit: 'ROB_1',
        robotWareName: r.software?.replace(/^RobotWare\s+/i, ''), robotType: r.model,
      },
    } : {}),
  };
}

// ---------------------------------------------------------------------------------------
// Which of the two the extension reads
// ---------------------------------------------------------------------------------------

export type RukusSource = 'studio' | 'rukus' | 'none';

export interface RukusDetection {
  /** where the clusters come from */
  source: RukusSource;
  /** RUKUS or RUKUS Classic is on this PC (the "not found" text goes) */
  found: boolean;
  /** what the side bar calls it: RUKUS, or RUKUS Classic for the older program */
  label: 'RUKUS' | 'RUKUS Classic';
  /** the Studio workspace folder read, when source is studio */
  studioWorkspace?: string;
}

/**
 * RUKUS succeeds RUKUS Classic, so its workspace wins when both are here ("studio" is RUKUS,
 * "rukus" is Classic: the names this code had before RUKUS took its name back).
 * robotCode.rukus.dataFolder (`override`) is the user's word: a folder holding
 * rukus-workspace.json is read as a RUKUS workspace, any other folder as Classic's data root.
 * RUKUS installed with no workspace yet still counts as found (its view says to open one).
 */
export function detectRukus(o: { override?: string; overrideIsStudio?: boolean; studio: StudioLocation; rukusRootExists: boolean }): RukusDetection {
  const studioThere = o.studio.installed || !!o.studio.workspace;
  if (o.override) {
    if (o.overrideIsStudio) return { source: 'studio', found: true, label: 'RUKUS', studioWorkspace: o.override };
    if (o.rukusRootExists) return { source: 'rukus', found: true, label: 'RUKUS Classic' };
    return { source: 'none', found: o.studio.installed, label: 'RUKUS' };
  }
  if (o.studio.workspace) return { source: 'studio', found: true, label: 'RUKUS', studioWorkspace: o.studio.workspace };
  if (o.rukusRootExists) return { source: 'rukus', found: true, label: 'RUKUS Classic' };
  return { source: 'none', found: studioThere, label: 'RUKUS' };
}

// ---------------------------------------------------------------------------------------
// Folders that are no backups
// ---------------------------------------------------------------------------------------

/**
 * Folders Studio writes inside a robot's folder that are no backups (LastDone.NotBackups, the
 * list Studio's Kit and FanucCore use too): `replaced\<time>` holds the copies a send or a
 * snapshot restore replaced, `filtered` and `archive` hold filtered and archived backups (RUKUS D-227 / D-230),
 * the others are logs and reports. Same list as RUKUS's BackupSources.NotBackups. Only inside a Studio workspace:
 * a user's own folder called "reports" elsewhere is left alone.
 */
export const STUDIO_NOT_BACKUPS = new Set(['3d-values', 'alarms', 'archive', 'checks', 'dcs-out', 'filtered', 'reports', 'replaced', 'snapshots', 'watch']);

/**
 * Never a backup, anywhere: a download in progress (RUKUS's `.incoming`, Studio's
 * `.incoming-<name>`) and Studio's edit-on-robot working copies.
 */
export function isNeverBackupName(name: string): boolean {
  return /^\.incoming/i.test(name) || /^edit-on-robot$/i.test(name);
}

/**
 * Is `dir` (a folder holding program or data files) inside one of the folders above? The
 * Studio-only names count when an ancestor ABOVE that folder holds rukus-workspace.json.
 * `cache` remembers which folders are workspace roots, so a 2000-file scan asks the disk once
 * per folder.
 */
export function isNonBackupFolder(dir: string, f: FsLike = realFs, cache: Map<string, boolean> = new Map()): boolean {
  const P = pathsFor(dir);
  const parts = P.resolve(dir).split(/[\\/]+/).filter(Boolean);
  const isRoot = (i: number) => {
    // the folder made of parts[0..i]
    const p = parts.slice(0, i + 1).join(P.sep);
    const folder = /^[A-Za-z]:$/.test(parts[0]) ? p : P.sep + p;
    const key = folder.toLowerCase();
    let hit = cache.get(key);
    if (hit === undefined) { hit = isStudioWorkspace(folder.length === 2 ? folder + P.sep : folder, f); cache.set(key, hit); }
    return hit;
  };
  for (let i = 0; i < parts.length; i++) {
    const name = parts[i];
    if (isNeverBackupName(name)) return true;
    if (STUDIO_NOT_BACKUPS.has(name.toLowerCase())) {
      for (let j = i - 1; j >= 0; j--) if (isRoot(j)) return true;
    }
  }
  return false;
}
