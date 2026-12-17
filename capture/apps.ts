import { spawn, spawnSync } from 'node:child_process';
import { connect } from 'node:net';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, openSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const CAPTURE_DIR = join(ROOT, 'capture');
export const APPS_JSON = join(CAPTURE_DIR, 'apps.json');
export const WORK_DIR = join(CAPTURE_DIR, '.work');
export const SNAPSHOT_DIR = join(WORK_DIR, 'snapshot');
export const APP_NAMES = ['practice-hr', 'shift-central'] as const;
export type AppName = (typeof APP_NAMES)[number];
export const CAPTURE_NOW = '2027-03-03T10:00:00+00:00';

export type Pin = { repo: string; commit: string; port: number };
export type Pins = Record<string, Pin>;

export const readPins = (appsJson = APPS_JSON): Pins => JSON.parse(readFileSync(appsJson, 'utf8'));

export const paths = (app: string, workDir = WORK_DIR) => ({
  checkout: join(workDir, app),
  venv: join(workDir, `${app}.venv`),
  python: join(workDir, `${app}.venv`, 'bin', 'python'),
  env: join(workDir, `${app}.env`),
  db: join(workDir, `${app}.sqlite3`),
  media: join(workDir, `${app}-media`),
  pid: join(workDir, `${app}.pid`),
  log: join(workDir, `${app}.log`),
});
export const ANCHOR_FILE = join(WORK_DIR, 'clock.anchor');

const git = (cwd: string, ...args: string[]) =>
  spawnSync('git', args, { cwd, encoding: 'utf8' });

/** Throws when a checkout's HEAD is not the commit apps.json pins. */
export function checkPins(opts: { appsJson?: string; workDir?: string } = {}): void {
  const pins = readPins(opts.appsJson ?? APPS_JSON);
  const workDir = opts.workDir ?? WORK_DIR;
  for (const [app, pin] of Object.entries(pins)) {
    const dir = join(workDir, app);
    const head = existsSync(dir) ? git(dir, 'rev-parse', 'HEAD') : null;
    if (!head || head.status !== 0) {
      throw new Error(`${app} has no checkout at ${dir}: run capture:setup`);
    }
    const actual = head.stdout.trim();
    if (actual !== pin.commit) {
      throw new Error(`${app} is at ${actual.slice(0, 7)}, apps.json pins ${pin.commit.slice(0, 7)}: run capture:setup`);
    }
  }
}

/** No capture run may reach a host outside this machine. Practice HR's register
 *  lookups (Check now, and the nightly) fetch the real GMC, NMC and GPhC pages,
 *  and the app has no switch to read saved pages instead. So both apps get a
 *  proxy that is not there (port 9 on this machine refuses at once): any
 *  outside request fails as "could not be read" before it leaves, while the two
 *  apps still reach each other on 127.0.0.1. captureEnv drops every other
 *  proxy variable (from the shell or the env file) and sets these last, so they
 *  apply even with an env file written before they existed. */
export const DEAD_PROXY = 'http://127.0.0.1:9';
export const NO_OUTSIDE_NETWORK = [
  `HTTP_PROXY=${DEAD_PROXY}`,
  `HTTPS_PROXY=${DEAD_PROXY}`,
  `ALL_PROXY=${DEAD_PROXY}`,
  'NO_PROXY=127.0.0.1,localhost',
];

/** The env file lines capture:setup writes for an app. Both apps share the feed token.
 *  Practice HR gets SHIFT_CENTRAL_URL, as in production: leave is held in Shift Central,
 *  so Practice HR's own leave pages are switched off (DEBUG=1 silences its https check). */
