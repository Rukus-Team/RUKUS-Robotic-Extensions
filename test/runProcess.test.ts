/* runProcess.test.ts - RUKUS Robotic Extensions
 * A local tool runs from an argument list, is killed on timeout or Cancel, and its output is bounded (D13, D15).
 * Created 2026-12-11 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - first version
 * Known issues: none
 * Wired in by test/run.ts: `await run(check)`.
 */
import { runProcess } from '@core/runProcess';

type Check = (cond: unknown, msg: string) => void;
const node = process.execPath;

export async function run(check: Check): Promise<void> {
  const ok = await runProcess(node, ['-e', 'process.stdout.write(process.argv[1])', 'a "b" & c; d'], { timeoutMs: 10_000 });
  check(ok.code === 0 && ok.out === 'a "b" & c; d' && ok.stopped === undefined, `an argument reaches the tool as one literal argument, no shell: ${JSON.stringify(ok)}`);

  let started = Date.now();
  const hung = await runProcess(node, ['-e', 'setInterval(() => {}, 1000)'], { timeoutMs: 300 });
  check(hung.stopped === 'timeout' && hung.code === null && Date.now() - started < 5000, `a tool that never ends is killed at the timeout (${Date.now() - started} ms)`);

  const abort = new AbortController();
  started = Date.now();
  const p = runProcess(node, ['-e', 'setInterval(() => {}, 1000)'], { timeoutMs: 30_000, signal: abort.signal });
  setTimeout(() => abort.abort(), 200);
  const cancelled = await p;
  check(cancelled.stopped === 'cancelled' && Date.now() - started < 5000, `Cancel kills the tool (${Date.now() - started} ms)`);

  const loud = await runProcess(node, ['-e', 'process.stdout.write("x".repeat(100000))'], { timeoutMs: 10_000, maxOutput: 1000 });
  check(loud.out.length === 1000 && loud.code === 0, `output is bounded: ${loud.out.length}`);

  const missing = await runProcess('/nonexistent/tool-that-is-not-there', [], { timeoutMs: 1000 });
  check(missing.stopped === 'failed' && missing.code === null, 'a tool that is not there fails without throwing');
}
