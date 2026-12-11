/* ktrans.ts - RUKUS Robotic Extensions
 * Runs ktrans on a KAREL source and shows its output as diagnostics.
 * Created 2026-10-04 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - ktrans only in a trusted folder, with a timeout and a Cancel that kills it (D13)
 * Known issues: none
 */
/**
 * Runs FANUC's ktrans.exe (from ROBOGUIDE / WinOLPC) on a KAREL source and
 * turns its output into VS Code diagnostics.
 */
import * as vscode from 'vscode';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { spawnSync } from 'node:child_process';
import { runProcess, type RunResult } from '@core/runProcess';
import { FanucServices } from '../services';
import { config } from '@core/util';
import { parseKtransIssues } from './ktransOutput';
export { parseKtransIssues } from './ktransOutput';

export const ktransDiagnostics = vscode.languages.createDiagnosticCollection('ktrans');

const DEFAULT_LOCATIONS = [
  'C:\\Program Files (x86)\\FANUC\\WinOLPC\\bin\\ktrans.exe',
  'C:\\Program Files\\FANUC\\WinOLPC\\bin\\ktrans.exe',
  'C:\\Program Files (x86)\\FANUC\\ROBOGUIDE\\WinOLPC\\bin\\ktrans.exe',
  'C:\\Program Files (x86)\\FANUC\\OLPC PRO\\bin\\ktrans.exe',
];

export function findKtrans(): string | undefined {
  const configured = config<string>('karel.ktransPath', '').trim();
  if (configured) return fs.existsSync(configured) ? configured : undefined;
  try {
    const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['ktrans'], { encoding: 'utf8', windowsHide: true, timeout: 3000 });
    const first = r.stdout?.split(/\r?\n/).find(l => l.trim());
    if (r.status === 0 && first && fs.existsSync(first.trim())) return first.trim();
  } catch { /* ignore */ }
  return DEFAULT_LOCATIONS.find(p => fs.existsSync(p));
}

/** ktrans on one file takes seconds; a hung one is stopped after this */
export const KTRANS_TIMEOUT_MS = 120_000;

