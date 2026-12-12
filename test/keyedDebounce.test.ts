/* keyedDebounce.test.ts - RUKUS Robotic Extensions
 * Typing in one document redraws that document once, after a quiet period (D18).
 * Created 2026-12-11 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - first version
 * Known issues: none
 * Wired in by test/run.ts: `await run(check)`.
 */
import { KeyedDebounce } from '@core/keyedDebounce';

type Check = (cond: unknown, msg: string) => void;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

export async function run(check: Check): Promise<void> {
  const ran: string[] = [];
  const d = new KeyedDebounce<string>(40, k => ran.push(k));
  for (let i = 0; i < 20; i++) d.schedule('A.LS');   // twenty keystrokes
  d.schedule('B.LS');
  check(ran.length === 0 && d.pending === 2, 'nothing runs while typing');
  await wait(120);
  check(ran.join(',') === 'A.LS,B.LS', `each changed document runs once after the quiet period (${ran.join(',')})`);
  d.schedule('A.LS'); d.dispose();
  await wait(80);
  check(ran.length === 2 && d.pending === 0, 'dispose cancels what is waiting');
}
