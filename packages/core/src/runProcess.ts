/* runProcess.ts - RUKUS Robotic Extensions
 * Runs a local tool from an argument list (never a shell string), with a timeout, Cancel and bounded output.
 * Created 2026-12-11 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - first version, for ktrans (D13) and attrib (D15)
 * Known issues: none
 */
import { spawn } from 'node:child_process';

export interface RunOptions {
  cwd?: string;
  /** the process is killed after this long */
  timeoutMs: number;
  /** aborting kills the process (the user's Cancel) */
  signal?: AbortSignal;
  /** output kept, stdout and stderr together; the rest is dropped (default 1 MB) */
  maxOutput?: number;
}

export interface RunResult {
  /** the exit code; null when the process was killed or never started */
  code: number | null;
  out: string;
  /** why it ended early, if it did */
  stopped?: 'timeout' | 'cancelled' | 'failed';
}

/** run `exe` with `args` and collect its output; never rejects */
export function runProcess(exe: string, args: readonly string[], opts: RunOptions): Promise<RunResult> {
  const max = opts.maxOutput ?? 1 << 20;
  return new Promise<RunResult>(resolve => {
    if (opts.signal?.aborted) { resolve({ code: null, out: '', stopped: 'cancelled' }); return; }
    let out = '';
    let stopped: RunResult['stopped'];
    const p = spawn(exe, [...args], { cwd: opts.cwd, windowsHide: true, shell: false });
    const stop = (why: 'timeout' | 'cancelled') => { stopped ??= why; p.kill(); };
    const timer = setTimeout(() => stop('timeout'), opts.timeoutMs);
    const onAbort = () => stop('cancelled');
    opts.signal?.addEventListener('abort', onAbort, { once: true });
    const keep = (d: Buffer) => { if (out.length < max) out += d.toString().slice(0, max - out.length); };
    p.stdout?.on('data', keep);
    p.stderr?.on('data', keep);
    const finish = (code: number | null, error?: Error) => {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onAbort);
      resolve({ code: stopped ? null : code, out: error ? `${out}\n${error.message}` : out, stopped: stopped ?? (error ? 'failed' : undefined) });
    };
    p.on('error', e => finish(null, e));
    p.on('close', code => finish(code));
  });
}
