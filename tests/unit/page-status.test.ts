import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { linkSlug, pageStatus, readFrontmatter } from '../../integrations/page-status.mjs';
import { pruneUnusedMedia } from '../../integrations/prune-media.mjs';
import { reviewSections } from '../../integrations/review-status.mjs';
import { sourcesShown } from '../../src/lib/sources';

let dir: string | undefined;
afterEach(() => {
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

function docs(files: Record<string, string>) {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'page-status-'));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}

describe('readFrontmatter (finding M8)', () => {
  it('reads draft as YAML does, whatever the spacing, quoting or comments', () => {
    const root = docs({
      'a.mdx': '---\ntitle: A\ndraft:   true   # not yet\n---\n',
      'b.mdx': "---\ntitle: B\ndraft: 'true'\n---\n",
      'c.mdx': '---\ntitle: C\ndraft: false\n---\n',
      'd.mdx': '---\ntitle: D\n---\n',
    });
    expect(readFrontmatter(path.join(root, 'a.mdx')).draft).toBe(true);
    expect(readFrontmatter(path.join(root, 'b.mdx')).draft).toBe('true');
    expect(readFrontmatter(path.join(root, 'c.mdx')).draft).toBe(false);
    expect(readFrontmatter(path.join(root, 'd.mdx')).draft).toBeUndefined();
  });

  it('names the file when the YAML is broken', () => {
    const root = docs({ 'bad.mdx': '---\ntitle: [unclosed\n---\n' });
    expect(() => readFrontmatter(path.join(root, 'bad.mdx'))).toThrow(/bad\.mdx/);
  });
});

describe('pageStatus', () => {
  const files = {
    'index.mdx': '---\ntitle: Home\n---\n',
    'rules/sick-pay.mdx': '---\ntitle: Sick pay\ndraft: true\n---\n',
    'how-to/leave/request-leave.mdx': '---\ntitle: Request leave\nreviewed: 2027-03-10, A. Manager\n---\n',
    '_fixtures/draft-task.mdx': '---\ntitle: Draft task\ndraft: true\n---\n',
    '_fixtures/published-task.mdx': '---\ntitle: Published task\n---\n',
    'how-to/leave/_partial.mdx': '---\ntitle: Skipped\n---\n',
  };

  it('production: drafts and fixtures are not built', () => {
    const pages = pageStatus({ root: docs(files) });
    expect([...pages.keys()].sort()).toEqual(['', '_fixtures/draft-task', '_fixtures/published-task', 'how-to/leave/request-leave', 'rules/sick-pay']);
    expect(pages.get('')?.built).toBe(true);
    expect(pages.get('rules/sick-pay')?.built).toBe(false);
    expect(pages.get('how-to/leave/request-leave')?.built).toBe(true);
    expect(pages.get('_fixtures/published-task')?.built).toBe(false);
  });

  it('drafts and fixtures are built when asked', () => {
    const pages = pageStatus({ root: docs(files), withDrafts: true, fixtures: true });
    expect([...pages.values()].every((p) => p.built)).toBe(true);
    expect(pages.get('rules/sick-pay')?.draft).toBe(true);
  });

  it('linkSlug maps links to page slugs', () => {
    expect(linkSlug('/rules/sick-pay/')).toBe('rules/sick-pay');
    expect(linkSlug('/rules/sick-pay/#tiers')).toBe('rules/sick-pay');
    expect(linkSlug('/rules/sick-pay?x=1')).toBe('rules/sick-pay');
    expect(linkSlug('/')).toBe('');
    for (const other of ['#tiers', 'https://www.gov.uk/bank-holidays', '//example.org/', 'mailto:a@b', '/favicon.svg', 'rules/x/']) {
      expect(linkSlug(other), other).toBeUndefined();
    }
  });
});

describe('reviewSections (finding M11)', () => {
  it('lists content pages by section, draft or approved, leaving out navigation pages and fixtures', () => {
    const root = docs({
      'index.mdx': '---\ntitle: Home\n---\n',
      'roles/employee.mdx': '---\ntitle: Employee\n---\n',
      'getting-started/sign-in.mdx': '---\ntitle: Sign in\nsidebar:\n  order: 1\ndraft: true\n---\n',
      'how-to/leave/request-leave.mdx': '---\ntitle: Request leave\narea: Leave\nreviewed: 2027-03-10, A. Manager\n---\n',
      'rules/sick-pay.mdx': '---\ntitle: Sick pay\ndraft: true\n---\n',
      'glossary.mdx': '---\ntitle: Glossary\ndraft: true\n---\n',
      '_fixtures/draft-task.mdx': '---\ntitle: Draft task\ndraft: true\n---\n',
    });
    expect(reviewSections(pageStatus({ root, withDrafts: true, fixtures: true }))).toEqual([
      { label: 'Getting started', pages: [{ slug: 'getting-started/sign-in', title: 'Sign in', draft: true, reviewed: undefined }] },
      { label: 'How-to: Leave', pages: [{ slug: 'how-to/leave/request-leave', title: 'Request leave', draft: false, reviewed: '2027-03-10, A. Manager' }] },
      { label: 'How the rules work', pages: [{ slug: 'rules/sick-pay', title: 'Sick pay', draft: true, reviewed: undefined }] },
      { label: 'Reference', pages: [{ slug: 'glossary', title: 'Glossary', draft: true, reviewed: undefined }] },
    ]);
  });
});

describe('sourcesShown (finding I2)', () => {
  const sources = ['LV-01', 'D-44', 'Q-01', 'LV-04a', 'shift-central/leave/views/request.py', 'https://www.gov.uk/bank-holidays'];
  it('shows reviewers every source', () => {
    expect(sourcesShown(sources, { kind: 'task', reviewer: true })).toEqual(sources);
  });
  it('shows staff the requirement IDs on a rules page, never a file path', () => {
    expect(sourcesShown(sources, { kind: 'rule', reviewer: false })).toEqual(['LV-01', 'D-44', 'Q-01', 'LV-04a']);
  });
  it('shows staff no sources on other pages', () => {
    expect(sourcesShown(sources, { kind: 'task', reviewer: false })).toEqual([]);
    expect(sourcesShown(sources, { kind: 'page', reviewer: false })).toEqual([]);
  });
});

describe('pruneUnusedMedia (finding M7)', () => {
  it('deletes pictures and clips no built file names, and nothing else', async () => {
    const root = docs({
      'index.html': '<img src="/_astro/used.AbC.webp" srcset="/_astro/used2.x.webp 1x, /_astro/used3.y.webp 2x">',
      'a.css': '.x{background:url(/_astro/bg.Q.png)}',
      '_astro/used.AbC.webp': '',
      '_astro/used2.x.webp': '',
      '_astro/used3.y.webp': '',
      '_astro/bg.Q.png': '',
      '_astro/unused.Z.webp': '',
      '_astro/clip.Z.mp4': '',
      '_astro/font.W.woff2': '',
      '_astro/page.J.js': '',
    });
    expect((await pruneUnusedMedia(root)).sort()).toEqual(['clip.Z.mp4', 'unused.Z.webp']);
    expect(fs.readdirSync(path.join(root, '_astro')).sort()).toEqual(['bg.Q.png', 'font.W.woff2', 'page.J.js', 'used.AbC.webp', 'used2.x.webp', 'used3.y.webp']);
  });
});
