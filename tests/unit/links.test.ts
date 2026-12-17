import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Review focus 1: a published page that links to a draft page must fail the default build.
// The build runs in a throwaway copy inside the repo (so node_modules resolves) and never touches src/.
const root = path.resolve(__dirname, '../..');
let work: string;

function build(): { ok: boolean; output: string } {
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

beforeAll(() => {
  work = fs.mkdtempSync(path.join(root, '.tmp-links-'));
  for (const f of ['astro.config.mjs', 'package.json', 'tsconfig.json']) fs.copyFileSync(path.join(root, f), path.join(work, f));
  fs.cpSync(path.join(root, 'src'), path.join(work, 'src'), { recursive: true });
});

afterAll(() => fs.rmSync(work, { recursive: true, force: true }));

describe('link validation in the default build', () => {
  it('passes when no published page links to a draft', () => {
    expect(build().ok).toBe(true);
  }, 120_000);

  it('fails, naming the link, when a published page links to a draft', () => {
    fs.appendFileSync(path.join(work, 'src/content/docs/_fixtures/published-task.mdx'), '\nSee [the draft](/_fixtures/draft-task/).\n');
    const { ok, output } = build();
    expect(ok).toBe(false);
    expect(output).toContain('/_fixtures/draft-task/');
    expect(output).toContain('invalid link');
  }, 120_000);
});
