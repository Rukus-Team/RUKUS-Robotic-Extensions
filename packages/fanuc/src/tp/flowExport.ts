/**
 * A flowchart as a file to hand to someone who does not have the editor: a web page (the drawing itself, with pan,
 * zoom and Print), a PDF (the same drawing at a size that can be read, split over as many pages as it needs, never
 * through the middle of a block), and a draw.io diagram (real boxes and arrows that can be moved and edited at
 * diagrams.net). All three come from the layout the editor's own view uses (flowRender.ts), so they look like it.
 * Free of the editor: plain strings and bytes.
 */
import { deflateSync } from 'node:zlib';
import { edgeCaption, type FlowEdge, type FlowGraph } from './flow';
import { CH, HEAD_H, LABEL_WRAP, LINE_H, MAX_LINES, PAD, escapeHtml, fits, labelBox, layout, render, shownLines, wrap, type Placed } from './flowRender';

// ---- the drawing as plain geometry ---------------------------------------------------------------------

/** A block's text as it is drawn: its title, the lines shown (cut to the box) and the "more lines" note. */
interface BoxText { title: string; rows: string[]; more?: string; merges: number }

/** One arrow: where it runs and what it says. */
interface Route {
  e: FlowEdge; text: string;
  /** a loop back: out of the source's right side, up the rail, into the target's right side */
  back?: { x1: number; y1: number; x2: number; y2: number; rail: number };
  /** a forward arrow: from the source's foot to the target's head */
  down?: { x1: number; y1: number; x2: number; y2: number; midY: number; straight: boolean };
  /** the label's box and lines */
  label?: { lines: string[]; x: number; top: number; w: number; h: number };
}

function boxText(g: FlowGraph, p: Placed): BoxText {
  const shown = shownLines(p.n);
  const max = fits(p.w);
  const rows = shown.slice(0, MAX_LINES).map(l => {
    const text = `${l.num}: ${l.text.replace(/\s+/g, ' ').trim()}`;
    return text.length > max ? text.slice(0, max - 1) + '…' : text;
  });
  const extra = shown.length - MAX_LINES;
  const merges = g.edges.filter(e => e.to === p.n.id).length;
  const titleMax = Math.floor((p.w - 24 - (merges > 1 ? 40 : 0)) / (CH * 1.1));
  const title = p.n.title.length > titleMax ? p.n.title.slice(0, titleMax - 1) + '…' : p.n.title;
  return { title, rows, more: extra > 0 ? `… ${extra} more line${extra === 1 ? '' : 's'}` : undefined, merges };
}

/** Every arrow's path and label, placed as the editor's view places them. */
function routes(g: FlowGraph, placed: Placed[], width: number, rails: Map<number, number>): Route[] {
  const stackY = new Map<number, number>();
  const out: Route[] = [];
  g.edges.forEach((e, i) => {
    const a = placed[e.from], b = placed[e.to];
    if (!a || !b) return;
    const text = edgeCaption(g, e);
    if (e.back) {
      const route: Route = { e, text, back: { x1: a.x + a.w, y1: a.y + a.h - 14, x2: b.x + b.w, y2: b.y + 14, rail: rails.get(i) ?? width - 60 } };
      if (text) {
        // under the block it leaves, with that block's other labels (as the view draws it)
        const { lines, w, h } = labelBox(text);
        const top = stackY.get(e.from) ?? a.y + a.h + 8;
        stackY.set(e.from, top + h + 6);
        route.label = { lines, x: a.x + a.w / 2, top, w, h };
      }
      out.push(route);
      return;
    }
    const x1 = a.x + a.w / 2, y1 = a.y + a.h, x2 = b.x + b.w / 2, y2 = b.y;
    const route: Route = { e, text, down: { x1, y1, x2, y2, midY: y1 + (y2 - y1) / 2, straight: Math.abs(x1 - x2) < 2 } };
    if (text) {
      const { lines, w, h } = labelBox(text);
      const top = stackY.get(e.from) ?? y1 + 8;
      stackY.set(e.from, top + h + 6);
      const f = Math.min(0.95, Math.max(0.02, (top + h / 2 - y1) / Math.max(1, y2 - y1)));
      route.label = { lines, x: x1 + (x2 - x1) * (3 * f * f - 2 * f * f * f), top, w, h };
    }
    out.push(route);
  });
  return out;
}

