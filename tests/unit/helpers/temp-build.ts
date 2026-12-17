import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const root = path.resolve(__dirname, '../../..');

/**
 * Makes a throwaway copy of the project inside the repo (so node_modules resolves) and returns its path.
 * Only what a fixture build needs is copied: src minus the committed captures, except the _fixtures ones.
 */
export function makeWorkCopy(prefix: string): string {
  const work = fs.mkdtempSync(path.join(root, `.tmp-${prefix}-`));
  for (const f of ['astro.config.mjs', 'package.json', 'tsconfig.json']) fs.copyFileSync(path.join(root, f), path.join(work, f));
  const captures = path.join(root, 'src/assets/captures');
  fs.cpSync(path.join(root, 'src'), path.join(work, 'src'), {
    recursive: true,
    filter: (src) => !(src.startsWith(captures) && src !== captures && !(src + path.sep).startsWith(path.join(captures, '_fixtures') + path.sep)),
  });
  return work;
}

export function buildIn(work: string): { ok: boolean; output: string } {
  try {
    const out = execFileSync('npx', ['astro', 'build'], {
      cwd: work,
      env: { ...process.env, FIXTURES: '1', SHOW_DRAFTS: '' },
      encoding: 'utf8',
      stdio: 'pipe',
    });
    return { ok: true, output: out };
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string };
    return { ok: false, output: `${err.stdout ?? ''}${err.stderr ?? ''}` };
  }
}

export function removeWork(work: string | undefined): void {
  if (work) fs.rmSync(work, { recursive: true, force: true });
}
