import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildIn, makeWorkCopy, removeWork } from './helpers/temp-build';

// Review focus 1: a published page that links to a draft page must fail the default build.
// The build runs in a throwaway copy inside the repo (so node_modules resolves) and never touches src/.
let work: string | undefined;

beforeAll(() => {
  work = makeWorkCopy('links');
}, 60_000);

afterAll(() => removeWork(work));

describe('link validation in the default build', () => {
  it('passes when no published page links to a draft', () => {
    expect(buildIn(work!).ok).toBe(true);
  }, 120_000);

  it('fails, naming the link, when a published page links to a draft', () => {
    fs.appendFileSync(path.join(work!, 'src/content/docs/_fixtures/published-task.mdx'), '\nSee [the draft](/_fixtures/draft-task/).\n');
    const { ok, output } = buildIn(work!);
    expect(ok).toBe(false);
    expect(output).toContain('/_fixtures/draft-task/');
    expect(output).toContain('invalid link');
  }, 120_000);
});
