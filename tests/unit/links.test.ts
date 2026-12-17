import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildIn, makeWorkCopy, removeWork } from './helpers/temp-build';

// Review focus 1 and finding C1. A published page may link to a draft: in the production build the link
// becomes plain text (and a "Related …" item that was only that link is dropped), while the drafts build
// keeps it. A link to a page that does not exist at all still fails the build. The builds run in a
// throwaway copy inside the repo (so node_modules resolves) and never touch src/.
let work: string | undefined;

const html = (dir: string, slug: string) => fs.readFileSync(path.join(work!, dir, slug, 'index.html'), 'utf8');
// The page's own content: the Markdown body, its Sources line and the footer's previous and next links.
const main = (page: string) => page.slice(page.indexOf('class="sl-markdown-content"'), page.indexOf('</main>'));

beforeAll(() => {
  work = makeWorkCopy('links');
}, 60_000);

afterAll(() => removeWork(work));

describe('links to drafts', () => {
  it('production build: the link to the draft is plain text, and its Related list goes', () => {
    const { ok, output } = buildIn(work!);
    expect(ok, output).toBe(true);
    const page = main(html('dist', '_fixtures/published-task'));
    expect(page).not.toContain('href="/_fixtures/draft-task/"');
    expect(page).toContain('It names the draft task and <a href="/_fixtures/components/">the components page</a>.');
    // "Related tasks" held only the draft, so the heading and list are gone; "Related rules" keeps Components.
    expect(page).not.toContain('Related tasks');
    expect(page).toContain('Related rules');
    expect(page).toContain('<a href="/_fixtures/components/">Components</a>');
    expect(page).not.toMatch(/<li>\s*Draft task\s*<\/li>/);
  }, 120_000);

  it('drafts build: the same links stay links', () => {
    const { ok, output } = buildIn(work!, { SHOW_DRAFTS: '1', OUT_DIR: 'dist-drafts' });
    expect(ok, output).toBe(true);
    const page = main(html('dist-drafts', '_fixtures/published-task'));
    expect(page).toContain('<a href="/_fixtures/draft-task/">the draft task</a>');
    expect(page).toContain('Related tasks');
    expect(page.slice(0, page.indexOf('<footer')).match(/href="\/_fixtures\/draft-task\/"/g)).toHaveLength(3);
  }, 120_000);

  it('production build without FIXTURES: links to fixture pages are text too', () => {
    fs.writeFileSync(
      path.join(work!, 'src/content/docs/roles-fixture-link.mdx'),
      '---\ntitle: Links to a fixture\ndescription: Test.\n---\n\nSee [the published fixture](/_fixtures/published-task/).\n',
    );
    const { ok, output } = buildIn(work!, { FIXTURES: '' });
    expect(ok, output).toBe(true);
    expect(main(html('dist', 'roles-fixture-link'))).toContain('See the published fixture.');
    // Finding M7: no fixture page and no fixture capture in a build without FIXTURES.
    expect(fs.existsSync(path.join(work!, 'dist/_fixtures'))).toBe(false);
    expect(fs.readdirSync(path.join(work!, 'dist/_astro')).filter((n) => n.startsWith('sample.'))).toEqual([]);
    fs.rmSync(path.join(work!, 'src/content/docs/roles-fixture-link.mdx'));
  }, 120_000);

  it('still fails, naming the link, when a page links to a page that does not exist', () => {
    fs.appendFileSync(path.join(work!, 'src/content/docs/_fixtures/published-task.mdx'), '\nSee [a typo](/_fixtures/draft-tsak/).\n');
    const { ok, output } = buildIn(work!);
    expect(ok).toBe(false);
    expect(output).toContain('/_fixtures/draft-tsak/');
    expect(output).toContain('invalid link');
  }, 120_000);
});
