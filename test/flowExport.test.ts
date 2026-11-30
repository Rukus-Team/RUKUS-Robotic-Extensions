/**
 * The flowchart as files to share (packages/fanuc/src/tp/flowExport.ts; Sam 2026-11-30: Mermaid lays the chart out its
 * own way, too small to read, and a PDF of that was worse): the web page is the editor's drawing without the editor,
 * the PDF cuts between rows of blocks at a readable size, the draw.io diagram has a box per block and an arrow per
 * edge. Wired in by test/run.ts: `run(check)`.
 */
import { inflateSync } from 'node:zlib';
import { parseTp } from '@fanuc/tp/parser';
import { buildFlow } from '@fanuc/tp/flow';
import { layout, railsOf, render, type Placed } from '@fanuc/tp/flowRender';
import { flowDrawio, flowPdf, flowWebPage, paging } from '@fanuc/tp/flowExport';

const PROG = [
  '/PROG  FLOWX', '/ATTR', '/MN',
  '   1:  LBL[1:TOP] ;',
  '   2:  IF (DI[1:part <ready>]=ON AND R[5:count]<10),JMP LBL[20] ;',
  '   3:J P[1] 100% FINE    ;',
  '   4:  CALL PLACE ;',
  '   5:  JMP LBL[1] ;',
  '   6:  LBL[20:DONE] ;',
  '   7:  R[5:count]=0 ;',
  '   8:  END ;',
  '/POS', '/END', '',
].join('\n');

