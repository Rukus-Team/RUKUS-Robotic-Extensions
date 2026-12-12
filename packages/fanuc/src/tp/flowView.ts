/* flowView.ts - RUKUS Robotic Extensions
 * Program Flow webview.
 * Created 2026-10-04 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - the flowchart redraws once typing pauses (300 ms) (D18)
 *          2026-12-11 Samuel Martinez - only the page's own scripts carry the CSP nonce (D11)
 * Known issues: none
 */
/**
 * Program Flow webview: layered flowchart of one TP program with click-to-reveal,
 * pan/zoom and Mermaid export.
 *
 * Nothing in the drawing is truncated. A box is as wide as its longest line and an edge
 * label wraps onto as many lines as the condition needs, because the condition IS the
 * information: a flowchart that shows `IF (R[1]=1 AND DI[10]=ON AND R[2…` has told you
 * which branch exists and nothing about when it is taken.
 */
import * as vscode from 'vscode';
import { buildFlow, flowToMermaid, type FlowGraph } from './flow';
import { render } from './flowRender';
import { flowDrawio, flowPdf, flowWebPage } from './flowExport';
import type { FanucServices } from '../services';
import { buildKarelFlow, karelFlowScopes, scopeAt } from '../karel/flow';
import { withCsp } from '@core/webviewStyle';
import { debounce } from '@core/util';

const panels = new Map<string, vscode.WebviewPanel>();

export async function showProgramFlow(ctx: vscode.ExtensionContext, s: FanucServices, uri: vscode.Uri) {
  const doc = await vscode.workspace.openTextDocument(uri);
  const name = s.tp.get(doc).header.name ?? 'Program';
  openFlow(uri.toString(), name, doc, d => buildFlow(s.tp.get(d)));
}

/**
 * The flowchart of the KAREL routine the cursor is in (`line`), or of the main body; with
 * several to choose from and no line, the user picks. Same drawing and Mermaid export as TP.
 */
export async function showKarelFlow(ctx: vscode.ExtensionContext, s: FanucServices, uri: vscode.Uri, line?: number) {
  const doc = await vscode.workspace.openTextDocument(uri);
  const prog = s.karel.get(doc);
  const scopes = karelFlowScopes(prog);
  if (!scopes.length) { vscode.window.showInformationMessage('No routine or main body with BEGIN ... END in this file to draw.'); return; }
  let scope = line !== undefined ? scopeAt(scopes, line) : undefined;
  if (!scope) {
    scope = scopes.length === 1 ? scopes[0] : (await vscode.window.showQuickPick(scopes.map(x => ({ label: x.name, description: x.routine ? 'routine' : 'main program', x })), { title: 'Flowchart of which routine?' }))?.x;
    if (!scope) return;
  }
  const want = scope;
  const title = want.routine ? `${prog.name ?? 'KAREL'} › ${want.name}` : want.name;
  openFlow(`${uri.toString()}#${want.name.toUpperCase()}`, title, doc, d => {
    const p = s.karel.get(d);
    const now = karelFlowScopes(p).find(x => x.name.toUpperCase() === want.name.toUpperCase() && x.routine === want.routine);
    return now ? buildKarelFlow(p, now) : { nodes: [], edges: [], unresolved: [] };
  });
}

/** One flowchart panel per key, redrawn as its document changes; click reveals, Copy as Mermaid copies. */
function openFlow(key: string, name: string, doc: vscode.TextDocument, build: (d: vscode.TextDocument) => FlowGraph) {
  let panel = panels.get(key);
  if (!panel) {
    panel = vscode.window.createWebviewPanel('robotCode.flow', `Flow: ${name}`, vscode.ViewColumn.Beside, { enableScripts: true, localResourceRoots: [], retainContextWhenHidden: true });
    panels.set(key, panel);
    panel.onDidDispose(() => panels.delete(key));
    panel.webview.onDidReceiveMessage(async (m: { reveal?: number; mermaid?: boolean; save?: 'html' | 'pdf' | 'drawio' }) => {
      if (m.reveal !== undefined) {
        const ed = await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn.One, preserveFocus: false });
        const pos = new vscode.Position(m.reveal, 0);
        ed.selection = new vscode.Selection(pos, doc.lineAt(m.reveal).range.end);
        ed.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
      }
      if (m.mermaid) {
        await vscode.env.clipboard.writeText(flowToMermaid(build(doc), name));
        vscode.window.setStatusBarMessage('Mermaid flowchart copied to clipboard', 3000);
      }
      if (m.save) await saveFlow(m.save, build(doc), name, doc.uri);
    });
    // redraw once typing pauses (300 ms): a rebuild per keystroke re-lays out the whole chart
    const redraw = debounce(() => { if (panels.get(key) === panel) panel!.webview.html = withCsp(n => render(build(doc), name, false, n), panel!.webview.cspSource); }, 300);
    const sub = vscode.workspace.onDidChangeTextDocument(e => { if (e.document.uri.toString() === doc.uri.toString()) redraw(); });
    panel.onDidDispose(() => { sub.dispose(); redraw.cancel(); });
  }
  panel.webview.html = withCsp(n => render(build(doc), name, false, n), panel.webview.cspSource);
  panel.reveal(vscode.ViewColumn.Beside, true);
}

/** What each file to share is: its extension, the name in the save dialog, and how it is made. */
const SAVES = {
  html: { ext: 'html', label: 'Web page', make: (g: FlowGraph, name: string) => Buffer.from(flowWebPage(g, name), 'utf8') },
  pdf: { ext: 'pdf', label: 'PDF', make: (g: FlowGraph, name: string) => Buffer.from(flowPdf(g, name)) },
  drawio: { ext: 'drawio', label: 'draw.io diagram', make: (g: FlowGraph, name: string) => Buffer.from(flowDrawio(g, name), 'utf8') },
} as const;

/** Saves the flowchart as a file to hand to someone else; asks where, next to the program by default. */
async function saveFlow(kind: keyof typeof SAVES, g: FlowGraph, name: string, source: vscode.Uri): Promise<void> {
  const how = SAVES[kind];
  const safe = name.replace(/[^A-Za-z0-9_.-]+/g, '_');
  const suggested = source.scheme === 'file' ? vscode.Uri.joinPath(source, '..', `${safe}-flow.${how.ext}`) : undefined;
  const target = await vscode.window.showSaveDialog({ defaultUri: suggested, filters: { [how.label]: [how.ext] }, title: `Save the flowchart of ${name}` });
  if (!target) return;
  await vscode.workspace.fs.writeFile(target, how.make(g, name));
  const open = await vscode.window.showInformationMessage(`Flowchart of ${name} saved as ${target.fsPath}.`, 'Open', 'Show in Folder');
  if (open === 'Open') await vscode.env.openExternal(target);
  if (open === 'Show in Folder') await vscode.commands.executeCommand('revealFileInOS', target);
}
