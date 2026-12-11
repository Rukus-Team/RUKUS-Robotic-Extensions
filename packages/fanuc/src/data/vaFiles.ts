/* vaFiles.ts - RUKUS Robotic Extensions
 * A robot folder's .va data (Dataset), and parsing each .va / ioconfig.dg file once until it changes.
 * Created 2026-12-11 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - Dataset moved here from dataStore.ts; VaParseCache re-parses only changed files, async (D18)
 * Known issues: none
 */
// vscode-free, so test/run.ts can load it.
import { promises as fsp } from 'node:fs';
import * as path from 'node:path';
import { parseSysFrames } from './sysFrameParser';
import type { Xyzwpr } from '../tp/frameMath';
import { parseNumReg, parsePosReg, parseStrReg, parseIoComments, parseMacroTable, parsePayloads, parseUserAlarms, type UserAlarmEntry, type NumRegEntry, type PosRegEntry, type StrRegEntry, type IoEntry, type MacroEntry, type PayloadEntry } from './vaParser';
import { parseIoConfig, assignmentOf, describeAssignment, type IoRange } from './ioConfig';

//#region Dataset

export interface DataSource { file: string; kind: string; entries: number }

/** One robot folder's controller data, merged from the .va files in it. */
export class Dataset {
  readonly numregs = new Map<number, NumRegEntry>();
  /** key "group:index" */
  readonly posregs = new Map<string, PosRegEntry>();
  readonly strregs = new Map<number, StrRegEntry>();
  /** user alarm messages from system.va - what `UALM[n]` raises */
  readonly ualarms = new Map<number, UserAlarmEntry>();
  /** key "DI:25" */
  readonly io = new Map<string, IoEntry>();
  /** where each signal is assigned (rack, slot, port), from the folder's ioconfig.dg */
  ioRanges: IoRange[] = [];
  /** "Rack 89 (EtherNet/IP ...), slot 1, port 20" for a signal the backup's ioconfig.dg lists */
  assignment(kind: string, index: number): string | undefined {
    const at = assignmentOf(this.ioRanges, kind, index);
    return at ? describeAssignment(at) : undefined;
  }
  /** upper-case macro name → entry */
  readonly macros = new Map<string, MacroEntry>();
  /**
   * User and tool frames from sysframe.va, per robot folder. What makes converting a
   * taught position between frames arithmetic rather than guesswork - see tp/frameMath.ts.
   */
  readonly frames = new Map<number, Xyzwpr>();
  readonly tools = new Map<number, Xyzwpr>();
  /** the user / tool frame selected on the pendant when sysframe.va was written */
  activeFrame?: number;
  activeTool?: number;
  /** payload schedules from symotn.va - what `PAYLOAD[n]` selects */
  readonly payloads = new Map<number, PayloadEntry>();
  /** the mass the controller was using when the backup was taken, kg */
  activePayloadMass?: number;
  readonly sources: DataSource[] = [];
  /** display label, e.g. "S002R01 · Latest" when the same robot appears in several folders */
  label: string;
  constructor(readonly folder: string, readonly name: string) { this.label = name; }

  get size(): number { return this.numregs.size + this.posregs.size + this.strregs.size + this.io.size + this.macros.size + this.payloads.size; }

  comment(kind: string, index: number): string | undefined {
    switch (kind) {
      case 'R': return this.numregs.get(index)?.comment || undefined;
      case 'PR': return this.posreg(index)?.comment || undefined;
      case 'SR': return this.strregs.get(index)?.comment || undefined;
      default: return this.io.get(`${kind}:${index}`)?.comment || undefined;
    }
  }
  posreg(index: number, group = 1): PosRegEntry | undefined { return this.posregs.get(`${group}:${index}`) ?? this.posregs.get(`1:${index}`); }
  macro(name: string): MacroEntry | undefined { return this.macros.get(name.toUpperCase()); }
  ioByKind(): Map<string, IoEntry[]> {
    const out = new Map<string, IoEntry[]>();
    for (const e of this.io.values()) { const arr = out.get(e.kind) ?? []; arr.push(e); out.set(e.kind, arr); }
    for (const arr of out.values()) arr.sort((a, b) => a.index - b.index);
    return new Map([...out.entries()].sort((a, b) => a[0].localeCompare(b[0])));
  }
}

//#endregion

//#region Parsing one file

/** What one file holds, parsed; kept until the file changes. */
export type ParsedVa =
  | { kind: 'numreg'; entries: NumRegEntry[] }
  | { kind: 'posreg'; entries: PosRegEntry[] }
  | { kind: 'strreg'; entries: StrRegEntry[] }
  | { kind: 'ualarm'; entries: UserAlarmEntry[] }
  | { kind: 'io'; entries: IoEntry[] }
  | { kind: 'macro'; entries: MacroEntry[] }
  | { kind: 'frames'; frames: ReturnType<typeof parseSysFrames> }
  | { kind: 'payload'; payloads: ReturnType<typeof parsePayloads> }
  | { kind: 'ioconfig'; ranges: IoRange[] };