export async function compileKarel(doc: vscode.TextDocument, s: FanucServices): Promise<void> {
  // ktrans is a program on this PC chosen by settings: an untrusted folder does not get to run it
  if (!vscode.workspace.isTrusted) {
    const pick = await vscode.window.showWarningMessage('ktrans runs only in a trusted folder. Trust this folder to compile KAREL here.', 'Manage Workspace Trust');
    if (pick) await vscode.commands.executeCommand('workbench.trust.manage');
    return;
  }
  const exe = findKtrans();
  if (!exe) {
    const pick = await vscode.window.showWarningMessage('ktrans.exe was not found. It ships with ROBOGUIDE / WinOLPC. Set robotCode.karel.ktransPath.', 'Open Settings', 'Browse…');
    if (pick === 'Open Settings') await vscode.commands.executeCommand('workbench.action.openSettings', 'robotCode.karel.ktransPath');
    if (pick === 'Browse…') {
      const f = await vscode.window.showOpenDialog({ canSelectMany: false, filters: { Executable: ['exe'] }, title: 'Locate ktrans.exe' });
      if (f?.[0]) { await vscode.workspace.getConfiguration('robotCode').update('karel.ktransPath', f[0].fsPath, vscode.ConfigurationTarget.Global); return compileKarel(doc, s); }
    }
    return;
  }
  // `/ver` is a QUERY, not a modifier: `ktrans /ver` prints the version banner and exits,
  // and `ktrans file.kl /ver V9.40` dies with "Too many arguments: V9.40". Passing it
  // alongside a file broke every compile for anyone who set karel.ktransVersion. The core
  // version actually comes from robot.ini, which is what /config selects — and without one
  // ktrans says "Unable to find 'robot.ini', using basic KAREL support files" and compiles
  // anyway, which is why this went unnoticed while the setting was empty.
  const args = [doc.uri.fsPath];
  const iniPath = config<string>('karel.ktransConfig', '').trim();
  if (iniPath) args.push('/config', iniPath);
  const cwd = path.dirname(doc.uri.fsPath);
  s.output.appendLine(`\n[ktrans] ${exe} ${args.map(a => (a.includes(' ') ? `"${a}"` : a)).join(' ')}`);

  const result = await runWithProgress(exe, args, cwd, path.basename(doc.uri.fsPath));
  if (result.stopped === 'cancelled' || result.stopped === 'timeout') {
    s.output.appendLine(result.stopped === 'cancelled' ? '[ktrans] cancelled' : `[ktrans] stopped after ${KTRANS_TIMEOUT_MS / 1000} s`);
    if (result.stopped === 'timeout') void vscode.window.showErrorMessage(`ktrans did not finish ${path.basename(doc.uri.fsPath)} within ${KTRANS_TIMEOUT_MS / 1000} s and was stopped. Run it once from a command prompt to see whether it waits for input.`);
    return;
  }
  s.output.append(result.out.endsWith('\n') ? result.out : result.out + '\n');
  const diags = parseKtransOutput(result.out, doc);
  const { success, summary } = parseKtransIssues(result.out);
  ktransDiagnostics.set(doc.uri, diags);
  const errors = diags.filter(d => d.severity === vscode.DiagnosticSeverity.Error).length;
  if (result.code === 0 && errors === 0 && success !== false) {
    const pc = path.join(cwd, path.basename(doc.uri.fsPath).replace(/\.kl$/i, '.pc'));
    vscode.window.setStatusBarMessage(`$(check) ktrans: ${summary ?? 'OK'}${fs.existsSync(pc) ? ` → ${path.basename(pc)}` : ''}`, 6000);
  } else {
    const first = diags[0];
    const pick = await vscode.window.showErrorMessage(`ktrans: ${errors} error${errors === 1 ? '' : 's'} in ${path.basename(doc.uri.fsPath)}${first ? ` — line ${first.range.start.line + 1}: ${first.message}` : ''}`, 'Go to first error', 'Show output');
    if (pick === 'Show output') s.output.show(true);
    if (pick === 'Go to first error' && first) {
      const ed = await vscode.window.showTextDocument(doc);
      ed.selection = new vscode.Selection(first.range.start, first.range.end);
      ed.revealRange(first.range, vscode.TextEditorRevealType.InCenter);
    }
  }
}

/** ktrans in the background with progress and Cancel; Cancel and the timeout kill the process */
function runWithProgress(exe: string, args: string[], cwd: string, file: string): Thenable<RunResult> {
  return vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `ktrans ${file}`, cancellable: true }, (_p, token): Promise<RunResult> => {
    const abort = new AbortController();
    const sub = token.onCancellationRequested(() => abort.abort());
    return runProcess(exe, args, { cwd, timeoutMs: KTRANS_TIMEOUT_MS, signal: abort.signal }).finally(() => { sub.dispose(); });
  });
}

export function parseKtransOutput(out: string, doc: vscode.TextDocument): vscode.Diagnostic[] {
  const { issues } = parseKtransIssues(out);
  return issues.map(x => {
    const ln = Math.max(0, Math.min(x.line, doc.lineCount - 1));
    const text = doc.lineAt(ln).text;
    const start = Math.min(x.col, Math.max(text.length - 1, 0));
    const wordEnd = /[A-Za-z0-9_$]+/.exec(text.slice(start))?.[0].length ?? 1;
    const range = new vscode.Range(ln, start, ln, Math.min(text.length, start + Math.max(wordEnd, 1)));
    const d = new vscode.Diagnostic(range, x.message, x.severity === 'warning' ? vscode.DiagnosticSeverity.Warning : vscode.DiagnosticSeverity.Error);
    d.source = 'ktrans';
    return d;
  });
}
