/* remoteNames.ts - RUKUS Robotic Extensions
 * What a controller device or file name may look like before it reaches an FTP/HTTP command or a local path.
 * Created 2026-12-11 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - first version: device and file name patterns, a path that stays under its folder
 * Known issues: none
 *
 * Names arrive from outside: a fanuc:// link (anyone can write one in a Markdown file), a webview
 * message, a push-backup.json in a cloned repository, a controller's own listing. A name with a
 * CR/LF would start a second FTP command; one with a slash or `..` would write outside the
 * folder it was meant for. So every name is checked against what a FANUC device and file name
 * can be, and anything else is refused. Pure: no vscode, no file access.
 */
import * as path from 'node:path';

/** a device: letters and digits and a colon (`MD:`, `FR:`, `UD1:`, `MC:`) */
const DEVICE = /^[A-Za-z0-9]{1,8}:$/;
/** a file: FANUC's characters (`MAIN.TP`, `-BCKEDT-.LS`, `$SYSVARS.SV`), not `.` or `..`, at most 64 */
const FILE = /^(?!\.{1,2}$)[A-Za-z0-9_$-][A-Za-z0-9_$.-]{0,63}$/;

export function isSafeDevice(device: string): boolean { return DEVICE.test(device); }

export function isSafeFileName(name: string): boolean { return FILE.test(name); }

/** Throws, naming the problem, when a device or file name is not one a controller can have. */
export function checkRemoteName(device: string, file?: string): void {
  if (!isSafeDevice(device)) throw new Error(`"${printable(device)}" is not a controller device name (like MD:); nothing was sent.`);
  if (file !== undefined && !isSafeFileName(file)) throw new Error(`"${printable(file)}" is not a controller file name; nothing was sent.`);
}

/**
 * A fanuc:// URI's robot, device and file. The device and file go into FTP commands and HTTP
 * paths, and a link can be written by anyone (a Markdown file, a webview), so a name a
 * controller cannot have - a line break, a slash, `..`, a third path part - is not found.
 */
export function splitRobotPath(authority: string, uriPath: string): { robot: string; device: string; file?: string } | undefined {
  const parts = uriPath.split('/').filter(Boolean);
  const device = (parts[0] ?? 'MD') + ':';
  const file = parts[1];
  if (parts.length > 2 || !isSafeDevice(device) || (file !== undefined && !isSafeFileName(file))) return undefined;
  let robot: string;
  try { robot = decodeURIComponent(authority); } catch { return undefined; }
  return { robot, device, file };
}

/**
 * `dir/name` when `name` is a safe file name and the result stays inside `dir`; undefined
 * otherwise (a listing that says `../x` or `C:\x` is not written anywhere).
 */
export function pathUnder(dir: string, name: string): string | undefined {
  if (!isSafeFileName(name)) return undefined;
  const root = path.resolve(dir);
  const full = path.resolve(root, name);
  return path.dirname(full) === root ? full : undefined;
}

/** a name as it can be shown in a message: control characters made visible, cut to 80 */
function printable(text: string): string {
  return JSON.stringify(text.slice(0, 80)).slice(1, -1);
}
