/* ftpFanuc.test.ts - RUKUS Robotic Extensions
 * The FTP client against a stand-in FANUC FTP server on 127.0.0.1 that keeps the data connection open.
 * Created 2026-12-10 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - LIST *.TP
 *          2026-12-10 Samuel Martinez - transfers end on the 226 (RUKUS D-180); line breaks in commands are refused
 * Known issues: none
 *
 * A FANUC controller says 226 on the control connection and leaves the data connection open for
 * about a minute. The client used to wait for that close, so a listing or a read ran into the
 * 30 s data timeout. Each case here must finish in well under 3 s with every byte.
 * Wired in by test/run.ts: `run(check)`.
 */
import * as net from 'node:net';
import { FtpClient } from '@core/live/ftp';

type Check = (cond: unknown, msg: string) => void;

/** What the stand-in does for one file: its bytes, what SIZE says (undefined: 502) and whether the 226 comes before the data. */
interface StandInFile { body: Buffer; size?: number; replyFirst?: boolean }

interface StandIn { port: number; commands: string[]; held: net.Socket[]; close(): Promise<void> }

/** a passive-only FTP server that answers 226 after the data and never closes the data connection itself */
function startStandIn(files: Record<string, StandInFile>, listing: string): Promise<StandIn> {
  const commands: string[] = [];
  const held: net.Socket[] = [];
  const server = net.createServer(sock => {
    let data: Promise<net.Socket> | undefined;
    const send = (s: string) => sock.write(s + '\r\n');
    const sendOver = (payload: Buffer, replyFirst?: boolean) => {
      const d = data; data = undefined;
      if (!d) { send('425 Use PASV first'); return; }
      send('150 Opening data connection');
      void d.then(conn => {
        held.push(conn);
        if (replyFirst) { send('226 Transfer complete'); setTimeout(() => conn.write(payload), 100); return; }
        conn.write(payload, () => send('226 Transfer complete'));   // and the data connection stays open
      });
    };
    send('220 stand-in FANUC FTP');
    let buffer = '';
    sock.on('data', chunk => {
      buffer += chunk.toString('latin1');
      for (let i = buffer.indexOf('\r\n'); i >= 0; i = buffer.indexOf('\r\n')) {
        const line = buffer.slice(0, i); buffer = buffer.slice(i + 2);
        commands.push(line);
        const [verb, ...rest] = line.split(' '); const arg = rest.join(' ').toUpperCase();
        switch (verb.toUpperCase()) {
          case 'USER': send('331 Password required'); break;
          case 'PASS': send('230 Logged in'); break;
          case 'TYPE': send('200 Type set'); break;
          case 'CWD': send('250 CWD ok'); break;
          case 'NOOP': send('200 NOOP ok'); break;
          case 'PASV': {
            const ds = net.createServer();
            data = new Promise(resolve => ds.once('connection', c => { ds.close(); resolve(c); }));
            ds.listen(0, '127.0.0.1', () => { const p = (ds.address() as net.AddressInfo).port; send(`227 Entering Passive Mode (127,0,0,1,${p >> 8},${p & 255})`); });
            break;
          }
          case 'LIST': sendOver(Buffer.from(listing, 'latin1')); break;
          case 'SIZE': { const f = files[arg]; if (f?.size !== undefined) send(`213 ${f.size}`); else send('502 SIZE not implemented'); break; }
          case 'RETR': { const f = files[arg]; if (f) sendOver(f.body, f.replyFirst); else send('550 File not found'); break; }
          case 'QUIT': send('221 Bye'); sock.end(); break;
          default: send('502 Command not implemented');
        }
      }
    });
    sock.on('error', () => { /* the client closing first is fine */ });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({
    port: (server.address() as net.AddressInfo).port, commands, held,
    close: () => new Promise<void>(r => { for (const h of held) h.destroy(); server.close(() => r()); }),
  })));
}

async function timed<T>(fn: () => Promise<T>): Promise<{ value?: T; error?: string; ms: number }> {
  const started = Date.now();
  try { return { value: await fn(), ms: Date.now() - started }; }
  catch (e) { return { error: e instanceof Error ? e.message : String(e), ms: Date.now() - started }; }
}

