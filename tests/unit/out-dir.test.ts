import { describe, expect, it } from 'vitest';
import { chooseOutDir } from '../../integrations/out-dir.mjs';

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
