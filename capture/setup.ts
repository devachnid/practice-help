import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ANCHOR_FILE, APP_NAMES, APPS_JSON, CAPTURE_DIR, CAPTURE_NOW, SNAPSHOT_DIR, WORK_DIR,
  manage, paths, readPins, startApp, stopApp,
} from './apps';

const repin = process.argv.includes('--repin');
const EMAIL_BASE = 'staff@example.org';

function run(cmd: string, args: string[], cwd?: string, env?: NodeJS.ProcessEnv): string {
  const r = spawnSync(cmd, args, { cwd, env: env ?? process.env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} failed (${r.status}):\n${r.stdout}\n${r.stderr}`);
  }
  return r.stdout.trim();
}
const log = (m: string) => console.log(`\n== ${m}`);

function manageOk(app: string, args: string[], extra: NodeJS.ProcessEnv = {}): string {
  const r = manage(app, args, extra);
  if (r.status !== 0) throw new Error(`${app}: manage.py ${args.join(' ')} failed (${r.status}):\n${r.stdout}\n${r.stderr}`);
  return r.stdout.trim();
}

/** manage.py shell prints an import banner first; the answer is the last line. */
const lastLine = (out: string) => out.trim().split('\n').pop()!.trim();

function checkout(app: string, pins: ReturnType<typeof readPins>) {
  const p = paths(app);
  if (!existsSync(join(p.checkout, '.git'))) run('git', ['clone', '-q', pins[app].repo, p.checkout]);
  if (repin) {
    run('git', ['fetch', '-q', 'origin', 'main'], p.checkout);
    pins[app].commit = run('git', ['rev-parse', 'origin/main'], p.checkout);
  }
  const have = spawnSync('git', ['cat-file', '-e', `${pins[app].commit}^{commit}`], { cwd: p.checkout });
  if (have.status !== 0) run('git', ['fetch', '-q', 'origin', pins[app].commit], p.checkout);
  run('git', ['checkout', '-q', '--detach', pins[app].commit], p.checkout);
  console.log(`${app} at ${pins[app].commit.slice(0, 7)}`);
}

function venv(app: string) {
  const p = paths(app);
  if (!existsSync(p.python)) run('python3', ['-m', 'venv', p.venv]);
  run(p.python, ['-m', 'pip', 'install', '-q', '--disable-pip-version-check', '-r', join(p.checkout, 'requirements.txt'), 'time-machine']);
}

function writeEnv(app: string, token: string, port: number) {
  const p = paths(app);
  const lines = [
    'DEBUG=1',
    `DB_PATH=${p.db}`,
    `MEDIA_ROOT=${p.media}`,
    `CAPTURE_NOW=${CAPTURE_NOW}`,
    `CAPTURE_ANCHOR_FILE=${ANCHOR_FILE}`,
    `PYTHONPATH=${join(CAPTURE_DIR, 'timeshim')}`,
    'PYTHONDONTWRITEBYTECODE=1',
  ];
  if (app === 'practice-hr') lines.push(`HR_API_TOKENS=${token}`);
  else lines.push(`PRACTICE_HR_URL=http://127.0.0.1:${port}`, `HR_API_TOKEN=${token}`);
  writeFileSync(p.env, lines.join('\n') + '\n');
}

async function main() {
  mkdirSync(WORK_DIR, { recursive: true });
  const pins = readPins();
  for (const app of APP_NAMES) await stopApp(app);
  rmSync(ANCHOR_FILE, { force: true });

  log('Checkouts');
  for (const app of APP_NAMES) checkout(app, pins);
  if (repin) {
    writeFileSync(APPS_JSON, JSON.stringify(pins, null, 2) + '\n');
    console.log('apps.json rewritten');
  }

  log('Virtualenvs and requirements');
  for (const app of APP_NAMES) venv(app);

  log('Environment files');
  const token = randomBytes(24).toString('hex');
  writeEnv('practice-hr', token, pins['practice-hr'].port);
  writeEnv('shift-central', token, pins['practice-hr'].port);
  for (const app of APP_NAMES) {
    const p = paths(app);
    for (const s of ['', '-wal', '-shm']) rmSync(p.db + s, { force: true });
    rmSync(p.media, { recursive: true, force: true });
    mkdirSync(p.media, { recursive: true });
  }

  log('Practice HR: migrate, seed, HR admins');
  manageOk('practice-hr', ['migrate', '--noinput']);
  const hrSeed = manageOk('practice-hr', ['seed_demo', '--email-base', EMAIL_BASE, '--yes-this-is-staging']);
  console.log(hrSeed);
  manageOk('practice-hr', ['shell', '-c', [
    'from accounts.models import User',
    'users = list(User.objects.filter(email__in=["staff+morgan.ellis@example.org", "staff+jo.whitaker@example.org"]))',
    'assert len(users) == 2, users',
    'for u in users:',
    '    u.is_hr_admin = True',
    '    u.save()',
  ].join('\n')]);

  log('Shift Central: migrate, hr_sync from the local Practice HR, seed');
  manageOk('shift-central', ['migrate', '--noinput']);
  await startApp('practice-hr');
  try {
    console.log(manageOk('shift-central', ['hr_sync']));
  } finally {
    await stopApp('practice-hr');
  }
  const scSeed = manageOk('shift-central', ['seed_demo', '--email-base', EMAIL_BASE, '--yes-this-is-staging']);
  console.log(scSeed);

  log('Snapshot');
  rmSync(SNAPSHOT_DIR, { recursive: true, force: true });
  mkdirSync(SNAPSHOT_DIR, { recursive: true });
  for (const app of APP_NAMES) {
    const p = paths(app);
    cpSync(p.db, join(SNAPSHOT_DIR, `${app}.sqlite3`));
    cpSync(p.media, join(SNAPSHOT_DIR, `${app}-media`), { recursive: true });
  }

  log('Summary');
  const people = lastLine(manageOk('shift-central', ['shell', '-c', 'from people.models import Person; print(Person.objects.count())']));
  const employees = lastLine(manageOk('practice-hr', ['shell', '-c', 'from people.models import Employee; print(Employee.objects.count())']));
  const today = lastLine(manageOk('shift-central', ['shell', '-c', 'from django.utils import timezone; print(timezone.localdate())']));
  console.log(`Practice HR employees: ${employees}`);
  console.log(`Shift Central people: ${people}`);
  console.log(`Clock date: ${today}`);
  if (people !== '19') throw new Error(`Expected 19 people in Shift Central, found ${people}`);
  console.log('capture:setup done');
}

main().catch(async (e) => {
  console.error(e.message ?? e);
  for (const app of APP_NAMES) await stopApp(app);
  process.exit(1);
});
