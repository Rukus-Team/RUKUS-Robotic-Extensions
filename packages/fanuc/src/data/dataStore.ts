/* dataStore.ts - RUKUS Robotic Extensions
 * Controller data from .va dumps, per robot folder.
 * Created 2026-10-04 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - a refresh re-parses only the .va files that changed, reading them async (D18)
 * Known issues: none
 */
/**
 * Controller data from .va dumps, scoped per robot folder.
 *
 * A "dataset" is a folder that contains at least one known .va file (numreg.va, posreg.va,
 * strreg.va, diocfgsv.va, sysmacro.va). A backup tree such as
 *   Backups/Latest/S002R01_(MD)_260912/  … five robots side by side, plus dated copies …
 * yields one dataset per robot folder, and a program is matched to the dataset whose folder
 * contains it. Data from a different robot is never used for a program.
 */
import * as vscode from 'vscode';
import { promises as fsp } from 'node:fs';
import * as path from 'node:path';
export { robotNameFromFolder } from './vaParser';
import { KNOWN_VA_FILES, robotNameFromFolder, type PosRegEntry, type MacroEntry } from './vaParser';
import { windowFolders, isHiddenBackup, onDidChangeBackupLists } from '@core/util';
import { classifyPath, markerOf, type RobotMarker } from '@core/robotContainers';
import { errorDetail } from '@core/errors';

export { Dataset, type DataSource } from './vaFiles';
import { Dataset, VaParseCache, addParsed, type DataSource } from './vaFiles';

function normFolder(p: string): string { return path.resolve(p).replace(/[\\/]+$/, '').toLowerCase(); }

export class DataStore implements vscode.Disposable {
  private readonly _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChange = this._onDidChange.event;
  readonly datasets: Dataset[] = [];
  private readonly disposables: vscode.Disposable[] = [];
  private timer: NodeJS.Timeout | undefined;
  private refreshing: Promise<void> | undefined;
  /** each .va parsed once until it changes */
  private readonly parsed = new VaParseCache();
  /**
   * Set by Services: the resolved .robocode-robot markers, if any. Under a marker the
   * snapshot is the robot's one dataset; .va files elsewhere under the robot folder
   * (dated backups, stray copies) are ignored. Empty = today's behavior.
   */
  markersProvider: () => readonly RobotMarker[] = () => [];
  /** Where a failed background refresh is written. Set by Services to the output channel. */
  log: (message: string) => void = () => {};

  constructor() {
    const watcher = vscode.workspace.createFileSystemWatcher('**/*.{va,VA}');
    this.disposables.push(watcher,
      watcher.onDidCreate(() => this.scheduleRefresh()),
      watcher.onDidChange(() => this.scheduleRefresh()),
      watcher.onDidDelete(() => this.scheduleRefresh()),
      vscode.workspace.onDidChangeWorkspaceFolders(() => this.scheduleRefresh()),
      onDidChangeBackupLists(() => this.scheduleRefresh()),
    );
  }

  dispose() { for (const d of this.disposables) d.dispose(); this._onDidChange.dispose(); }

  get hasData(): boolean { return this.datasets.some(d => d.size > 0); }
  /** all sources, for status/logging */
  get sources(): DataSource[] { return this.datasets.flatMap(d => d.sources); }

  /**
   * Dataset for a file: with .robocode markers, a file under a robot marker gets that
   * robot's snapshot dataset - or nothing, never another robot's and never the
   * single-dataset guess. Without markers: the deepest dataset folder that contains it;
   * when the file is not inside any dataset folder and exactly one dataset exists, that
   * one is used (single-robot workspace). Otherwise undefined — we never guess between robots.
   */
  dataset(uri?: vscode.Uri | string): Dataset | undefined {
    if (uri) {
      const p = normFolder(typeof uri === 'string' ? uri : uri.fsPath);
      const marker = markerOf(p, this.markersProvider());
      if (marker) {
        const snap = normFolder(marker.snapshotDir);
        return this.datasets.find(d => normFolder(d.folder) === snap);
      }
      let best: Dataset | undefined;
      for (const d of this.datasets) {
        const f = normFolder(d.folder);
        if (p === f || p.startsWith(f + path.sep)) { if (!best || f.length > normFolder(best.folder).length) best = d; }
      }
      if (best) return best;
    }
    return this.datasets.length === 1 ? this.datasets[0] : undefined;
  }
  /** the dataset folder a file belongs to (used to group programs of the same robot) */
  folderOf(uri: vscode.Uri | string): string | undefined { return this.dataset(uri)?.folder; }