export async function run(check: Check): Promise<void> {
  const program = Buffer.from('/PROG  MAIN\n/MN\n   1:  J P[1] 100% FINE ;\n/END\n'.repeat(200), 'latin1');
  const listing = ['-rw-r--r-- 1 robot robot 0 Jan 01 00:00 MAIN.TP', '-rw-r--r-- 1 robot robot 0 Jan 01 00:00 PNS0001.TP', ''].join('\r\n');
  const server = await startStandIn({
    'MAIN.LS': { body: program, size: program.length },
    'NOSIZE.LS': { body: program },
    'EARLY.LS': { body: program, replyFirst: true },
    'SHORT.LS': { body: program.subarray(0, 100), size: 500 },
  }, listing);
  const client = new FtpClient({ host: '127.0.0.1', port: server.port, user: 'anonymous', password: '' });
  try {
    await client.connect();
    await client.cwd('MD:');

    const listed = await timed(() => client.list());
    check(!listed.error && listed.ms < 3000 && listed.value?.length === 2, `LIST ends on the 226 while the data connection stays open: ${listed.value?.length ?? listed.error} entries in ${listed.ms} ms`);

    const programs = await timed(() => client.list('*.TP'));
    check(!programs.error && server.commands.includes('LIST *.TP'), `a program listing asks LIST *.TP (real sizes on a FANUC): ${programs.error ?? server.commands.filter(c => c.startsWith('LIST')).join(', ')}`);

    const sized = await timed(() => client.retrieveSized('MAIN.LS'));
    check(!sized.error && sized.ms < 3000 && sized.value?.equals(program), `RETR with SIZE ends at the length, every byte: ${sized.value?.length ?? sized.error} of ${program.length} in ${sized.ms} ms`);

    const unsized = await timed(() => client.retrieveSized('NOSIZE.LS'));
    check(!unsized.error && unsized.ms < 3000 && unsized.value?.equals(program), `RETR without SIZE ends on the 226 and a drain, every byte: ${unsized.value?.length ?? unsized.error} in ${unsized.ms} ms`);

    const early = await timed(() => client.retrieveSized('EARLY.LS'));
    check(!early.error && early.ms < 3000 && early.value?.equals(program), `bytes that arrive after the 226 are still taken: ${early.value?.length ?? early.error} in ${early.ms} ms`);

    const short = await timed(() => client.retrieveSized('SHORT.LS'));
    check(!!short.error && /incomplete: 100 of 500/.test(short.error), `a read short of its SIZE is an error, not a file: ${short.error ?? short.value?.length}`);

    const many: string[] = [];
    await client.retrieveMany(['MAIN.LS', 'NOSIZE.LS'], (name, r) => many.push(`${name}:${'data' in r ? r.data.length : r.error}`), () => false, new Map([['MAIN.LS', program.length]]));
    check(many.join(',') === `MAIN.LS:${program.length},NOSIZE.LS:${program.length}`, `mget over one session, the listing's size spares the SIZE: ${many.join(',')}`);
    check(server.commands.filter(c => c === 'SIZE MAIN.LS').length === 1, `no SIZE for a file the listing sized: ${server.commands.filter(c => c.startsWith('SIZE')).join(', ')}`);

    // the reply stream is still in step: the next command gets its own answer
    const before = server.commands.length;
    await client.noop();
    check(server.commands.length === before + 1, 'the session is in step after the transfers');

    // ---- a line break in a name is refused, nothing is sent ----
    const sent = server.commands.length;
    const injected = await timed(() => client.retrieve('MAIN.LS\r\nDELE MAIN.TP'));
    const removed = await timed(() => client.delete('X.TP\nDELE MAIN.TP'));
    check(!!injected.error && !!removed.error && /line break/.test(injected.error) && server.commands.length === sent && !server.commands.some(c => /^DELE/i.test(c)),
      `a CR/LF in a command is refused and no DELE reaches the controller: ${injected.error} / ${removed.error}; sent ${server.commands.slice(sent).join(' | ')}`);
    const badPattern = await timed(() => client.list('*.TP\r\nDELE MAIN.TP'));
    check(!!badPattern.error && !server.commands.some(c => /^DELE/i.test(c)), `a LIST pattern with a line break is refused: ${badPattern.error}`);
  } finally {
    await client.quit();
    await server.close();
  }
}
