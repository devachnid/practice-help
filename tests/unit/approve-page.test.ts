import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildIn, makeWorkCopy, removeWork } from './helpers/temp-build';

// Finding C1: approving one real page, whose links mostly point at drafts, must not fail the production
// build. This approves two pages in a throwaway copy of the real content (never in src/) and builds it as
// Vercel's production project does: no SHOW_DRAFTS, no FIXTURES.
let work: string | undefined;

// The copy is set to a known state whatever has been approved for real: these two pages approved,
// and the pages the assertions treat as drafts made drafts again.
const REVIEWED_LINE = /\nreviewed: [^\n]*\n/;
function approve(slug: string) {
  const file = path.join(work!, 'src/content/docs', `${slug}.mdx`);
  const text = fs.readFileSync(file, 'utf8');
  if (REVIEWED_LINE.test(text)) return;
  expect(text).toContain('\ndraft: true\n');
  fs.writeFileSync(file, text.replace('\ndraft: true\n', '\nreviewed: 2027-03-10, Test Approver\n'));
}
function makeDraft(slug: string) {
  const file = path.join(work!, 'src/content/docs', `${slug}.mdx`);
  const text = fs.readFileSync(file, 'utf8');
  if (text.includes('\ndraft: true\n')) return;
  expect(text).toMatch(REVIEWED_LINE);
  fs.writeFileSync(file, text.replace(REVIEWED_LINE, '\ndraft: true\n'));
}

// The page's own content: the Markdown body, its Sources line and the footer's previous and next links.
const main = (slug: string) => {
  const page = fs.readFileSync(path.join(work!, 'dist', slug, 'index.html'), 'utf8');
  return page.slice(page.indexOf('class="sl-markdown-content"'), page.indexOf('</main>'));
};

beforeAll(() => {
  work = makeWorkCopy('approve', { content: true });
  approve('how-to/leave/request-leave');
  approve('rules/leave-in-hours');
  for (const slug of [
    'how-to/leave/cancel-or-change-leave',
    'how-to/leave/read-your-leave-statement',
    'how-to/leave/check-your-sick-pay',
    'rules/the-leave-statement',
    'rules/bank-holidays',
    'rules/carry-over-and-toil',
    'how-to/shifts/see-your-shifts',
  ]) makeDraft(slug);
}, 120_000);

afterAll(() => removeWork(work));

describe('approving a page that links to drafts', () => {
  it('builds for production, with links to drafts as plain text', () => {
    const { ok, output } = buildIn(work!, { FIXTURES: '' });
    expect(ok, output).toBe(true);
    const built = fs.readdirSync(path.join(work!, 'dist/how-to/leave'));
    expect(built).toEqual(['request-leave']);

    const page = main('how-to/leave/request-leave');
    // The approved rules page stays a link; the three draft rules leave the Related rules list.
    expect(page).toContain('<a href="/rules/leave-in-hours/">Leave in hours</a>');
    for (const draft of ['/rules/the-leave-statement/', '/rules/bank-holidays/', '/rules/carry-over-and-toil/']) {
      expect(page).not.toContain(`href="${draft}"`);
    }
    expect(page).not.toContain('Carry-over and TOIL');
    // Finding M7: only the pictures and clips of built pages ship. No fixture or smoke-test capture, no
    // picture of a draft page, and every picture left is used by a built page.
    expect(fs.existsSync(path.join(work!, 'dist/_fixtures'))).toBe(false);
    const assets = fs.readdirSync(path.join(work!, 'dist/_astro'));
    const media = assets.filter((n) => /\.(webp|mp4|png|jpe?g)$/.test(n));
    expect(media.filter((n) => /^(sample|menu|hr-home|sc-home|see-your-shifts-1)\./.test(n))).toEqual([]);
    expect(media.some((n) => n.startsWith('request-leave-1.'))).toBe(true);
    // Every picture left is used by some built page (pages approved for real are built here too).
    const htmlFiles = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? htmlFiles(path.join(dir, e.name)) : e.name.endsWith('.html') ? [path.join(dir, e.name)] : [],
      );
    const html = htmlFiles(path.join(work!, 'dist')).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    for (const n of media) expect(html.includes(n), n).toBe(true);
    // No picture of a page that is still a draft here.
    expect(media.some((n) => n.startsWith('cancel-or-change-leave-'))).toBe(false);

    // No link in the page body points at a page the build left out.
    const hrefs = [...page.matchAll(/href="(\/[^"#]*)/g)].map((m) => m[1]);
    for (const href of hrefs.filter((h) => !h.startsWith('/_astro/'))) {
      const out = path.join(work!, 'dist', href, 'index.html');
      expect(fs.existsSync(out), href).toBe(true);
    }
  }, 300_000);

  it('builds for the review site too, where its links to drafts stay links', () => {
    const { ok, output } = buildIn(work!, { FIXTURES: '', SHOW_DRAFTS: '1', OUT_DIR: 'dist-drafts' });
    expect(ok, output).toBe(true);
    const page = fs.readFileSync(path.join(work!, 'dist-drafts/how-to/leave/request-leave/index.html'), 'utf8');
    expect(page).toContain('href="/rules/carry-over-and-toil/"');
    expect(page).not.toContain('Draft: not yet approved');
  }, 300_000);
});