  comment(kind: string, index: number, uri?: vscode.Uri | string): string | undefined { return this.dataset(uri)?.comment(kind, index); }
  posreg(index: number, group = 1, uri?: vscode.Uri | string): PosRegEntry | undefined { return this.dataset(uri)?.posreg(index, group); }
  macro(name: string, uri?: vscode.Uri | string): MacroEntry | undefined { return this.dataset(uri)?.macro(name); }

  private scheduleRefresh() {
    if (this.timer) clearTimeout(this.timer);
    // the watcher calls this; a rejected refresh would otherwise vanish without a trace
    this.timer = setTimeout(() => { this.refresh().catch(e => this.log(`[data] .va refresh failed: ${errorDetail(e)}`)); }, 500);
  }

  /** re-entrant: concurrent callers share the in-flight refresh instead of interleaving */
  async refresh(): Promise<void> {
    if (this.refreshing) return this.refreshing;
    this.refreshing = this.doRefresh().finally(() => { this.refreshing = undefined; });
    return this.refreshing;
  }

  private async doRefresh() {
    const files = await this.findDataFiles();
    // snapshot datasets are named from their robot marker, not their folder (which is
    // literally "snapshot" and would label every robot identically)
    const snapshotNames = new Map<string, string>();
    for (const m of this.markersProvider()) snapshotNames.set(normFolder(m.snapshotDir), m.name);

    const byFolder = new Map<string, Dataset>();
    const datasetFor = (folder: string) => {
      const key = normFolder(folder);
      let ds = byFolder.get(key);
      if (!ds) { ds = new Dataset(folder, snapshotNames.get(key) ?? robotNameFromFolder(folder)); byFolder.set(key, ds); }
      return ds;
    };
    for (const file of files) await this.addFile(datasetFor(path.dirname(file)), file, '.va');
    // where the signals are assigned: ioconfig.dg (any letter case) beside the .va files
    for (const d of byFolder.values()) {
      const name = (await fsp.readdir(d.folder).catch(() => [] as string[])).find(f => f.toLowerCase() === 'ioconfig.dg');
      if (name) await this.addFile(d, path.join(d.folder, name), 'ioconfig.dg');
    }
    this.parsed.keepOnly(new Set([...files, ...[...byFolder.values()].flatMap(d => d.sources.map(x => x.file))]));
    labelDuplicates(byFolder.values());
    this.datasets.length = 0;
    this.datasets.push(...[...byFolder.values()].sort((a, b) => a.label.localeCompare(b.label)));
    this._onDidChange.fire();
  }

  /** one file into its dataset: parsed only when it changed since the last refresh (VaParseCache) */
  private async addFile(ds: Dataset, file: string, what: string): Promise<void> {
    try {
      const parsed = await this.parsed.load(file);
      if (parsed) addParsed(ds, file, parsed);
    } catch (e) { this.log(`[data] ${what} not read: ${file}: ${errorDetail(e)}`); }
  }

  /** every .va file that makes a dataset: in the workspace (container rules apply) and in data.backupFolders */
  private async findDataFiles(): Promise<string[]> {
    const markers = this.markersProvider();
    const files: string[] = [];
    if (vscode.workspace.workspaceFolders?.length) {
      const pattern = `**/{${KNOWN_VA_FILES.join(',')},${KNOWN_VA_FILES.map(f => f.toUpperCase()).join(',')}}`;
      for (const u of await vscode.workspace.findFiles(pattern, '**/node_modules/**', 2000)) {
        // container partition: under a robot marker only the snapshot's .va files become
        // datasets - dated backups and stray working-dir .va files are ignored. Files not
        // under any marker keep today's behavior.
        const kind = classifyPath(u.fsPath, markers);
        if (kind === 'working' || kind === 'excluded') continue;
        files.push(u.fsPath);
      }
    }
    for (const folder of windowFolders('data.backupFolders')) await findVa(folder, files);
    // removed from the Backup panel
    return files.filter(f => !isHiddenBackup(path.dirname(f)));
  }
}

/** labels: robots that appear in several folders get the parent folder's name */
function labelDuplicates(datasets: Iterable<Dataset>): void {
  const byName = new Map<string, Dataset[]>();
  for (const d of datasets) { const arr = byName.get(d.name) ?? []; arr.push(d); byName.set(d.name, arr); }
  for (const arr of byName.values()) if (arr.length > 1) for (const d of arr) d.label = `${d.name} · ${path.basename(path.dirname(d.folder))}`;
}

async function findVa(dir: string, out: string[], depth = 0): Promise<void> {
  if (depth > 6) return;
  let entries: import('node:fs').Dirent[];
  try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; /* a folder that is gone or unreadable has no data */ }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await findVa(p, out, depth + 1);
    else if ((KNOWN_VA_FILES as readonly string[]).includes(e.name.toLowerCase())) out.push(p);
  }
}