/** the colours of a page that prints well: the same as the standalone web page's */
const INK = {
  text: '#1f2328', muted: '#59636e', box: '#f6f8fa', line: '#c5ccd3', arrow: '#6e7781',
  yellow: '#b58407', red: '#cf222e', purple: '#8250df', blue: '#0969da', green: '#1a7f37', orange: '#bc4c00',
};

function stripeOf(kind: string): string {
  switch (kind) {
    case 'entry': return INK.yellow;
    case 'end': return INK.red;
    case 'branch': return INK.purple;
    case 'loop': return INK.blue;
    case 'label': return INK.green;
    default: return INK.muted;
  }
}

function arrowOf(e: FlowEdge): { colour: string; dash?: [number, number] } {
  if (e.back) return { colour: INK.blue, dash: [6, 4] };
  if (e.kind === 'true' || e.kind === 'case') return { colour: INK.purple };
  if (e.kind === 'false') return { colour: INK.orange, dash: [4, 3] };
  return { colour: INK.arrow };
}

// ---- web page ------------------------------------------------------------------------------------------

/** The flowchart as one self-contained web page: the editor's drawing, readable in any browser. */
export function flowWebPage(g: FlowGraph, name: string): string {
  return render(g, name, true);
}

// ---- PDF -----------------------------------------------------------------------------------------------

/** One page of the PDF: the part of the drawing it shows. */
export interface FlowPage { x: number; y: number; w: number; h: number; row: number; column: number }

/** How the drawing is cut into pages. */
export interface FlowPaging { paperW: number; paperH: number; scale: number; pages: FlowPage[]; rows: number; columns: number }

const POINT = { margin: 36, header: 26 };
/** the papers tried in turn, in points: Letter upright, Letter on its side, Tabloid on its side */
const PAPERS: [number, number][] = [[612, 792], [792, 612], [1224, 792]];
/** a paper is wide enough when the drawing fits across it at this scale or larger */
const WIDE_ENOUGH = 0.6;
/** a drawing pixel is this many points at most (11 px text prints at 8.25 pt) and at least */
const FULL = 0.75, LEAST = 0.55;
/** how far two columns of pages overlap, in drawing pixels */
const OVERLAP = 40;

/**
 * The pages of a drawing `width` by `height` pixels whose rows of blocks start at `rowTops` (ascending). The paper is
 * the first the drawing fits across at a readable size (Letter upright, Letter on its side, Tabloid on its side); a
 * drawing wider than all of them is shrunk a little, then cut into columns that overlap. Down the page it is cut
 * only between rows of blocks, never through one.
 */
export function paging(width: number, height: number, rowTops: number[]): FlowPaging {
  const [paperW, paperH] = PAPERS.find(([w]) => (w - 2 * POINT.margin) / width >= WIDE_ENOUGH) ?? PAPERS[PAPERS.length - 1];
  const roomW = paperW - 2 * POINT.margin, roomH = paperH - 2 * POINT.margin - POINT.header;
  const scale = Math.max(LEAST, Math.min(FULL, roomW / width));
  const pageW = roomW / scale, pageH = roomH / scale;
  const columns = width <= pageW + 0.5 ? 1 : Math.ceil((width - OVERLAP) / (pageW - OVERLAP));
  // down: a new page starts just above a row of blocks (its arrows' labels hang under the row before, and stay with it)
  const cuts = [0];
  const breaks = rowTops.map(t => t - 8).filter(t => t > 0);
  breaks.forEach((at, i) => {
    const next = i + 1 < breaks.length ? breaks[i + 1] : height;
    // the row that starts here would run past the page's foot: it starts the next page
    if (next - cuts[cuts.length - 1] > pageH && at > cuts[cuts.length - 1]) cuts.push(at);
  });
  const pages: FlowPage[] = [];
  cuts.forEach((y, row) => {
    const bottom = row + 1 < cuts.length ? cuts[row + 1] : height;
    for (let column = 0; column < columns; column++) {
      pages.push({ x: columns === 1 ? Math.min(0, (width - pageW) / 2) : column * (pageW - OVERLAP), y, w: pageW, h: bottom - y, row, column });
    }
  });
  return { paperW, paperH, scale, pages, rows: cuts.length, columns };
}

