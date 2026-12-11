/* fs.ts - RUKUS Robotic Extensions
 * Read-only file system for fanuc://<robot>/<DEVICE>/<FILE>: controller files opened and diffed in the editor.
 * Created 2026-10-04 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - a link whose device or file is not a controller name (line break, slash, ..) is not found
 * Known issues: none
 */
/**
 * Read-only file system: fanuc://<robot>/<DEVICE>/<FILE>
 * Lets the editor open programs and dumps straight from the controller and diff them
 * against local copies. Writes are refused (that is the write tier, later).
 */
import * as vscode from 'vscode';
import type { RobotManager } from './robotManager';
import { splitRobotPath } from './remoteNames';

export const FANUC_SCHEME = 'fanuc';

export function robotUri(robot: string, device: string, file?: string): vscode.Uri {
  const dev = device.replace(/:$/, '').toUpperCase();
  return vscode.Uri.from({ scheme: FANUC_SCHEME, authority: encodeURIComponent(robot), path: `/${dev}${file ? '/' + file : ''}` });
}

/** when each robot file was last read from its controller, for the hover that says where it came from */
const readTimes = new Map<string, number>();
export function robotFileReadAt(uri: vscode.Uri): number | undefined { return readTimes.get(uri.toString()); }

function split(uri: vscode.Uri): { robot: string; device: string; file?: string } {
  const parsed = splitRobotPath(uri.authority, uri.path);
  if (!parsed) throw vscode.FileSystemError.FileNotFound(uri);
  return parsed;
}

export class RobotFileSystem implements vscode.FileSystemProvider {
  //#region Fields

  private readonly _onDidChangeFile = new vscode.EventEmitter<vscode.FileChangeEvent[]>();
  readonly onDidChangeFile = this._onDidChangeFile.event;
  private readonly cache = new Map<string, { at: number; data: Uint8Array }>();

  //#endregion

  //#region Constructor

  constructor(private robots: RobotManager) {}

  //#endregion

  //#region Methods

  watch(): vscode.Disposable { return new vscode.Disposable(() => {}); }

  async stat(uri: vscode.Uri): Promise<vscode.FileStat> {
    const { robot, device, file } = split(uri);
    if (!file) return { type: vscode.FileType.Directory, ctime: 0, mtime: 0, size: 0 };
    // A stat must not cost a download: the recent listing already knows the size.
    const c = this.conn(robot);
    const listed = c ? this.robots.cachedListing(c.profile.name, device)?.find(f => !f.isDir && f.name.toUpperCase() === file.toUpperCase()) : undefined;
    if (listed?.size !== undefined) return { type: vscode.FileType.File, ctime: 0, mtime: Date.now(), size: listed.size, permissions: vscode.FilePermission.Readonly };
    const data = await this.readFile(uri);
    return { type: vscode.FileType.File, ctime: 0, mtime: Date.now(), size: data.byteLength, permissions: vscode.FilePermission.Readonly };
  }

  /** URI authorities are lower-cased by VS Code, so match robot names case-insensitively */
  private conn(robot: string) { return this.robots.get(robot) ?? this.robots.list().find(c => c.profile.name.toLowerCase() === robot.toLowerCase()); }

  async readDirectory(uri: vscode.Uri): Promise<[string, vscode.FileType][]> {
    const { robot, device } = split(uri);
    const c = this.conn(robot);
    if (!c) throw vscode.FileSystemError.FileNotFound(uri);
    const files = await this.robots.listFiles(c.profile, device);
    return files.map(f => [f.name, f.isDir ? vscode.FileType.Directory : vscode.FileType.File]);
  }

  async readFile(uri: vscode.Uri): Promise<Uint8Array> {
    const { robot, device, file } = split(uri);
    if (!file) throw vscode.FileSystemError.FileIsADirectory(uri);
    const c = this.conn(robot);
    if (!c) throw vscode.FileSystemError.FileNotFound(uri);
    const key = uri.toString();
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < 1500) return hit.data;
    try {
      const data = await this.robots.readBinary(c.profile, file, device);
      this.cache.set(key, { at: Date.now(), data });
      readTimes.set(key, Date.now());
      return data;
    } catch (e: any) {
      throw vscode.FileSystemError.Unavailable(`${robot} ${device}${file}: ${e?.message ?? e}`);
    }
  }

  /** drop cached content so the next open re-reads from the controller */
  invalidate(uri?: vscode.Uri) { this.robots.invalidateListing(); if (uri) this.cache.delete(uri.toString()); else this.cache.clear(); }

  createDirectory(): void { throw vscode.FileSystemError.NoPermissions('Controller files are read-only in this version.'); }
  writeFile(): void { throw vscode.FileSystemError.NoPermissions('Writing to the controller is not enabled in this version (see ROADMAP.md, write tier).'); }
  delete(): void { throw vscode.FileSystemError.NoPermissions('Controller files are read-only in this version.'); }
  rename(): void { throw vscode.FileSystemError.NoPermissions('Controller files are read-only in this version.'); }

  //#endregion
}
