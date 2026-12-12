/* connectionHints.ts - RUKUS Robotic Extensions
 * What a connection failure means: no answer, a missing file, a refused login, the wrong Web port; and the hint shown for it.
 * Created 2026-10-04 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - a 404 for the home page at connect is the wrong Web port (RUKUS D-205)
 * Known issues: none
 */
/**
 * A network failure - nothing answered (refused, timed out, unreachable, reset) - as opposed to
 * an answer that was an error (a 404, a parse error). The first turns a robot's status red.
 */
export function isNoAnswer(e: unknown): boolean {
  const code = (e as NodeJS.ErrnoException | undefined)?.code;
  if (code && /^(ECONNREFUSED|ECONNRESET|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EHOSTDOWN|ENOTFOUND|EPIPE|ECONNABORTED)$/.test(code)) return true;
  return /\b(timed? ?out|did not answer|not answering|socket hang up)\b/i.test((e as Error | undefined)?.message ?? '');
}

/** FTP 550 / HTTP 404 while reading: the controller has no file of that name. */
export function isMissingOnRobotError(message: string): boolean {
  return /(?:RETR|SIZE) failed:\s*550\b/i.test(message) || /\bHTTP 404\b/i.test(message);
}

/** The FTP login was refused (530): the port answers, but anonymous/blank did not get in. */
export function isFtpAuthFailure(e: unknown): boolean {
  const message = (e as Error | undefined)?.message ?? String(e);
  return /FTP login failed|\b530\b/i.test(message);
}

/**
 * The likely cause of a failed robot request, in words a cell engineer can act on. Shared by
 * the robot form's Test button, Connect, and the push messages, so a robot that cannot be
 * reached says the same thing wherever it shows up. undefined when nothing specific is known.
 */
export function connectionHint(err: string, p: { useFtp: boolean }): string | undefined {
  if (err.includes('ECONNREFUSED')) return p.useFtp ? 'Port refused. Is FTP enabled on the controller (MENU → SETUP → Host Comm → FTP)?' : 'Port refused. Is the web server enabled (MENU → SETUP → Host Comm → HTTP)? Try FTP instead.';
  if (/timeout|timed out|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH/i.test(err)) return 'No answer. Check the IP, that the PC is on the robot network, and that you can ping the controller.';
  if (/ENOTFOUND|EAI_AGAIN/.test(err)) return 'Host name not found. Use the IP address.';
  if (/ECONNRESET|socket hang up|EPIPE|FTP connection closed/i.test(err)) return 'The controller dropped the connection mid-transfer - its web server may be busy or stuck. Try again, or switch the robot to FTP.';
  if (/HTTP 4\d\d/.test(err)) return 'The web server answered but refused the file. Some controllers need "HTTP Authentication" set to allow the MD: device, or use FTP.';
  if (/\b530\b|login|PASS/i.test(err)) return 'FTP login failed. Check user/password (blank user + blank password is common on FANUC).';
  if (/program is in use/i.test(err)) return 'The program is selected, running or paused on the controller. Abort it on the pendant (FCTN, ABORT ALL) or select another program, then push again.';
  if (/protection error/i.test(err)) return 'The program is write-protected on the controller (PROTECT = READ). Turn Write protect OFF on the pendant (SELECT, the program, DETAIL), then push again.';
  // 55x on an upload is the controller refusing the program; on a read it only means "no such file"
  if (/STOR failed: 55[0-3]\b/.test(err)) return 'The controller refused the file: usually the program is selected or running on the pendant, write-protected, or the controller has neither Ascii Upload (R507) nor Ascii Program Loader (R796).';
  if (/(RETR|SIZE) failed: 550\b/.test(err)) return 'The controller has no file of that name on that device.';
  return undefined;
}

/** The web server answered, but not as the robot's: its home page is not there (RUKUS D-205). */
export class WrongWebPortError extends Error {
  constructor(host: string, port: number) {
    super(`${host}:${port} answered 404 Not Found for the robot's home page, so this is probably not the robot's web server. `
      + `Open the robot's web page in a browser and put the port it opens on into the robot's Web port (httpPort), then connect again.`);
    this.name = 'WrongWebPortError';
  }
}

/**
 * What the connect probe's answer from the home page (`/`) says: a 404 is not "the controller
 * replied" but the wrong port (ROBOGUIDE's robot on 127.0.0.2:9000 asked on 80, RUKUS D-205),
 * a 5xx is a server in trouble, anything else is the web server up.
 */
export function probeAnswer(status: number, host: string, port: number): Error | undefined {
  if (status === 404) return new WrongWebPortError(host, port);
  if (status >= 500) return new Error(`HTTP ${status} from ${host}`);
  return undefined;
}
