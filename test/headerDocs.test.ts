/**
 * The hover over the top of a TP listing: every section marker and header attribute has help, the
 * help says what this program's value means where that adds something, and words outside the header
 * (or inside a comment's text) get none. Wired in by test/run.ts.
 */
import { headerDocAt, groupsOf, ignoredBy, ABORT_BITS, HEADER_WORDS } from '@fanuc/tp/headerDocs';

type Check = (cond: unknown, msg: string) => void;

const HEADER = [
  '/PROG  PICK_PLACE',
  '/ATTR',
  'OWNER\t\t= MNEDITOR;',
  'COMMENT\t\t= "PROTECT this TASK_PRIORITY";',
  'PROG_SIZE\t= 636;',
  'CREATE\t\t= DATE 26-11-28  TIME 09:41:00;',
  'MODIFIED\t= DATE 26-11-28  TIME 09:41:00;',
  'FILE_NAME\t= ;',
  'VERSION\t\t= 0;',
  'LINE_COUNT\t= 12;',
  'MEMORY_SIZE\t= 1024;',
  'PROTECT\t\t= READ;',
  'TCD:  STACK_SIZE\t= 0,',
  '      TASK_PRIORITY\t= 40,',
  '      TIME_SLICE\t= 0,',
  '      BUSY_LAMP_OFF\t= 1,',
  '      ABORT_REQUEST\t= 0,',
  '      PAUSE_REQUEST\t= 7;',
  'DEFAULT_GROUP\t= 1,*,*,*,*;',
  'CONTROL_CODE\t= 00000000 00000000;',
];

export function run(check: Check): void {
  const at = (line: string, word: string, inHeader = true) => headerDocAt(line, line.indexOf(word) + 1, inHeader);
  const text = (line: string, word: string) => at(line, word)?.lines.join('\n') ?? '';

  // every header word of a real header has help, anchored on the word itself
  for (const line of HEADER) {
    const word = /\/?[A-Z_]+/.exec(line.replace(/^TCD:\s*/, ''))![0];
    const doc = at(line, word);
    check(doc?.name === word, `${word} has help`);
    check(doc && line.slice(doc.start, doc.end) === word, `${word}'s help is anchored on the word`);
  }
  check(at(HEADER[12], 'TCD')?.name === 'TCD', 'TCD itself has help');
  for (const w of HEADER_WORDS) check(w.startsWith('/') || HEADER.some(l => l.includes(w)), `the test header covers ${w}`);

  // what this program's value means
  check(/write-protected/.test(text(HEADER[11], 'PROTECT')), 'PROTECT = READ says write-protected');
  check(/can be edited/.test(text('PROTECT\t\t= READ_WRITE;', 'PROTECT')), 'PROTECT = READ_WRITE says it can be edited');
  check(/40: runs before/.test(text(HEADER[13], 'TASK_PRIORITY')), 'a priority under 50 runs before the default');
  check(!/runs (before|after)/.test(text('      TASK_PRIORITY\t= 50,', 'TASK_PRIORITY')), 'the default priority adds nothing');
  check(/does not light the BUSY lamp\.$/.test(text(HEADER[15], 'BUSY_LAMP_OFF')), 'BUSY_LAMP_OFF = 1 says so');
  check(/Ignore pause is on/.test(text(HEADER[17], 'PAUSE_REQUEST')), 'PAUSE_REQUEST = 7 says Ignore pause is on');
  // the bit values, one row each, and what a mixed value ignores
  check(/\| `1` \| CSTOPI/.test(text(HEADER[16], 'ABORT_REQUEST')) && /\| `2` \| ABORT ALL/.test(text(HEADER[16], 'ABORT_REQUEST')) && /\| `4` \| an abort raised/.test(text(HEADER[16], 'ABORT_REQUEST')), 'ABORT_REQUEST lists its three bits');
  check(/\| `1` \| HOLD/.test(text(HEADER[17], 'PAUSE_REQUEST')) && /\| `2` \| SFSPD/.test(text(HEADER[17], 'PAUSE_REQUEST')) && /\| `7` \| all of them/.test(text(HEADER[17], 'PAUSE_REQUEST')), 'PAUSE_REQUEST lists its bits and 7');
  check(/This program ignores: CSTOPI[^;]*; ABORT ALL[^;]*\.$/.test(text('      ABORT_REQUEST\t= 3,', 'ABORT_REQUEST')), 'ABORT_REQUEST = 3 names the two sources');
  check(/This program ignores: SFSPD/.test(text('      PAUSE_REQUEST\t= 2;', 'PAUSE_REQUEST')), 'PAUSE_REQUEST = 2 names SFSPD');
  check(ignoredBy(0, ABORT_BITS) === undefined && ignoredBy(8, ABORT_BITS) === undefined, 'no known bit, nothing named');
  check(/INTP-311/.test(text(HEADER[12], 'STACK_SIZE')) && /typically 500 words/.test(text(HEADER[12], 'STACK_SIZE')), 'STACK_SIZE names the default and the alarms');
  check(/8 or 16 ms/.test(text(HEADER[14], 'TIME_SLICE')), 'TIME_SLICE names the usual default');
  check(!/This program/.test(text(HEADER[16], 'ABORT_REQUEST')), 'ABORT_REQUEST = 0 adds nothing');
  check(/moves group 1\./.test(text(HEADER[18], 'DEFAULT_GROUP')), 'the group mask names the group');
  check(/moves groups 1, 3\./.test(text('DEFAULT_GROUP\t= 1,*,1,*,*;', 'DEFAULT_GROUP')), 'two groups are named');
  check(/moves no group\./.test(text('DEFAULT_GROUP\t= *,*,*,*,*;', 'DEFAULT_GROUP')), 'no group says so');
  check(/made or last edited on the teach pendant/.test(text(HEADER[2], 'OWNER')), 'OWNER = MNEDITOR is explained');
  check(JSON.stringify(groupsOf('*,1,*,*,1')) === '[2,5]', 'groupsOf reads the mask');

  // not help: a word inside a comment's text, a value, anything below /MN
  check(at(HEADER[3], 'PROTECT') === undefined, 'an attribute name inside the comment text has no help');
  check(headerDocAt(HEADER[2], HEADER[2].indexOf('MNEDITOR') + 1, true) === undefined, 'a value has no help');
  check(at('   1:  !OWNER of this cell ;', 'OWNER', false) === undefined, 'a word below /MN has no help');

  // section markers are explained wherever they start a line, only on the marker
  check(headerDocAt('/MN', 1, false)?.name === '/MN', '/MN has help below the header too');
  check(headerDocAt('/POS', 2, false)?.name === '/POS', '/POS has help');
  check(headerDocAt('/END', 0, false)?.name === '/END', '/END has help');
  check(headerDocAt('/PROG  PICK_PLACE', 9, true) === undefined, 'the program name after /PROG is not the marker');
}
