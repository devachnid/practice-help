import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildIn, makeWorkCopy, removeWork } from './helpers/temp-build';

// Finding I1: Astro's content cache stores each page's draft flag as the schema left it, and the schema
// clears the flag when SHOW_DRAFTS=1. A drafts build followed by a production build in the same folder must
// still leave every draft out. starlight-links-validator happens to clear the cache on every build, which
// hid this, so the copy here runs without the validator: the per-mode cache folder alone must do it.
let work: string | undefined;

beforeAll(() => {
  work = makeWorkCopy('draft-cache');
  const config = path.join(work, 'astro.config.mjs');
  const text = fs.readFileSync(config, 'utf8');
  expect(text).toMatch(/plugins: \[starlightLinksValidator\(.*\)\],/);
  fs.writeFileSync(config, text.replace(/plugins: \[starlightLinksValidator\(.*\)\],/, 'plugins: [],'));
}, 60_000);

afterAll(() => removeWork(work));

const built = (slug: string) => fs.existsSync(path.join(work!, 'dist', slug, 'index.html'));

describe('a drafts build, then a production build, in the same folder', () => {
  it('builds the draft with drafts shown', () => {
    const { ok, output } = buildIn(work!, { SHOW_DRAFTS: '1' });
    expect(ok, output).toBe(true);
    expect(built('_fixtures/draft-task')).toBe(true);
  }, 120_000);

  it('then leaves the draft out of the production build', () => {
    const { ok, output } = buildIn(work!);
    expect(ok, output).toBe(true);
    expect(built('_fixtures/published-task')).toBe(true);
    expect(built('_fixtures/draft-task')).toBe(false);
    expect(built('review-status')).toBe(false);
  }, 120_000);
});
