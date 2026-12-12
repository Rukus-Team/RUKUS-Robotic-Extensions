/**
 * mget / mput scripts (packages/core/src/ftpScript.ts; Sam 2026-11-19): binary and prompt first, an lcd per folder, the
 * names alphabetical and each once, TP programs always as their readable .LS (Sam 2026-11-20), long lists split under
 * the line limit, names with a space quoted. Wired in by test/run.ts: `run(check)`.
 */
import { buildScript, commandLines, ftpName, MOST_LINE, readable, ftpCommandFor } from '@core/ftpScript';

export function run(check: (cond: unknown, msg: string) => void): void {
  const files = [
    { folder: 'C:\\cell\\R1', name: 'PICK.LS' }, { folder: 'C:\\cell\\R1', name: 'MAIN.TP' },
    { folder: 'C:\\cell\\R1', name: 'NUMREG.VR' }, { folder: 'C:\\cell\\R1', name: 'TOOL.PC' }, { folder: 'C:\\cell\\R1', name: 'main.ls' },
  ];
  const exists = (_folder: string, name: string) => !name.startsWith('ORPHAN');

  // mget: every TP program as its .LS, never the .TP; other files as they are
  const get = buildScript('mget', files, exists);
  check(get.text === 'binary\r\nprompt\r\nlcd "C:\\cell\\R1"\r\nmget MAIN.LS NUMREG.VR PICK.LS TOOL.PC\r\n', `ftp script: mget asks for the .LS of every TP program (got ${JSON.stringify(get.text)})`);
  check(get.commands === 1 && get.files === 4 && !/\.TP/i.test(get.text), 'ftp script: one command line, four files, no .TP');

  // mput: the .LS beside a picked .TP; a .TP with none is left out and named
  const put = buildScript('mput', [{ folder: 'C:\\r', name: 'MAIN.TP' }, { folder: 'C:\\r', name: 'ORPHAN.TP' }, { folder: 'C:\\r', name: 'PICK.LS' }], exists);
  check(put.lastCommand === 'mput MAIN.LS PICK.LS' && put.leftOut.join() === 'ORPHAN.TP', `ftp script: mput sends MAIN.LS for MAIN.TP and leaves ORPHAN.TP out (got ${put.lastCommand}; left out ${put.leftOut.join()})`);
  check(readable('pick.tp') === 'pick.LS' && readable('TOOL.PC') === 'TOOL.PC' && readable('NUMREG.VR') === 'NUMREG.VR', 'ftp script: only a TP program changes its name');

  // two folders: an lcd each, in order
  const two = buildScript('mput', [{ folder: 'C:\\b', name: 'X.LS' }, { folder: 'C:\\a', name: 'Y.LS' }]);
  check(two.text === 'binary\r\nprompt\r\nlcd "C:\\a"\r\nmput Y.LS\r\nlcd "C:\\b"\r\nmput X.LS\r\n' && two.commands === 2, 'ftp script: an lcd per folder, folders in order');

  // a long list is split under the line limit; a name with a space is quoted
  const many = Array.from({ length: 40 }, (_, i) => `PROGRAM_${String(i).padStart(3, '0')}.LS`);
  const lines = commandLines('mput', many);
  check(lines.length > 1 && lines.every(l => l.length <= MOST_LINE && l.startsWith('mput ')), `ftp script: 40 names split into lines of at most ${MOST_LINE} (${lines.length} lines)`);
  check(lines.join(' ').split(' ').filter(w => w !== 'mput').length === 40, 'ftp script: no name lost in the split');
  check(ftpName('MY PROG.LS') === '"MY PROG.LS"' && ftpName('A.LS') === 'A.LS', 'ftp script: a name with a space is quoted');
  check(buildScript('mput', []).commands === 0, 'ftp script: nothing picked, no command');

  // Open In Terminal With FTP (Sam 2026-12-08): what to type to reach the robot
  check(ftpCommandFor('192.168.1.12')?.typed === 'ftp 192.168.1.12' && ftpCommandFor('192.168.1.12', 21)?.typed === 'ftp 192.168.1.12', 'open terminal: ftp host');
  const own = ftpCommandFor('127.0.0.1', 2121);
  check(own?.typed === undefined && own?.said === 'ftp, then open 127.0.0.1 2121', 'open terminal: a port of its own is two steps, said, not typed');
  check(ftpCommandFor(undefined) === undefined && ftpCommandFor('  ') === undefined && ftpCommandFor('a b') === undefined, 'open terminal: no host, no command');
}
