/**
 * Explorer > right-click > Copy mget Script / Copy mput Script (Sam, 2026-11-19): the files picked (or every file in
 * a picked folder, not its subfolders) as a script for a plain FTP client - binary, prompt, lcd, then mget or mput
 * with every name - copied to the clipboard. With one command line and a terminal open, that line is also typed into
 * the terminal, without Enter, so it is checked and sent by hand. A TP program is always its readable .LS, never the
 * compiled .TP (Sam, 2026-11-20). Nothing is sent to a robot here: the user runs the script.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { buildScript, type FtpDirection, type PickedFile } from './ftpScript';

export function registerFtpScripts(ctx: vscode.ExtensionContext): void {
  for (const direction of ['mget', 'mput'] as const) {
    ctx.subscriptions.push(vscode.commands.registerCommand(`robotCode.ftp.${direction}Script`,
      (clicked?: vscode.Uri, selected?: vscode.Uri[]) => copyScript(direction, clicked, selected)));
  }
}

/** The script for what was picked, to the clipboard (and its one command line typed into the terminal). */
async function copyScript(direction: FtpDirection, clicked?: vscode.Uri, selected?: vscode.Uri[]): Promise<void> {
  const uris = selected?.length ? selected : clicked ? [clicked] : vscode.window.activeTextEditor ? [vscode.window.activeTextEditor.document.uri] : [];
  const files = await pickedFiles(uris.filter(u => u.scheme === 'file'));
  if (files.length === 0) {
    void vscode.window.showWarningMessage(`No files to ${direction}: pick files or a folder that has files in the Explorer, then right-click > Copy ${direction} Script.`);
    return;
  }
  const script = buildScript(direction, files, (folder, name) => fs.existsSync(path.join(folder, name)));
  if (script.commands === 0) {
    void vscode.window.showWarningMessage(`Nothing to ${direction}: ${leftOutText(script.leftOut)}`);
    return;
  }
  await vscode.env.clipboard.writeText(script.text);
  const terminal = vscode.window.activeTerminal;
  const typed = terminal !== undefined && script.commands === 1;
  if (typed) {
    terminal.show(false);
    terminal.sendText(script.lastCommand, false);
  }
  const said = `${direction} script for ${script.files} file(s) copied (binary, prompt, lcd, ${direction}).`
    + (typed ? ` The ${direction} line is typed into the terminal: press Enter there once binary and prompt are set and you are in the right folder on the robot.` : ' Paste it at the ftp> prompt.');
  if (script.leftOut.length) void vscode.window.showWarningMessage(`${said} ${leftOutText(script.leftOut)}`);
  else void vscode.window.showInformationMessage(said);
}

/** The .TP files left out of an mput, in words. */
function leftOutText(leftOut: readonly string[]): string {
  return `Left out (a compiled .TP with no readable .LS beside it; save or get the .LS first): ${leftOut.join(', ')}.`;
}

/** The files of `uris`: a file as it is, a folder's own files (not its subfolders). */
async function pickedFiles(uris: readonly vscode.Uri[]): Promise<PickedFile[]> {
  const files: PickedFile[] = [];
  for (const uri of uris) {
    const stat = await vscode.workspace.fs.stat(uri);
    if (stat.type & vscode.FileType.Directory) {
      for (const [name, type] of await vscode.workspace.fs.readDirectory(uri))
        if (type & vscode.FileType.File) files.push({ folder: uri.fsPath, name });
    } else files.push({ folder: path.dirname(uri.fsPath), name: path.basename(uri.fsPath) });
  }
  return files;
}
