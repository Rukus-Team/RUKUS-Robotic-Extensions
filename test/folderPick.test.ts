/* folderPick.test.ts - RUKUS Robotic Extensions
 * A folder Fetch or Pull picks the right controller files, a Pull counts what it may replace before
 * connecting, and the Files panel leaves out background-edit copies.
 * Created 2026-12-11 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - first version
 * Known issues: none
 * Wired in by test/run.ts: `run(check)`.
 */
import { folderPicker, pullCandidates } from '@core/folderPick';
import { filesToShow } from '@core/live/fileFilter';

type Check = (cond: unknown, msg: string) => void;

export function run(check: Check): void {
  const local = new Set(['MAIN.LS', 'MAIN.TP', 'NUMREG.VA']);

  const programs = folderPicker({ scope: 'programs' }, local);
  check(programs('main.ls') && programs('MAIN.TP') && !programs('NUMREG.VA'), 'folder pick: the Programs scope takes programs only');
  const data = folderPicker({ scope: 'data' }, local);
  check(data('NUMREG.VA') && !data('MAIN.LS'), 'folder pick: the Data scope takes data only');
  check(folderPicker({ scope: 'all' }, local)('ANY.XYZ'), 'folder pick: All takes everything');
  const named = folderPicker({ names: ['MAIN.LS'] }, local);
  check(named('main.ls') && !named('NUMREG.VA'), 'folder pick: a snapshot folder takes its own names, ignoring case');
  const folder = folderPicker({}, local);
  check(folder('numreg.va') && !folder('OTHER.LS'), 'folder pick: a working folder takes the files it holds');

  check(pullCandidates(local, folder) === 2, `a Pull may replace MAIN.LS and NUMREG.VA, not the compiled MAIN.TP (${pullCandidates(local, folder)})`);
  check(pullCandidates(local, programs) === 1, 'a Pull of Programs may replace MAIN.LS only');
  check(pullCandidates([], folder) === 0, 'an empty folder has nothing a Pull could replace');

  const listing = [
    { name: 'MAIN.LS', isDir: false }, { name: '-BCKEDT-.LS', isDir: false }, { name: '-BCKED8-.TP', isDir: false },
    { name: 'ORPHAN.TP', isDir: false }, { name: 'NUMREG.VA', isDir: false },
  ];
  const shown = (mode: string) => filesToShow(listing, mode).map(f => f.name).join(' ');
  check(shown('programs') === 'MAIN.LS ORPHAN.TP', `Files panel, programs: no background-edit copies (${shown('programs')})`);
  check(shown('all') === 'MAIN.LS ORPHAN.TP NUMREG.VA', `Files panel, all: no background-edit copies (${shown('all')})`);
}