export function run(check: (cond: unknown, msg: string) => void): void {
  const g = buildFlow(parseTp(PROG));
  check(g.nodes.length >= 3 && g.edges.some(e => e.back), `flow export: the test program has blocks and a loop (${g.nodes.length} blocks)`);

  // ---- the web page: the editor's drawing, standing alone ----
  const page = flowWebPage(g, 'FLOWX');
  const inEditor = render(g, 'FLOWX');
  check(page.startsWith('<!DOCTYPE html>') && page.includes('<svg id="view"'), 'flow web page: a whole page with the drawing');
  check(!page.includes('acquireVsCodeApi()') && !page.includes('id="mermaid"') && page.includes('id="print"'), 'flow web page: nothing that needs the editor; Fit and Print');
  check(page.includes('--vscode-editor-background: #ffffff'), 'flow web page: brings its own colours');
  check(inEditor.includes('acquireVsCodeApi()') && inEditor.includes('id="save-pdf"') && inEditor.includes('id="save-html"') && inEditor.includes('id="save-drawio"') && inEditor.includes('id="mermaid"'),
    'flow view: the editor page has the three Save buttons and Copy as Mermaid');
  const drawing = (html: string) => html.slice(html.indexOf('<g id="root">'), html.indexOf('</svg>'));
  check(drawing(page) === drawing(inEditor), 'flow web page: the drawing is the editor\'s, mark for mark');
  check(page.includes('part &lt;ready&gt;'), 'flow web page: text is escaped');

  // ---- loops: a lane each where they overlap, the label under the block the loop leaves (Sam 2026-11-30) ----
  check(page.includes('class="elabel-g back"') && !page.includes('rotate(90'), 'flow view: the label of a loop hangs under its block, not along the rail');
  const at = (y: number, h = 40) => ({ x: 0, y, w: 100, h } as Placed);
  const loopy = { nodes: [], unresolved: [], edges: [{ from: 3, to: 0, kind: 'jump', back: true }, { from: 2, to: 1, kind: 'jump', back: true }, { from: 5, to: 4, kind: 'jump', back: true }] } as unknown as Parameters<typeof railsOf>[0];
  const lanes = railsOf(loopy, [at(0), at(100), at(200), at(300), at(400), at(500)], 1000);
  check(lanes.lanes === 2 && lanes.rails.get(0) !== lanes.rails.get(1), `flow rails: a loop inside another runs in its own lane (${lanes.lanes} lanes)`);
  check(lanes.rails.get(2) === lanes.rails.get(0), 'flow rails: a loop below the others takes the first lane again');

  // ---- the PDF ----
  const pdf = Buffer.from(flowPdf(g, 'FLOWX'));
  const text = pdf.toString('latin1');
  check(text.startsWith('%PDF-1.4') && text.trimEnd().endsWith('%%EOF'), 'flow pdf: starts and ends as a PDF');
  const xrefAt = Number(/startxref\n(\d+)/.exec(text)?.[1]);
  check(text.slice(xrefAt, xrefAt + 4) === 'xref', 'flow pdf: startxref points at the cross-reference table');
  const offsets = [...text.slice(xrefAt).matchAll(/^(\d{10}) 00000 n /gm)].map(m => Number(m[1]));
  check(offsets.length > 6 && offsets.every((o, i) => text.slice(o, o + `${i + 1} 0 obj`.length) === `${i + 1} 0 obj`), 'flow pdf: every object is where the table says');
  const streams = [...text.matchAll(/\/Length (\d+) \/Filter \/FlateDecode >>\nstream\n/g)].map(m => inflateSync(pdf.subarray(m.index + m[0].length, m.index + m[0].length + Number(m[1]))).toString('latin1'));
  check(streams.length === 1, `flow pdf: a small chart is one page (${streams.length})`);
  check(streams[0].includes('(FLOWX) Tj') && streams[0].includes('CALL PLACE'), 'flow pdf: the name and the program\'s lines are on the page');
  check(streams[0].includes('part <ready>') && !/[^\x00-\xff]/.test(streams[0]), 'flow pdf: text as the standard fonts can write it');
  check(/ re W n\n[\d.]+ 0 0 -[\d.]+ /.test(streams[0]), 'flow pdf: the page clips to its part of the chart and turns y to run down');

  // a chart cut both ways leaves out the pages no block reaches
  const corner = buildFlow(parseTp(['/PROG  C', '/ATTR', '/MN', '   1:  SELECT R[1]=1,JMP LBL[1] ;', ...Array.from({ length: 11 }, (_, i) => `   ${i + 2}:         =${i + 2},JMP LBL[${i + 2}] ;`), ...Array.from({ length: 12 }, (_, i) => [`  ${20 + i * 2}:  LBL[${i + 1}] ;`, `  ${21 + i * 2}:  JMP LBL[99] ;`]).flat(), '  60:  LBL[99] ;', '  61:  R[1]=0 ;', '/POS', '/END', ''].join('\n')));
  const cornerPdf = Buffer.from(flowPdf(corner, 'C')).toString('latin1');
  const cornerPages = Number(/\/Type \/Pages \/Count (\d+)/.exec(cornerPdf)?.[1]);
  const cornerPlan = (() => { const l = layout(corner); return paging(l.width, l.height, [...new Set(l.placed.map(p => p.y))].sort((a, b) => a - b)); })();
  check(cornerPages >= 1 && cornerPages <= cornerPlan.pages.length, `flow pdf: no more pages than the plan, blank ones left out (${cornerPages} of ${cornerPlan.pages.length})`);

  // ---- how a big chart is cut into pages ----
  const one = paging(600, 500, [20, 200, 380]);
  check(one.pages.length === 1 && one.paperW === 612 && one.scale === 0.75, `paging: a small chart is one upright page at full size (${JSON.stringify(one.pages.length)})`);
  const tall = paging(600, 4000, Array.from({ length: 20 }, (_, i) => 20 + i * 200));
  check(tall.columns === 1 && tall.pages.length > 3, `paging: a tall chart runs over several pages (${tall.pages.length})`);
  const tops = new Set(Array.from({ length: 20 }, (_, i) => 20 + i * 200 - 8));
  check(tall.pages.slice(1).every(p => tops.has(p.y)), 'paging: every page break is just above a row of blocks');
  check(tall.pages.every(p => p.h <= (tall.paperH - 98) / tall.scale + 1), 'paging: no page holds more than fits');
  check(Math.abs(tall.pages.reduce((s, p) => s + p.h, 0) - 4000) < 1, 'paging: the pages cover the whole chart, once');
  const wide = paging(3000, 500, [20, 200]);
  check(wide.paperW === 1224 && wide.scale === 0.55 && wide.columns > 1, `paging: a very wide chart takes the widest paper and is cut into columns (${wide.columns})`);
  const side = paging(1100, 500, [20, 200]);
  check(side.paperW === 792 && side.columns === 1, 'paging: a chart a little too wide for upright paper turns it on its side');
  const big = paging(1557, 500, [20, 200]);
  check(big.paperW === 1224 && big.columns === 1 && big.scale > 0.7, 'paging: a wider one takes Tabloid and stays one column at a readable size');
  check(wide.pages[1].x < wide.pages[0].x + wide.pages[0].w, 'paging: neighbouring columns overlap');
  check(wide.pages[wide.pages.length - 1].x + wide.pages[0].w >= 3000, 'paging: the columns reach the chart\'s right edge');

  // ---- draw.io ----
  const xml = flowDrawio(g, 'FLOWX');
  const { placed } = layout(g);
  check(xml.startsWith('<?xml') && xml.includes('<mxfile') && xml.includes('<diagram name="FLOWX"'), 'flow draw.io: an mxfile with the program as its page');
  check((xml.match(/vertex="1"/g) ?? []).length === g.nodes.length, 'flow draw.io: a box per block');
  check((xml.match(/edge="1"/g) ?? []).length === g.edges.length, 'flow draw.io: an arrow per edge');
  check(g.edges.every((e, i) => xml.includes(`id="e${i}"`) && new RegExp(`id="e${i}"[^>]*source="n${e.from}" target="n${e.to}"`).test(xml)), 'flow draw.io: every arrow is joined to its two boxes');
  check(xml.includes(`<mxGeometry x="${Math.round(placed[0].x * 100) / 100}" y="${Math.round(placed[0].y * 100) / 100}"`), 'flow draw.io: the boxes are where the editor draws them');
  check(xml.includes('part &amp;lt;ready&amp;gt;') && !/value="[^"]*<[^"]*"/.test(xml.replace(/&lt;/g, '')), 'flow draw.io: labels are HTML escaped inside the attribute');
  check(xml.includes('<Array as="points">'), 'flow draw.io: the loop back goes round by the rail');
}
