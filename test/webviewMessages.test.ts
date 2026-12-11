/* webviewMessages.test.ts - RUKUS Robotic Extensions
 * What a webview posts back is checked before the extension acts on it (D12).
 * Created 2026-12-11 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - first version
 * Known issues: none
 * Wired in by test/run.ts: `run(check)`.
 */
import { parseCellPageMessage, parseDashboardMessage, parseAbbPageMessage, parseRobotFormMessage, parseRegisterTableMessage, profileField, textField } from '@core/webviewMessages';

type Check = (cond: unknown, msg: string) => void;
const j = (v: unknown) => JSON.stringify(v);

export function run(check: Check): void {
  // robot page
  check(j(parseDashboardMessage({ type: 'refresh' })) === '{"type":"refresh"}', 'robot page: a known command passes');
  check(parseDashboardMessage({ type: 'eval' }) === undefined && parseDashboardMessage(null) === undefined && parseDashboardMessage('refresh') === undefined, 'robot page: an unknown type, null or a string is dropped');
  check(j(parseDashboardMessage({ type: 'taskLine', program: 'MAIN', line: 12, kind: '' })) === '{"type":"taskLine","program":"MAIN","line":12}', 'robot page: a task line with no kind');
  check(parseDashboardMessage({ type: 'taskLine', program: '../../x', line: 1 }) === undefined, 'robot page: a program name with a path is dropped');
  check(parseDashboardMessage({ type: 'taskLine', program: 'MAIN', line: 1.5 }) === undefined && parseDashboardMessage({ type: 'taskLine', program: 'MAIN', line: '3' }) === undefined, 'robot page: the line is a whole number');
  check(j(parseDashboardMessage({ type: 'findUses', kind: 'R', index: 5 })) === '{"type":"findUses","kind":"R","index":5}' && parseDashboardMessage({ type: 'findUses', kind: 'R;rm', index: 5 }) === undefined, 'robot page: find uses');
  check(parseDashboardMessage({ type: 'optionInfo', label: 'x'.repeat(201) }) === undefined && parseDashboardMessage({ type: 'optionInfo', label: 'a\nb' }) === undefined, 'robot page: an option label is short, printable text');

  // ABB page
  check(j(parseAbbPageMessage({ type: 'module', task: 'T_ROB1', module: 'MainModule', moduleType: 'ProgMod' })) === '{"type":"module","task":"T_ROB1","module":"MainModule","moduleType":"ProgMod"}', 'ABB page: a module');
  check(parseAbbPageMessage({ type: 'module', task: 'T_ROB1', module: 'Main/../x' }) === undefined, 'ABB page: a module name that is not a RAPID name is dropped');
  check(parseAbbPageMessage({ type: 'pointer', task: 'T_ROB1', which: '__proto__' }) === undefined && j(parseAbbPageMessage({ type: 'pointer', task: 'T_ROB1', which: 'motion' })) === '{"type":"pointer","task":"T_ROB1","which":"motion"}', 'ABB page: a pointer is program or motion');
  check(parseAbbPageMessage({ type: 'action', cmd: 'stop;start' }) === undefined && parseAbbPageMessage({ type: 'optionInfo', index: -1 }) === undefined, 'ABB page: bad action and index are dropped');

  // robot form
  const form = parseRobotFormMessage({ type: 'test', profile: { name: 'R1', host: '127.0.0.1', httpPort: 80, useFtp: true, bad: { nested: 1 } }, password: 'pw', originalName: '' });
  check(form?.type === 'test' && form.password === 'pw' && form.originalName === undefined && j(form.profile) === '{"name":"R1","host":"127.0.0.1","httpPort":80,"useFtp":true}', `robot form: a test message, nested values dropped: ${j(form)}`);
  check(parseRobotFormMessage({ type: 'save', password: 'p'.repeat(257) }) === undefined, 'robot form: a password over 256 characters is dropped');
  check(parseRobotFormMessage({ type: 'save', brand: 'ABB Robotics' }) === undefined && parseRobotFormMessage({ type: 'run' }) === undefined, 'robot form: a bad brand or type is dropped');
  check(profileField(Object.fromEntries(Array.from({ length: 33 }, (_, i) => [`k${i}`, 1]))) === undefined, 'robot form: a profile of more than 32 keys is dropped');
  check(parseRobotFormMessage({ type: 'connect', name: 'R1', connect: 'yes' })?.connect === false, 'robot form: connect is true only when it is true');

  // Cell page: a setting is one of the page's toggles, nothing else
  const keys = ['live.upload', 'containers.gitAware'];
  check(j(parseCellPageMessage({ type: 'setting', key: 'live.upload', value: true, scope: 'workspace' }, keys)) === '{"type":"setting","key":"live.upload","value":true,"scope":"workspace"}', 'Cell page: a shown toggle');
  check(parseCellPageMessage({ type: 'setting', key: 'abb.controllers', value: true }, keys) === undefined, 'Cell page: a setting the page does not show is dropped');
  check(parseCellPageMessage({ type: 'setting', key: 'live.upload', value: 'yes' }, keys) === undefined, 'Cell page: a setting value is a boolean');
  check(parseCellPageMessage({ type: 'reveal', path: 42 }, keys) === undefined && parseCellPageMessage({ type: 'removeController', name: 'R1' }, keys)?.type === 'removeController', 'Cell page: paths and names are text');

  // register table
  check(j(parseRegisterTableMessage({ find: { kind: 'R', index: 3, folder: '/w/R1' } })) === '{"find":{"kind":"R","index":3,"folder":"/w/R1"}}', 'register table: find');
  check(parseRegisterTableMessage({ copy: 'x'.repeat(5000) }) === undefined && parseRegisterTableMessage({ find: { kind: 'R', index: 'a', folder: '' } }) === undefined, 'register table: oversized copy and a bad find are dropped');
  check(j(parseRegisterTableMessage({ robot: '' })) === '{"robot":""}', 'register table: choosing no robot is allowed');
  check(textField('a\u0000b', 10) === undefined && textField('ok', 10) === 'ok', 'text fields refuse control characters');
}
