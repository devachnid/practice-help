import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { checkPins, captureEnv, portInUse } from '../../capture/apps';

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
