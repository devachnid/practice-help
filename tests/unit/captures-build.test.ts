import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildIn, makeWorkCopy, removeWork } from './helpers/temp-build';

// Review focus 2: naming a capture that does not exist must fail the build with the name.
let work: string | undefined;

beforeAll(() => {
  work = makeWorkCopy('captures');
}, 60_000);

afterAll(() => removeWork(work));

const page = (body: string) =>
  `---\ntitle: Missing capture\ndescription: Test fixture.\n---\n\nimport Shot from '../../../components/Shot.astro';\nimport Clip from '../../../components/Clip.astro';\n\n${body}\n`;

describe('missing captures', () => {
  it('fails the build, naming a missing Shot', () => {
    fs.writeFileSync(path.join(work!, 'src/content/docs/_fixtures/missing-shot.mdx'), page('<Shot src="nope/missing" alt="x" />'));
    const { ok, output } = buildIn(work!);
    expect(ok).toBe(false);
    expect(output).toContain('No capture named nope/missing');
  }, 120_000);

  it('fails the build, naming a missing Clip', () => {
    fs.rmSync(path.join(work!, 'src/content/docs/_fixtures/missing-shot.mdx'));
    fs.writeFileSync(path.join(work!, 'src/content/docs/_fixtures/missing-clip.mdx'), page('<Clip src="nope/gone" caption="x" />'));
    const { ok, output } = buildIn(work!);
    expect(ok).toBe(false);
    expect(output).toContain('No capture named nope/gone');
  }, 120_000);
});
