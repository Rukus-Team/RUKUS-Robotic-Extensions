/**
 * Explorer > right-click a robot's folder (or a file in it) > Open In Terminal With FTP (Sam, 2026-12-08: "a 'open in
 * terminal' button so the user can utilize ftp commands", as RUKUS D-208): a terminal named after the robot opens in
 * that folder, with the ftp command to reach the robot typed in and not sent (as Copy mget Script does), so it is
 * checked and sent by hand. Nothing is sent to a robot here; RUKUS never puts a password in the shell.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { ftpCommandFor } from './ftpScript';

/** The robot a folder belongs to: its name, and where to reach it when known. */
export interface FolderRobot { name: string; host?: string; ftpPort?: number }

export function registerOpenTerminal(ctx: vscode.ExtensionContext, robotOf: (fsPath: string) => FolderRobot | undefined): void {
  ctx.subscriptions.push(vscode.commands.registerCommand('robotCode.ftp.openTerminal', (clicked?: vscode.Uri) => openTerminal(robotOf, clicked)));
}

function openTerminal(robotOf: (fsPath: string) => FolderRobot | undefined, clicked?: vscode.Uri): void {
  const uri = clicked ?? vscode.window.activeTextEditor?.document.uri;
  if (uri?.scheme !== 'file') { void vscode.window.showInformationMessage('Right-click a folder in the Explorer > Open In Terminal With FTP.'); return; }
  const folder = isFolder(uri.fsPath) ? uri.fsPath : path.dirname(uri.fsPath);
  const robot = robotOf(folder);
  const ftp = ftpCommandFor(robot?.host, robot?.ftpPort);
  const terminal = vscode.window.createTerminal({ name: robot ? `${robot.name} (FTP)` : path.basename(folder), cwd: folder });
  terminal.show(false);
  if (ftp?.typed) terminal.sendText(ftp.typed, false);
  const where = robot ? `${robot.name}'s folder` : 'this folder';
  const said = !robot ? `Terminal opened in ${where}. It is no robot's folder, so no ftp command is typed.`
    : !ftp ? `Terminal opened in ${where}. ${robot.name} has no address set, so no ftp command is typed.`
    : ftp.typed ? `Terminal opened in ${where}, with "${ftp.typed}" typed: press Enter there to connect (binary, then mget / mput).`
    : `Terminal opened in ${where}. To reach ${robot.name}: ${ftp.said}.`;
  void vscode.window.showInformationMessage(said);
}

function isFolder(p: string): boolean {
  try { return fs.statSync(p).isDirectory(); } catch { return false; /* gone or unreadable: taken as a file, its folder opens */ }
}
