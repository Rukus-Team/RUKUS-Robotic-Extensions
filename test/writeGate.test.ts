/* writeGate.test.ts - RUKUS Robotic Extensions
 * The one write gate: refusals, the confirmation's wording, Cancel, the log, no retry; the ABB read-only view.
 * Created 2026-12-11 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - first version
 * Known issues: none
 * Wired in by test/run.ts: `await run(check)`.
 */
import { passWriteGate, throughWriteGate, writeRefusal, writeQuestion, writeLogLine, detailRows, type WriteGateHost, type WriteRequest } from '@core/live/writeGate';
import { RwsClient, readOnlyView, RWS_WRITE_METHODS } from '@abb/rws/client';

type Check = (cond: unknown, msg: string) => void;

function fakeHost(answer: boolean): WriteGateHost & { asked: string[]; lines: string[] } {
  const asked: string[] = [], lines: string[] = [];
  return { asked, lines, confirm: async (q, _d, a) => { asked.push(`${q} [${a}]`); return answer; }, log: (_r, l) => { lines.push(l); } };
}

async function message(p: Promise<unknown>): Promise<string | undefined> {
  try { await p; return undefined; } catch (e) { return e instanceof Error ? e.message : String(e); }
}

export async function run(check: Check): Promise<void> {
  const req: WriteRequest = { action: 'Upload', object: 'MAIN.LS to MD:', robot: { name: 'R1', host: '127.0.0.9' }, detail: 'It is replaced. Nothing else changes.' };
  check(writeQuestion(req) === 'Upload MAIN.LS to MD: on R1 (127.0.0.9)?', `the question names action, object, robot and address: ${writeQuestion(req)}`);
  check(writeRefusal(req, {}) === undefined && /write-locked in RUKUS/.test(writeRefusal(req, { locked: true }) ?? '') && writeRefusal(req, { notAllowed: 'uploads are off' }) === 'uploads are off', 'refusals: writes off, RUKUS lock');
  check(writeLogLine(req, 'failed', '550') === 'WRITE FAILED: Upload MAIN.LS to MD: on R1 (127.0.0.9) - 550', 'the log line');
  check(JSON.stringify(detailRows('It is replaced. Nothing else changes.\nRAPID keeps running.')) === '["It is replaced.","Nothing else changes.","RAPID keeps running."]', 'the detail as rows');

  const locked = fakeHost(true);
  const r1 = await passWriteGate(req, { locked: true }, locked);
  check(!r1.pass && locked.asked.length === 0 && locked.lines[0]?.startsWith('WRITE REFUSED'), 'a locked robot is refused before anything is asked, and logged');

  const cancelled = fakeHost(false);
  let wrote = 0;
  const r2 = await throughWriteGate(req, {}, cancelled, async () => { wrote++; });
  check(r2 === undefined && wrote === 0 && cancelled.asked[0] === 'Upload MAIN.LS to MD: on R1 (127.0.0.9)? [Upload]' && cancelled.lines[0]?.startsWith('WRITE CANCELLED'), `Cancel sends nothing and is logged: ${cancelled.lines.join(' | ')}`);

  const failing = fakeHost(true);
  let tries = 0;
  const err = await message(throughWriteGate(req, {}, failing, async () => { tries++; throw new Error('FTP STOR failed: 550'); }));
  check(err === 'FTP STOR failed: 550' && tries === 1 && failing.lines.join('|') === 'WRITE SENT: Upload MAIN.LS to MD: on R1 (127.0.0.9)|WRITE FAILED: Upload MAIN.LS to MD: on R1 (127.0.0.9) - FTP STOR failed: 550', `a failed write is logged and reported, never tried again: ${failing.lines.join(' | ')}`);

  const confirmed = fakeHost(false);
  const r3 = await throughWriteGate(req, { confirmed: true }, confirmed, async () => 'ok');
  check(r3 === 'ok' && confirmed.asked.length === 0 && confirmed.lines.at(-1)?.startsWith('WRITE DONE'), 'a write confirmed already (live edit, a typed confirmation) is not asked again, still logged');
  const off = await message(throughWriteGate(req, { notAllowed: 'Uploading to robots is off' }, fakeHost(true), async () => 'x'));
  check(off === 'Uploading to robots is off', 'writes off: the reason is the error');

  // ABB: a read or a calculation gets a view of the client without its writes
  const client = new RwsClient({ host: '127.0.0.1', port: 9, user: 'u', password: 'p' });
  const view = readOnlyView(client) as unknown as Record<string, unknown>;
  const blocked = RWS_WRITE_METHODS.filter(m => { try { (view[m] as () => unknown)(); return false; } catch (e) { return /not available to a read/.test(e instanceof Error ? e.message : ''); } });
  check(blocked.length === RWS_WRITE_METHODS.length && ['setMotors', 'startRapid', 'deletePath', 'startBackup', 'uploadFile'].every(m => (RWS_WRITE_METHODS as readonly string[]).includes(m)), `every write method of the read-only view throws: ${blocked.length}/${RWS_WRITE_METHODS.length}`);
  check(typeof view.signals === 'function' && typeof view.poseFromJoints === 'function' && view.requests === 0, 'reads and calculations are still there');
}