export function envLines(app: AppName, token: string, pins: Pins, workDir = WORK_DIR): string[] {
  const p = paths(app, workDir);
  const lines = [
    'DEBUG=1',
    `DB_PATH=${p.db}`,
    `MEDIA_ROOT=${p.media}`,
    `CAPTURE_NOW=${CAPTURE_NOW}`,
    `CAPTURE_ANCHOR_FILE=${join(workDir, 'clock.anchor')}`,
    `PYTHONPATH=${join(CAPTURE_DIR, 'timeshim')}`,
    'PYTHONDONTWRITEBYTECODE=1',
    ...NO_OUTSIDE_NETWORK,
  ];
  if (app === 'practice-hr') {
    lines.push(`HR_API_TOKENS=${token}`, `SHIFT_CENTRAL_URL=http://127.0.0.1:${pins['shift-central'].port}`);
  } else {
    lines.push(`PRACTICE_HR_URL=http://127.0.0.1:${pins['practice-hr'].port}`, `HR_API_TOKEN=${token}`);
  }
  return lines;
}

/** KEY=VALUE lines, as capture:setup writes them. */
export function readEnvFile(file: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = /^([A-Z_][A-Z0-9_]*)=(.*)$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

/** Variables that could make an app send mail or push, blanked or removed so
 *  "nothing is ever sent" does not depend on the shell the run starts from. */
const BLANKED = ['EMAIL_HOST', 'EMAIL_HOST_USER', 'EMAIL_HOST_PASSWORD'];
const REMOVED = ['EMAIL_PORT', 'EMAIL_USE_TLS', 'DEFAULT_FROM_EMAIL'];

export function captureEnv(base: NodeJS.ProcessEnv, fileEnv: Record<string, string>): NodeJS.ProcessEnv {
  // The shell's variables, then the app's env file, then the blanks: the blanks go last, after the merge
  // (as NO_OUTSIDE_NETWORK does), so neither the shell nor a line in capture/.work/<app>.env can switch
  // mail or push back on.
  const out: NodeJS.ProcessEnv = { ...base, ...fileEnv };
  for (const k of REMOVED) delete out[k];
  // Python reads http_proxy before HTTP_PROXY: drop every proxy variable the
  // shell or the file has, so only NO_OUTSIDE_NETWORK (set last, below) applies.
  for (const k of Object.keys(out)) if (/_proxy$/i.test(k)) delete out[k];
  for (const k of Object.keys(out)) if (k.startsWith('VAPID_')) out[k] = '';
  for (const k of BLANKED) out[k] = '';
  out.VAPID_PRIVATE_KEY_FILE = '';
  out.VAPID_PUBLIC_KEY = '';
  out.VAPID_SUBJECT = '';
  for (const line of NO_OUTSIDE_NETWORK) {
    const i = line.indexOf('=');
    out[line.slice(0, i)] = line.slice(i + 1);
  }
  return out;
}

export function appEnv(app: string): NodeJS.ProcessEnv {
  const p = paths(app);
  if (!existsSync(p.env)) throw new Error(`${app} is not set up: run capture:setup`);
  return captureEnv(process.env, readEnvFile(p.env));
}

/** True when something is already listening on 127.0.0.1:<port>. */
export function portInUse(port: number, host = '127.0.0.1'): Promise<boolean> {
  return new Promise((resolve) => {
    const s = connect({ port, host });
    s.once('connect', () => { s.destroy(); resolve(true); });
    s.once('error', () => resolve(false));
  });
}

/** Runs `manage.py <args>` for an app with its capture env. */
export function manage(app: string, args: string[], extra: NodeJS.ProcessEnv = {}) {
  const p = paths(app);
  return spawnSync(p.python, ['manage.py', ...args], {
    cwd: p.checkout,
    env: { ...appEnv(app), ...extra },
    encoding: 'utf8',
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitForLogin(port: number, app: string, timeoutMs = 60_000) {
  const url = `http://127.0.0.1:${port}/accounts/login/`;
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (res.status === 200) return;
    } catch {
      /* not up yet */
    }
    await sleep(300);
  }
  throw new Error(`${app} did not answer 200 at ${url} within ${timeoutMs / 1000}s (see ${paths(app).log})`);
}

export async function startApp(app: string): Promise<void> {
  const pin = readPins()[app];
  const p = paths(app);
  await stopApp(app); // an earlier run of ours
  if (await portInUse(pin.port)) {
    throw new Error(`Port ${pin.port} is already in use by something that is not this capture's ${app}. Stop it, then try again.`);
  }
  const log = openSync(p.log, 'w');
  const child = spawn(p.python, ['manage.py', 'runserver', `127.0.0.1:${pin.port}`, '--noreload'], {
    cwd: p.checkout,
    env: appEnv(app),
    detached: true,
    stdio: ['ignore', log, log],
  });
  child.unref();
  writeFileSync(p.pid, String(child.pid));
  try {
    await waitForLogin(pin.port, app);
  } catch (e) {
    await stopApp(app);
    throw e;
  }
}

export async function stopApp(app: string): Promise<void> {
  const p = paths(app);
  if (!existsSync(p.pid)) return;
  const pid = Number(readFileSync(p.pid, 'utf8'));
  rmSync(p.pid, { force: true });
  for (const sig of ['SIGTERM', 'SIGKILL'] as const) {
    try {
      process.kill(pid, sig);
    } catch {
      return; // already gone
    }
    for (let i = 0; i < 20; i++) {
      await sleep(100);
      try {
        process.kill(pid, 0);
      } catch {
        return;
      }
    }
  }
}

/** Writes the clock anchor so every process started from now shares one clock. */
const anchorClock = () => writeFileSync(ANCHOR_FILE, String(Date.now() / 1000));

export async function startApps(): Promise<void> {
  checkPins();
  anchorClock();
  const results = await Promise.allSettled(APP_NAMES.map(startApp));
  const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (failed) {
    await stopApps();
    throw failed.reason;
  }
}

export async function stopApps(): Promise<void> {
  await Promise.all(APP_NAMES.map(stopApp));
  rmSync(ANCHOR_FILE, { force: true });
}

export async function resetApps(): Promise<void> {
  await stopApps();
  for (const app of APP_NAMES) {
    const p = paths(app);
    for (const suffix of ['', '-wal', '-shm']) rmSync(p.db + suffix, { force: true });
    cpSync(join(SNAPSHOT_DIR, `${app}.sqlite3`), p.db);
    rmSync(p.media, { recursive: true, force: true });
    const media = join(SNAPSHOT_DIR, `${app}-media`);
    if (existsSync(media)) cpSync(media, p.media, { recursive: true });
    else mkdirSync(p.media, { recursive: true });
  }
  await startApps();
}

/** Prints a session key for a persona via login.py. unlinked: a Shift Central
 *  login that names no person (the "not yet on the rota" page). */
export function sessionKey(app: string, email: string, allTeams = false, unlinked = false): string {
  const r = manage(app, ['shell', '-c', `exec(open(${JSON.stringify(join(CAPTURE_DIR, 'login.py'))}).read())`], {
    PERSONA_EMAIL: email,
    PERSONA_ALL_TEAMS: allTeams ? '1' : '0',
    PERSONA_UNLINKED: unlinked ? '1' : '0',
  });
  if (r.status !== 0) throw new Error(`login failed for ${email} on ${app}: ${r.stderr}`);
  return r.stdout.trim().split('\n').pop()!.trim();
}

/** Runs Python in an app's shell (capture env, same clock) and returns its last
 *  line of output. For capture-only set-up that no screen offers. */
export function appShell(app: AppName, code: string, env: Record<string, string> = {}): string {
  const r = manage(app, ['shell', '-c', code], env);
  if (r.status !== 0) throw new Error(`${app} shell failed: ${r.stderr}`);
  return r.stdout.trim().split('\n').pop()!.trim();
}

/** One read of Practice HR by Shift Central (`manage.py hr_sync`), as the
 *  15-minute timer does it. Both apps must be running. */
export async function runSync(): Promise<void> {
  const r = manage('shift-central', ['hr_sync']);
  if (r.status !== 0) throw new Error(`hr_sync failed: ${r.stderr || r.stdout}`);
}
