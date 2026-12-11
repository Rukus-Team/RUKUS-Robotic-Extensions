/* confirmWrite.ts - RUKUS Robotic Extensions
 * The confirmation before a write to a robot, with Cancel as the default (Enter or Escape changes nothing).
 * Created 2026-12-11 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - first version: a pick list whose first, selected entry is Cancel
 * Known issues: a pick list shows each line of the detail on its own row; very long sentences are cut at the window's width
 *
 * A VS Code modal (showWarningMessage with modal: true) always makes its first action button the
 * default, and moves a Cancel item to the cancel position whatever the order: Enter would send the
 * write. A pick list's first entry is the selected one, so Cancel goes first and Enter on it, or
 * Escape, or clicking away, changes nothing. The action entry names the outcome; the detail is
 * shown under "What it does", one sentence per row; picking one of those rows also cancels.
 */
import * as vscode from 'vscode';
import { detailRows } from './writeGate';

interface Choice extends vscode.QuickPickItem { readonly choice?: string }

/** true only when the user picked the action; Cancel is selected first. */
export async function confirmWrite(question: string, detail: string, action: string): Promise<boolean> {
  return (await chooseWrite(question, detail, action)) === action;
}

/**
 * As confirmWrite, with other ways out after the action ("Open Source Control"): the label
 * picked, or undefined for Cancel. None of the others writes anything.
 */
export async function chooseWrite(question: string, detail: string, action: string, others: readonly string[] = []): Promise<string | undefined> {
  const rows: Choice[] = detailRows(detail).map(label => ({ label: `$(info) ${label}` }));
  const items: Choice[] = [
    { label: 'Cancel', description: 'Change nothing' },
    { label: `$(warning) ${action}`, description: question, choice: action },
    ...others.map(o => ({ label: o, choice: o })),
    ...(rows.length ? [{ label: 'What it does', kind: vscode.QuickPickItemKind.Separator }, ...rows] : []),
  ];
  const pick = await vscode.window.showQuickPick(items, {
    title: question, ignoreFocusOut: true,
    placeHolder: `Cancel is selected: Enter or Escape changes nothing. Pick "${action}" to go ahead.`,
  });
  return pick?.choice;
}
