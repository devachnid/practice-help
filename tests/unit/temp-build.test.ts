import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { makeWorkCopy, removeWork } from './helpers/temp-build';

let work: string | undefined;
afterAll(() => removeWork(work));

describe('makeWorkCopy', () => {
  it('holds only fixture content and fixture captures', () => {
    work = makeWorkCopy('helper');
    expect(fs.readdirSync(path.join(work, 'src/content/docs'))).toEqual(['_fixtures']);
    expect(fs.readdirSync(path.join(work, 'src/assets/captures'))).toEqual(['_fixtures']);
  }, 60_000);
});
