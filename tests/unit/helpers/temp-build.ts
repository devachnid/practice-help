import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const root = path.resolve(__dirname, '../../..');

/**
 * Makes a throwaway copy of the project inside the repo (so node_modules resolves) and returns its path.
 * By default the copy holds only the test fixtures: src minus real content pages and real captures, so the
 * harness stays fast and does not depend on whatever pages and captures later tasks add. With
 * `{ content: true }` it holds the real pages and captures too (for tests that approve a real page).
 */
export function makeWorkCopy(prefix: string, { content = false }: { content?: boolean } = {}): string {
  const work = fs.mkdtempSync(path.join(root, `.tmp-${prefix}-`));
  for (const f of ['astro.config.mjs', 'package.json', 'tsconfig.json']) fs.copyFileSync(path.join(root, f), path.join(work, f));
  fs.cpSync(path.join(root, 'integrations'), path.join(work, 'integrations'), { recursive: true });
  const under = (p: string, dir: string) => p === dir || p.startsWith(dir + path.sep);
  const docs = path.join(root, 'src/content/docs');
  const captures = path.join(root, 'src/assets/captures');
  fs.cpSync(path.join(root, 'src'), path.join(work, 'src'), {
    recursive: true,
    filter: (src) => {
      if (content) return true;
      for (const dir of [docs, captures]) {
        if (under(src, dir) && src !== dir && !under(src, path.join(dir, '_fixtures'))) return false;
      }
      return true;
    },
  });
  return work;
}

/**
 * The environment for a build in a copy: this process's, minus what vitest adds. Vitest sets NODE_ENV=test,
 * and a build that inherits it is not a production build (Starlight then builds draft pages).
 */
function buildEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (key === 'NODE_ENV' || key === 'MODE' || key.startsWith('VITEST')) delete env[key];
  return env;
}

/** Builds the copy. Defaults: the fixture pages on, drafts off (as the production build, plus fixtures). */
export function buildIn(work: string, env: Record<string, string> = {}): { ok: boolean; output: string } {
  try {
    const out = execFileSync('npx', ['astro', 'build'], {
      cwd: work,
      env: { ...buildEnv(), FIXTURES: '1', SHOW_DRAFTS: '', ...env },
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
