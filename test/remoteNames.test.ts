/* remoteNames.test.ts - RUKUS Robotic Extensions
 * Controller device and file names from outside (fanuc:// links, webviews, push-backup.json, listings) are checked.
 * Created 2026-12-11 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - listing helpers and the unchanged-file skip
 *          2026-12-11 Samuel Martinez - first version
 * Known issues: none
 * Wired in by test/run.ts: `run(check)`.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { splitRobotPath, isSafeDevice, isSafeFileName, checkRemoteName, pathUnder, refSizes, isBackgroundEdit, directoryEntries, listPatternFor, unchangedOnRobot } from '@core/live/remoteNames';
import { recordPushBackup, readPushBackup, pushBackupPath } from '@core/robotContainers';

type Check = (cond: unknown, msg: string) => void;

export function run(check: Check): void {
  // a fanuc:// link: VS Code hands the provider the decoded path
  const link = decodeURIComponent('/MD/MAIN.LS%0D%0ADELE%20MAIN.TP');
  check(splitRobotPath('r1', link) === undefined, 'a fanuc:// link with %0D%0ADELE in its file is refused');
  check(splitRobotPath('r1', '/MD%0D%0A/MAIN.LS') === undefined && splitRobotPath('r1', decodeURIComponent('/MD%0D%0ADELE/MAIN.LS')) === undefined, 'a device with a line break is refused');
  check(splitRobotPath('r1', '/MD/../MAIN.LS') === undefined && splitRobotPath('r1', '/MD/SUB/MAIN.LS') === undefined, 'a path with .. or a third part is refused');
  const ok = splitRobotPath('Robot%201', '/MD/-BCKEDT-.LS');
  check(ok?.robot === 'Robot 1' && ok.device === 'MD:' && ok.file === '-BCKEDT-.LS', `an ordinary link still opens: ${JSON.stringify(ok)}`);
  check(JSON.stringify(splitRobotPath('r1', '/FR')) === JSON.stringify({ robot: 'r1', device: 'FR:' }), 'a device alone is a folder');

  check(['MD:', 'FR:', 'UD1:', 'MC:'].every(isSafeDevice) && !['MD', 'MD:\r\n', 'M D:', '', 'MD:/'].some(isSafeDevice), 'device names: letters and digits and a colon');
  check(['MAIN.TP', '-BCKEDT-.LS', '$SYSVARS.SV', 'NUMREG.VA', 'A_B-1.KL'].every(isSafeFileName), 'FANUC file names are allowed');
  check(!['', '.', '..', '../X.LS', 'A/B.LS', 'A\\B.LS', 'C:X.LS', 'X.LS\r\nDELE Y', 'X\0.LS', 'A B.LS', 'X'.repeat(65)].some(isSafeFileName), 'anything else is not');
  let thrown = '';
  try { checkRemoteName('MD:', 'X.LS\nDELE Y'); } catch (e) { thrown = e instanceof Error ? e.message : String(e); }
  check(/not a controller file name; nothing was sent/.test(thrown) && thrown.includes('\\n'), `the refusal names the problem and shows the line break: ${thrown}`);

  const dest = path.join(os.tmpdir(), 'rre-dest');
  check(pathUnder(dest, 'MAIN.TP') === path.join(path.resolve(dest), 'MAIN.TP'), 'a listed name lands in the destination');
  check(['../evil.LS', '..', 'sub/x.LS', '/etc/passwd', 'C:\\x.LS'].every(n => pathUnder(dest, n) === undefined), 'a listed name never lands outside it');

  // ---- listings: sizes, background-edit copies ----
  const sizes = refSizes(['A.VA', { name: 'main.tp', size: 0 }, { name: 'NUMREG.VA', size: 1234 }, { name: 'X.DG' }]);
  check(sizes.size === 1 && sizes.get('NUMREG.VA') === 1234, `a listing's 0 is not a size: ${JSON.stringify([...sizes])}`);
  check(['-BCKEDT-.LS', '-BCKED8-.TP', '-bckedt-.tp'].every(isBackgroundEdit) && !['MAIN.TP', 'BCKEDT.TP', '-BCK.TP'].some(isBackgroundEdit), 'background-edit copies are told apart');
  const shown = directoryEntries([{ name: 'MAIN.TP' }, { name: '-BCKEDT-.LS' }, { name: '../X.LS' }, { name: 'NUMREG.VA' }]).map(f => f.name);
  check(JSON.stringify(shown) === '["MAIN.TP","NUMREG.VA"]', `a controller folder shows no background-edit copy and no unsafe name: ${JSON.stringify(shown)}`);
  check(listPatternFor('main.tp') === '*.TP' && listPatternFor('NUMREG.VA') === '*.VA' && listPatternFor('NOEXT') === undefined, 'a program size comes from LIST *.<ext>');
  // the unchanged-file skip: FANUC whole-folder listings say 0 for every program
  check(!unchangedOnRobot({ size: 0 }, { size: 0 }, 'size') && !unchangedOnRobot({ size: 0, mtime: 5 }, { size: 0, mtime: 5 }, 'auto'), 'two zero sizes are not "unchanged" (a changed program was skipped)');
  check(unchangedOnRobot({ size: 10 }, { size: 10 }, 'size') && unchangedOnRobot({ size: 10, mtime: 5 }, { size: 10, mtime: 5 }, 'size-time') && !unchangedOnRobot({ size: 10, mtime: 6 }, { size: 10, mtime: 5 }, 'size-time'), 'real sizes and dates still skip an unchanged file');
  check(!unchangedOnRobot({ size: 10 }, { size: 10 }, 'never') && !unchangedOnRobot(undefined, { size: 10 }, 'auto') && unchangedOnRobot({ size: 10 }, { size: 10 }, 'auto'), 'never reads everything; auto without dates goes by size');

  // push-backup.json can come with a cloned repository
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rre-pushbackup-'));
  try {
    recordPushBackup(root, 'MAIN.LS', '/PROG MAIN\n', { robot: 'r1', host: '127.0.0.1', device: 'MD:' });
    check(readPushBackup(root)?.meta.file === 'MAIN.LS', 'an ordinary pre-push copy is read');
    const metaPath = path.join(pushBackupPath(root), 'push-backup.json');
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    fs.writeFileSync(metaPath, JSON.stringify({ ...meta, file: '../../outside.LS' }));
    fs.writeFileSync(path.join(root, 'outside.LS'), 'not the backup');
    check(readPushBackup(root) === undefined, 'a push-backup.json whose file leaves the folder is not read (and its name never reaches STOR)');
    fs.writeFileSync(metaPath, JSON.stringify({ ...meta, file: 'MAIN.LS\r\nDELE MAIN.TP' }));
    check(readPushBackup(root) === undefined, 'a push-backup.json whose file has a line break is not read');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}
