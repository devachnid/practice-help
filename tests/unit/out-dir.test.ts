import { describe, expect, it } from 'vitest';
import { chooseCacheDir, chooseOutDir } from '../../integrations/out-dir.mjs';

describe('chooseOutDir', () => {
  it('writes to dist by default', () => {
    expect(chooseOutDir({})).toBe('./dist');
  });
  it('writes to dist when SHOW_DRAFTS=1 (Vercel review project)', () => {
    expect(chooseOutDir({ SHOW_DRAFTS: '1' })).toBe('./dist');
  });
  it('uses OUT_DIR when the local test script sets it', () => {
    expect(chooseOutDir({ SHOW_DRAFTS: '1', OUT_DIR: 'dist-drafts' })).toBe('./dist-drafts');
  });
});

describe('chooseCacheDir', () => {
  it('gives each mode its own cache, so a drafts build never feeds a production build', () => {
    const dirs = [{}, { SHOW_DRAFTS: '1' }, { FIXTURES: '1' }, { SHOW_DRAFTS: '1', FIXTURES: '1' }].map((env) => chooseCacheDir(env));
    expect(new Set(dirs).size).toBe(4);
    expect(chooseCacheDir({})).toBe('./node_modules/.astro/live/');
    expect(chooseCacheDir({ SHOW_DRAFTS: '1' })).toBe('./node_modules/.astro/drafts/');
  });
});
