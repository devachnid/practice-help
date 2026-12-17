import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { checkPins, captureEnv, envLines, portInUse, DEAD_PROXY, type Pins } from '../../capture/apps';

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.org', ...args], { cwd, encoding: 'utf8' }).trim();

let root: string;
let workDir: string;
let appsJson: string;

function makeApp(name: string): { first: string; second: string } {
  const dir = join(workDir, name);
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q');
  writeFileSync(join(dir, 'a.txt'), '1');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'one');
  const first = git(dir, 'rev-parse', 'HEAD');
  writeFileSync(join(dir, 'a.txt'), '2');
  git(dir, 'commit', '-q', '-am', 'two');
  return { first, second: git(dir, 'rev-parse', 'HEAD') };
}

function writePins(pins: Record<string, string>) {
  const out = Object.fromEntries(Object.entries(pins).map(([k, commit], i) => [k, { repo: `https://example.org/${k}`, commit, port: 8322 + i }]));
  writeFileSync(appsJson, JSON.stringify(out));
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pins-'));
  workDir = join(root, '.work');
  appsJson = join(root, 'apps.json');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('checkPins', () => {
  it('throws naming both short shas when a checkout differs from its pin', () => {
    const hr = makeApp('practice-hr');
    const sc = makeApp('shift-central');
    writePins({ 'practice-hr': hr.first, 'shift-central': sc.second });
    expect(() => checkPins({ appsJson, workDir })).toThrowError(
      `practice-hr is at ${hr.second.slice(0, 7)}, apps.json pins ${hr.first.slice(0, 7)}: run capture:setup`,
    );
  });

  it('does not throw when every checkout matches its pin', () => {
    const hr = makeApp('practice-hr');
    const sc = makeApp('shift-central');
    writePins({ 'practice-hr': hr.second, 'shift-central': sc.second });
    expect(() => checkPins({ appsJson, workDir })).not.toThrow();
  });

  it('throws when a checkout is missing', () => {
    const hr = makeApp('practice-hr');
    writePins({ 'practice-hr': hr.second, 'shift-central': hr.second });
    expect(() => checkPins({ appsJson, workDir })).toThrowError(/shift-central.*run capture:setup/);
  });
});

describe('captureEnv', () => {
  it('blanks mail and push settings even when the shell sets them', () => {
    const env = captureEnv(
      { PATH: '/bin', EMAIL_HOST: 'smtp.real', EMAIL_HOST_USER: 'u', EMAIL_HOST_PASSWORD: 'p', EMAIL_PORT: '25', VAPID_PRIVATE_KEY_FILE: '/k', VAPID_PUBLIC_KEY: 'x', VAPID_SUBJECT: 'mailto:a' },
      { DEBUG: '1' },
    );
    expect(env.EMAIL_HOST).toBe('');
    expect(env.EMAIL_HOST_USER).toBe('');
    expect(env.EMAIL_HOST_PASSWORD).toBe('');
    expect(env.EMAIL_PORT).toBeUndefined();
    expect(env.VAPID_PRIVATE_KEY_FILE).toBe('');
    expect(env.VAPID_PUBLIC_KEY).toBe('');
    expect(env.VAPID_SUBJECT).toBe('');
    expect(env.DEBUG).toBe('1');
    expect(env.PATH).toBe('/bin');
  });

  it('blanks mail and push settings even when the app env file sets them (finding I6)', () => {
    const env = captureEnv(
      { PATH: '/bin' },
      {
        DEBUG: '1',
        EMAIL_HOST: 'smtp.real',
        EMAIL_HOST_PASSWORD: 'p',
        EMAIL_PORT: '587',
        DEFAULT_FROM_EMAIL: 'a@b',
        VAPID_PRIVATE_KEY_FILE: '/keys/vapid.pem',
        VAPID_PUBLIC_KEY: 'BExample',
        VAPID_SUBJECT: 'mailto:a@b',
        VAPID_EXTRA: 'x',
      },
    );
    expect(env.EMAIL_HOST).toBe('');
    expect(env.EMAIL_HOST_PASSWORD).toBe('');
    expect(env.EMAIL_PORT).toBeUndefined();
    expect(env.DEFAULT_FROM_EMAIL).toBeUndefined();
    expect(env.VAPID_PRIVATE_KEY_FILE).toBe('');
    expect(env.VAPID_PUBLIC_KEY).toBe('');
    expect(env.VAPID_SUBJECT).toBe('');
    expect(env.VAPID_EXTRA).toBe('');
    expect(env.DEBUG).toBe('1');
  });

  const proxies = (env: NodeJS.ProcessEnv) =>
    Object.fromEntries(Object.entries(env).filter(([k]) => /_proxy$/i.test(k)));
  const DEAD = {
    HTTP_PROXY: DEAD_PROXY, HTTPS_PROXY: DEAD_PROXY, ALL_PROXY: DEAD_PROXY, NO_PROXY: '127.0.0.1,localhost',
  };

  it('drops every proxy the shell sets, whatever its case, leaving only the dead proxy', () => {
    const env = captureEnv(
      { PATH: '/bin', https_proxy: 'http://real:3128', HTTPS_PROXY: 'http://real:3128', http_proxy: 'x', no_proxy: '*', NO_PROXY: '*', ALL_PROXY: 'x' },
      { HTTPS_PROXY: DEAD_PROXY, NO_PROXY: '127.0.0.1,localhost' },
    );
    expect(proxies(env)).toEqual(DEAD);
  });

  it('sets the dead proxy even when the env file has no proxy lines (an older setup run)', () => {
    const env = captureEnv({ PATH: '/bin', HTTPS_PROXY: 'http://real:3128' }, { DEBUG: '1' });
    expect(proxies(env)).toEqual(DEAD);
    expect(env.DEBUG).toBe('1');
  });

  it('ignores a proxy in the env file, so the dead proxy cannot be overridden', () => {
    const env = captureEnv({ PATH: '/bin' }, { https_proxy: 'http://real:3128', NO_PROXY: '*' });
    expect(proxies(env)).toEqual(DEAD);
  });

  it('still lets 127.0.0.1 and localhost through, for sync and sign-in between the apps', () => {
    const noProxy = captureEnv({}, {}).NO_PROXY!.split(',');
    expect(noProxy).toEqual(expect.arrayContaining(['127.0.0.1', 'localhost']));
  });
});

describe('envLines', () => {
  const pins: Pins = {
    'practice-hr': { repo: 'https://example.org/hr', commit: 'a', port: 9001 },
    'shift-central': { repo: 'https://example.org/sc', commit: 'b', port: 9002 },
  };
  const asEnv = (lines: string[]) => Object.fromEntries(lines.map((l) => l.split(/=(.*)/s).slice(0, 2)));

  it('holds leave in Shift Central: Practice HR gets SHIFT_CENTRAL_URL on Shift Central\'s port', () => {
    const env = asEnv(envLines('practice-hr', 'tok', pins, '/w'));
    expect(env.SHIFT_CENTRAL_URL).toBe('http://127.0.0.1:9002');
    expect(env.HR_API_TOKENS).toBe('tok');
    expect(env.DEBUG).toBe('1');
    expect(env.DB_PATH).toBe('/w/practice-hr.sqlite3');
    expect(env.PRACTICE_HR_URL).toBeUndefined();
  });

  // Practice HR's register lookups fetch the real GMC, NMC and GPhC pages and the
  // app has no fixture switch: in a capture they must fail before leaving the machine.
  it.each(['practice-hr', 'shift-central'] as const)('sends %s\'s outside requests to a proxy that is not there', (app) => {
    const env = asEnv(envLines(app, 'tok', pins, '/w'));
    expect(DEAD_PROXY).toBe('http://127.0.0.1:9');
    expect(env.HTTP_PROXY).toBe(DEAD_PROXY);
    expect(env.HTTPS_PROXY).toBe(DEAD_PROXY);
    expect(env.NO_PROXY).toBe('127.0.0.1,localhost');
  });

  it('points Shift Central at Practice HR with the same token', () => {
    const env = asEnv(envLines('shift-central', 'tok', pins, '/w'));
    expect(env.PRACTICE_HR_URL).toBe('http://127.0.0.1:9001');
    expect(env.HR_API_TOKEN).toBe('tok');
    expect(env.SHIFT_CENTRAL_URL).toBeUndefined();
    expect(env.CAPTURE_ANCHOR_FILE).toBe('/w/clock.anchor');
  });
});

describe('portInUse', () => {
  it('sees a listener and a free port', async () => {
    const server = createServer().listen(0, '127.0.0.1');
    await new Promise((r) => server.once('listening', r));
    const { port } = server.address() as { port: number };
    expect(await portInUse(port)).toBe(true);
    await new Promise((r) => server.close(r));
    expect(await portInUse(port)).toBe(false);
  });
});