/** text for the PDF's standard fonts (WinAnsi): what they do not have is written another way */
function winAnsi(s: string): string {
  let out = '';
  for (const ch of s.replace(/→/g, '->').replace(/⤵/g, '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'")) {
    const code = ch === '…' ? 0x85 : ch === '›' ? 0x9b : ch === '–' ? 0x96 : ch === '—' ? 0x97 : ch.charCodeAt(0);
    if (code === 0x28 || code === 0x29 || code === 0x5c) out += '\\' + ch;
    else if (code >= 0x20 && code < 0x7f) out += ch;
    else if (code >= 0x80 && code <= 0xff) out += '\\' + code.toString(8).padStart(3, '0');
    else out += '?';
  }
  return out;
}

const n2 = (v: number) => (Math.round(v * 100) / 100).toString();
function rgb(hex: string): string {
  const v = parseInt(hex.slice(1), 16);
  return `${n2(((v >> 16) & 255) / 255)} ${n2(((v >> 8) & 255) / 255)} ${n2((v & 255) / 255)}`;
}

/** the drawing commands of the whole chart, in the chart's own pixels with y down (each page transforms and clips them) */
function chartOps(g: FlowGraph, placed: Placed[], width: number, rails: Map<number, number>): string {
  const ops: string[] = [];
  // text in a space whose y runs down: its own matrix turns the letters the right way up
  const text = (font: string, size: number, x: number, y: number, s: string, colour: string) =>
    ops.push(`BT /${font} ${size} Tf ${rgb(colour)} rg 1 0 0 -1 ${n2(x)} ${n2(y)} Tm (${winAnsi(s)}) Tj ET`);
  const head = (x: number, y: number, dx: number, dy: number, colour: string) => {
    // a small filled triangle whose tip is at (x, y), pointing along (dx, dy)
    const bx = x - dx * 8, by = y - dy * 8, px = -dy * 3.5, py = dx * 3.5;
    ops.push(`${rgb(colour)} rg ${n2(x)} ${n2(y)} m ${n2(bx + px)} ${n2(by + py)} l ${n2(bx - px)} ${n2(by - py)} l f`);
  };
  const all = routes(g, placed, width, rails);
  // the arrows first, then every label over them: an arrow never runs through another arrow's words
  for (const r of all) {
    const { colour, dash } = arrowOf(r.e);
    ops.push(`${rgb(colour)} RG 1.5 w ${dash ? `[${dash[0]} ${dash[1]}] 0 d` : '[] 0 d'}`);
    if (r.back) {
      const b = r.back;
      ops.push(`${n2(b.x1)} ${n2(b.y1)} m ${n2(b.rail)} ${n2(b.y1)} l ${n2(b.rail)} ${n2(b.y2)} l ${n2(b.x2 + 8)} ${n2(b.y2)} l S`);
      head(b.x2, b.y2, -1, 0, colour);
    } else if (r.down) {
      const d = r.down;
      ops.push(d.straight
        ? `${n2(d.x1)} ${n2(d.y1)} m ${n2(d.x2)} ${n2(d.y2 - 8)} l S`
        : `${n2(d.x1)} ${n2(d.y1)} m ${n2(d.x1)} ${n2(d.midY)} ${n2(d.x2)} ${n2(d.midY)} ${n2(d.x2)} ${n2(d.y2 - 8)} c S`);
      head(d.x2, d.y2, 0, 1, colour);
    }
  }
  for (const r of all) {
    const { colour } = arrowOf(r.e);
    if (r.label) {
      const l = r.label;
      ops.push(`[] 0 d 1 1 1 rg ${rgb(colour === INK.arrow ? INK.line : colour)} RG 0.8 w ${n2(l.x - l.w / 2)} ${n2(l.top)} ${n2(l.w)} ${n2(l.h)} re B`);
      // Courier is 0.6 of its size wide: at 10 a line is as wide as the box was measured for
      l.lines.forEach((line, k) => text('F1', 10, l.x - line.length * 6 / 2, l.top + 10 + k * 13, line, colour === INK.arrow ? INK.text : colour));
    }
  }
  ops.push('[] 0 d');
  for (const p of placed) {
    if (!p) continue;
    const t = boxText(g, p);
    const stripe = stripeOf(p.n.kind);
    const edge = p.n.kind === 'entry' ? INK.yellow : t.merges > 1 ? INK.green : INK.line;
    ops.push(`${rgb(INK.box)} rg ${rgb(edge)} RG 1.2 w ${n2(p.x)} ${n2(p.y)} ${n2(p.w)} ${n2(p.h)} re B`);
    ops.push(`${rgb(stripe)} rg ${n2(p.x)} ${n2(p.y)} 5 ${n2(p.h)} re f`);
    text('F2', 12, p.x + 12, p.y + 17, t.title, INK.text);
    if (t.merges > 1) text('F3', 10, p.x + p.w - 34, p.y + 17, `${t.merges} in`, INK.green);
    t.rows.forEach((row, i) => text('F1', 11, p.x + 10, p.y + HEAD_H + PAD + (i + 1) * LINE_H - 4, row, INK.text));
    if (t.more) text('F1', 11, p.x + 10, p.y + HEAD_H + PAD + (MAX_LINES + 1) * LINE_H - 4, t.more, INK.muted);
  }
  return ops.join('\n');
}

/**
 * The flowchart as a PDF: every block and arrow at a size that can be read, on as many pages as that takes. A page
 * break falls between rows of blocks; a chart too wide for the paper is cut into columns that overlap a little.
 * Each page says which part it is.
 */
export function flowPdf(g: FlowGraph, name: string): Uint8Array {
  const { placed, width, height, rails } = layout(g);
  const rowTops = [...new Set(placed.filter(Boolean).map(p => p.y))].sort((a, b) => a - b);
  const plan = paging(width, height, rowTops);
  const { paperW, paperH } = plan;
  const roomW = paperW - 2 * POINT.margin, roomH = paperH - 2 * POINT.margin - POINT.header;
  const chart = chartOps(g, placed, width, rails);
  const s = plan.scale;
  // a page no block reaches (the corner of a chart cut both ways) would be blank paper: left out
  const pages = plan.pages.filter(page => placed.some(p => p && p.x < page.x + page.w && p.x + p.w > page.x && p.y < page.y + page.h && p.y + p.h > page.y));
  const total = pages.length;
  const objects: Buffer[] = [];
  const add = (body: string | Buffer) => { objects.push(typeof body === 'string' ? Buffer.from(body, 'latin1') : body); return objects.length; };
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add('');   // the page tree, written once the pages are known
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const kids: number[] = [];
  pages.forEach((page, i) => {
    const top = paperH - POINT.margin - POINT.header;
    const where = total === 1 ? '' : plan.columns === 1 ? `Page ${i + 1} of ${total}` : `Page ${i + 1} of ${total} (row ${page.row + 1} of ${plan.rows}, column ${page.column + 1} of ${plan.columns})`;
    const content = [
      `BT /F2 11 Tf ${rgb(INK.text)} rg ${POINT.margin} ${paperH - POINT.margin - 11} Td (${winAnsi(name)}) Tj ET`,
      where ? `BT /F3 9 Tf ${rgb(INK.muted)} rg ${n2(paperW - POINT.margin - where.length * 4.6)} ${paperH - POINT.margin - 11} Td (${winAnsi(where)}) Tj ET` : '',
      `${rgb(INK.line)} RG 0.5 w ${POINT.margin} ${n2(top + 6)} m ${paperW - POINT.margin} ${n2(top + 6)} l S`,
      // only this page's part of the chart shows; the chart's pixels become points, y turned to run down
      `q ${POINT.margin} ${n2(top - Math.min(roomH, page.h * s))} ${n2(roomW)} ${n2(Math.min(roomH, page.h * s))} re W n`,
      `${n2(s)} 0 0 ${n2(-s)} ${n2(POINT.margin - page.x * s)} ${n2(top + page.y * s)} cm`,
      chart,
      'Q',
    ].join('\n');
    const packed = deflateSync(Buffer.from(content, 'latin1'));
    const stream = add(Buffer.concat([Buffer.from(`<< /Length ${packed.length} /Filter /FlateDecode >>\nstream\n`, 'latin1'), packed, Buffer.from('\nendstream', 'latin1')]));
    kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${paperW} ${paperH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${stream} 0 R >>`));
  });
  objects[1] = Buffer.from(`<< /Type /Pages /Count ${kids.length} /Kids [${kids.map(k => `${k} 0 R`).join(' ')}] >>`, 'latin1');
  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')];
  const offsets: number[] = [];
  let at = parts[0].length;
  objects.forEach((body, i) => {
    offsets.push(at);
    const part = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`, 'latin1'), body, Buffer.from('\nendobj\n', 'latin1')]);
    parts.push(part);
    at += part.length;
  });
  const xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${o.toString().padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${at}\n%%EOF\n`;
  parts.push(Buffer.from(xref, 'latin1'));
  return new Uint8Array(Buffer.concat(parts));
}

// ---- draw.io -------------------------------------------------------------------------------------------

const attr = (s: string) => escapeHtml(s).replace(/\n/g, '&#10;');

/**
 * The flowchart as a draw.io diagram (diagrams.net opens it in a browser, free): each block a box with its lines,
 * each arrow joined to its two boxes with its condition as the label, placed as the editor's view places them. The
 * other person can move, recolour and re-word it.
 */
export function flowDrawio(g: FlowGraph, name: string): string {
  const { placed, width, height, rails } = layout(g);
  const cells: string[] = ['<mxCell id="0"/>', '<mxCell id="1" parent="0"/>'];
  for (const p of placed) {
    if (!p) continue;
    const t = boxText(g, p);
    // the label is HTML inside the attribute: escaped once as HTML, once more as the attribute
    const html = [`<b>${escapeHtml(t.title)}</b>`, ...t.rows.map(escapeHtml), ...(t.more ? [`<i>${escapeHtml(t.more)}</i>`] : [])].join('<br>');
    const round = p.n.kind === 'entry' || p.n.kind === 'end' ? 'rounded=1;arcSize=50;' : 'rounded=1;arcSize=4;';
    const style = `${round}whiteSpace=nowrap;html=1;align=left;verticalAlign=top;spacingLeft=8;spacingTop=2;overflow=hidden;fontFamily=Courier New;fontSize=11;fontColor=${INK.text};fillColor=${INK.box};strokeColor=${stripeOf(p.n.kind)};strokeWidth=1.5;`;
    cells.push(`<mxCell id="n${p.n.id}" value="${attr(html)}" style="${style}" vertex="1" parent="1"><mxGeometry x="${n2(p.x)}" y="${n2(p.y)}" width="${n2(p.w)}" height="${n2(p.h)}" as="geometry"/></mxCell>`);
  }
  routes(g, placed, width, rails).forEach((r, i) => {
    const { colour, dash } = arrowOf(r.e);
    const look = `rounded=1;html=1;strokeColor=${colour};strokeWidth=1.5;fontFamily=Courier New;fontSize=10;fontColor=${colour === INK.arrow ? INK.text : colour};labelBackgroundColor=#ffffff;${dash ? 'dashed=1;' : ''}`;
    const label = attr(wrap(r.text, LABEL_WRAP).map(escapeHtml).join('<br>'));
    if (r.back) {
      const b = r.back;
      cells.push(`<mxCell id="e${i}" value="${label}" style="edgeStyle=orthogonalEdgeStyle;${look}exitX=1;exitY=0.9;exitDx=0;exitDy=0;entryX=1;entryY=0.1;entryDx=0;entryDy=0;" edge="1" parent="1" source="n${r.e.from}" target="n${r.e.to}"><mxGeometry relative="1" as="geometry"><Array as="points"><mxPoint x="${n2(b.rail)}" y="${n2(b.y1)}"/><mxPoint x="${n2(b.rail)}" y="${n2(b.y2)}"/></Array></mxGeometry></mxCell>`);
    } else {
      cells.push(`<mxCell id="e${i}" value="${label}" style="curved=1;${look}exitX=0.5;exitY=1;exitDx=0;exitDy=0;entryX=0.5;entryY=0;entryDx=0;entryDy=0;" edge="1" parent="1" source="n${r.e.from}" target="n${r.e.to}"><mxGeometry relative="1" as="geometry"/></mxCell>`);
    }
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<mxfile host="RUKUS Robot Code">\n<diagram name="${attr(name)}" id="flow">\n<mxGraphModel dx="${Math.round(width)}" dy="${Math.round(height)}" grid="0" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="0" pageScale="1" math="0" shadow="0">\n<root>\n${cells.join('\n')}\n</root>\n</mxGraphModel>\n</diagram>\n</mxfile>\n`;
}
