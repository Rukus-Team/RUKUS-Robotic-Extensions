/**
 * mget / mput scripts for a plain FTP client (Sam, 2026-11-19: "highlight 12 programs, copy mput script, paste it in
 * the terminal and send it off"). Works on files in the workspace whether or not a robot is set up: the script is
 * text to paste into Windows' `ftp` (or any client that takes `lcd`, `binary`, `prompt`, `mget`, `mput`). A TP program
 * is always its readable .LS, never the compiled .TP (Sam, 2026-11-20): mget asks for PICK.LS, mput sends PICK.LS.
 *
 *   binary                      (TP, PC, VR ... are binary: ASCII mode would damage them)
 *   prompt                      (Windows ftp asks "mget X?" for every file until prompting is switched off)
 *   lcd "C:\robot\R1\programs"  (where the files are on this PC: mput reads them, mget writes them)
 *   mput MAIN.LS PICK.LS ...    (the names in alphabetical order, as the controller lists them)
 *
 * Pure, no vscode import, so the tests can use it.
 */

/** Which way the files go: from the robot (mget) or to it (mput). */
export type FtpDirection = 'mget' | 'mput';

/** One file picked in the Explorer: its folder on this PC and its name. */
export interface PickedFile { folder: string; name: string }

/** The script, its command lines (mget / mput), the last of them, the names in it, and the picked files left out (a .TP with no .LS beside it, for mput). */
export interface FtpScript { text: string; commands: number; lastCommand: string; files: number; leftOut: string[] }

/** A command line is kept under this: Windows' ftp cuts longer lines without a word. */
export const MOST_LINE = 180;

/** A TP program's readable name: PICK.TP and PICK.LS are PICK.LS; any other name (PICK.PC, NUMREG.VR) as it is. */
export function readable(name: string): string {
  const m = /^(.*)\.(tp|ls)$/i.exec(name);
  return m ? `${m[1]}.LS` : name;
}

/** A name as the ftp prompt takes it: in quotes when it has a space. */
export function ftpName(name: string): string {
  return /\s/.test(name) ? `"${name.replace(/"/g, '')}"` : name;
}

/** `command a b c`, split into lines of at most MOST_LINE characters (a single long name keeps its own line). */
export function commandLines(command: FtpDirection, names: readonly string[]): string[] {
  const lines: string[] = [];
  let line = command;
  for (const n of names.map(ftpName)) {
    if (line !== command && line.length + 1 + n.length > MOST_LINE) { lines.push(line); line = command; }
    line += ' ' + n;
  }
  if (line !== command) lines.push(line);
  return lines;
}

/**
 * The script for `files`: binary and prompt once, then for each folder (alphabetical) its lcd and its command lines, the
 * names readable (.LS for a TP program), alphabetical and each once. For mput a picked .TP becomes the .LS beside it
 * (`exists` says whether a file is there); without one it is left out and named.
 */
export function buildScript(direction: FtpDirection, files: readonly PickedFile[], exists: (folder: string, name: string) => boolean = () => true): FtpScript {
  const byFolder = new Map<string, Map<string, string>>();
  const leftOut: string[] = [];
  for (const f of files) {
    const name = readable(f.name);
    if (direction === 'mput' && name !== f.name && !exists(f.folder, name)) { leftOut.push(f.name); continue; }
    const names = byFolder.get(f.folder) ?? new Map<string, string>();
    if (!names.has(name.toUpperCase())) names.set(name.toUpperCase(), name);
    byFolder.set(f.folder, names);
  }
  const lines = ['binary', 'prompt'];
  const commands: string[] = [];
  let count = 0;
  for (const folder of [...byFolder.keys()].sort((a, b) => a.localeCompare(b))) {
    const names = [...byFolder.get(folder)!.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    count += names.length;
    lines.push(`lcd "${folder}"`);
    const own = commandLines(direction, names);
    commands.push(...own);
    lines.push(...own);
  }
  return { text: lines.join('\r\n') + '\r\n', commands: commands.length, lastCommand: commands[commands.length - 1] ?? '', files: count, leftOut };
}

/**
 * What to type to reach a robot by FTP from a terminal opened in its folder (Open In Terminal; Sam 2026-12-08, as
 * RUKUS D-208): `ftp host`, or for an FTP port of its own (a virtual robot) `ftp` then `open host port`, which is two
 * steps, so `typed` is undefined and only `said` tells it. Undefined without a host.
 */
export function ftpCommandFor(host: string | undefined, port?: number): { said: string; typed?: string } | undefined {
  const h = host?.trim();
  if (!h || /\s/.test(h)) return undefined;
  if (port && port !== 21) return { said: `ftp, then open ${h} ${port}` };
  return { said: `ftp ${h}`, typed: `ftp ${h}` };
}
