/* vaFiles.test.ts - RUKUS Robotic Extensions
 * A refresh re-parses only the .va files that changed, reading them asynchronously (D18).
 * Created 2026-12-11 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - first version
 * Known issues: none
 * Wired in by test/run.ts: `await run(check)`.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Dataset, VaParseCache, addParsed, parseVa } from '@fanuc/data/vaFiles';

type Check = (cond: unknown, msg: string) => void;

export async function run(check: Check): Promise<void> {
  const fixture = fs.readFileSync(path.resolve(__dirname, '..', 'test', 'fixtures-cell', 'robotA', 'backups', 'numreg.va'), 'latin1');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-va-'));
  try {
    const numreg = path.join(dir, 'numreg.va'), strreg = path.join(dir, 'strreg.va');
    fs.writeFileSync(numreg, fixture, 'latin1');
    fs.writeFileSync(strreg, '', 'latin1');
    const cache = new VaParseCache();
    const ds = new Dataset(dir, 'R1');
    for (const f of [numreg, strreg]) { const p = await cache.load(f); if (p) addParsed(ds, f, p); }
    check(cache.parses === 2 && ds.numregs.size === 2 && ds.sources.length === 2, `first refresh parses both files (${cache.parses}, ${ds.numregs.size} registers)`);

    await cache.load(numreg); await cache.load(strreg);
    check(cache.parses === 2, `an unchanged file is not parsed again (${cache.parses})`);

    fs.writeFileSync(numreg, fixture + '\n', 'latin1');
    await cache.load(numreg); await cache.load(strreg);
    check(cache.parses === 3, `only the changed file is parsed again (${cache.parses})`);

    cache.keepOnly(new Set([numreg]));
    await cache.load(strreg);
    check(cache.parses === 4, 'a file dropped from the refresh is read fresh if it comes back');

    let missing = '';
    await cache.load(path.join(dir, 'posreg.va')).catch(e => { missing = String(e); });
    check(/ENOENT/.test(missing), 'a missing file is an error for the caller to log, not a crash');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }

  check(parseVa('notdata.va', 'x') === undefined && parseVa('ioconfig.dg', '')?.kind === 'ioconfig', 'parseVa: by base name; other names are not data');
  const ds = new Dataset('/r', 'R');
  addParsed(ds, '/r/system.va', { kind: 'ualarm', entries: [] });
  addParsed(ds, '/r/numreg.va', { kind: 'numreg', entries: [] });
  check(ds.sources.length === 1 && ds.sources[0].kind === 'Numeric registers', 'an empty user-alarm table is not listed as a source; an empty register file is (as before)');
}