/** parse a file by its (lower-case) base name; undefined for a name that is not data */
export function parseVa(base: string, text: string): ParsedVa | undefined {
  switch (base) {
    case 'numreg.va': return { kind: 'numreg', entries: parseNumReg(text) };
    case 'posreg.va': return { kind: 'posreg', entries: parsePosReg(text) };
    case 'strreg.va': return { kind: 'strreg', entries: parseStrReg(text) };
    case 'system.va': return { kind: 'ualarm', entries: parseUserAlarms(text) };
    case 'diocfgsv.va': return { kind: 'io', entries: parseIoComments(text) };
    case 'sysmacro.va': return { kind: 'macro', entries: parseMacroTable(text) };
    case 'sysframe.va': return { kind: 'frames', frames: parseSysFrames(text) };
    case 'symotn.va': case 'sysmotn.va': return { kind: 'payload', payloads: parsePayloads(text) };
    case 'ioconfig.dg': return { kind: 'ioconfig', ranges: parseIoConfig(text) };
  }
  return undefined;
}

/** merge one parsed file into its folder's dataset, and list it as a source */
export function addParsed(ds: Dataset, file: string, v: ParsedVa): void {
  const source = (kind: string, entries: number, always = true) => { if (always || entries) ds.sources.push({ file, kind, entries }); };
  switch (v.kind) {
    case 'numreg': for (const r of v.entries) ds.numregs.set(r.index, r); source('Numeric registers', v.entries.length); break;
    case 'posreg': for (const r of v.entries) ds.posregs.set(`${r.group}:${r.index}`, r); source('Position registers', v.entries.length); break;
    case 'strreg': for (const r of v.entries) ds.strregs.set(r.index, r); source('String registers', v.entries.length); break;
    case 'ualarm': for (const a of v.entries) ds.ualarms.set(a.index, a); source('User alarms', v.entries.length, false); break;
    case 'io': for (const r of v.entries) ds.io.set(`${r.kind}:${r.index}`, r); source('I/O comments', v.entries.length); break;
    case 'macro': for (const r of v.entries) ds.macros.set(r.macroName.toUpperCase(), r); source('Macro table', v.entries.length); break;
    case 'frames': addFrames(ds, v.frames); source('User / tool frames', v.frames.frames.size + v.frames.tools.size); break;
    case 'payload': for (const p of v.payloads.schedules) ds.payloads.set(p.index, p); ds.activePayloadMass = v.payloads.activeMass; source('Payload schedules', v.payloads.schedules.length, false); break;
    case 'ioconfig': ds.ioRanges = v.ranges; source('I/O assignments', v.ranges.length, false); break;
  }
}

function addFrames(ds: Dataset, f: ReturnType<typeof parseSysFrames>): void {
  for (const [i, x] of f.frames) ds.frames.set(i, x);
  for (const [i, t] of f.tools) ds.tools.set(i, t);
  if (f.activeFrame !== undefined) ds.activeFrame = f.activeFrame;
  if (f.activeTool !== undefined) ds.activeTool = f.activeTool;
}

//#endregion

//#region Parse cache

/** larger than any real .va dump; a bigger file is not read */
export const MAX_VA_BYTES = 64 * 1024 * 1024;

/**
 * Each file is read and parsed once, then again only when its size or modified time changes.
 * A refresh after one .va changes re-parses that one file; the others come from here.
 */
export class VaParseCache {
  private readonly entries = new Map<string, { mtimeMs: number; size: number; parsed: ParsedVa | undefined }>();
  /** how many files were actually read and parsed (for tests and the log) */
  parses = 0;

  async load(file: string): Promise<ParsedVa | undefined> {
    const st = await fsp.stat(file);
    const known = this.entries.get(file);
    if (known && known.mtimeMs === st.mtimeMs && known.size === st.size) return known.parsed;
    if (st.size > MAX_VA_BYTES) throw new Error(`${path.basename(file)} is ${st.size} bytes, more than a controller writes; not read`);
    const parsed = parseVa(path.basename(file).toLowerCase(), await fsp.readFile(file, 'latin1'));
    this.parses++;
    this.entries.set(file, { mtimeMs: st.mtimeMs, size: st.size, parsed });
    return parsed;
  }

  /** forget files that are gone from the last refresh */
  keepOnly(files: ReadonlySet<string>): void {
    for (const f of [...this.entries.keys()]) if (!files.has(f)) this.entries.delete(f);
  }
}

//#endregion
