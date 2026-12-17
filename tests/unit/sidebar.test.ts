import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildSidebar, HOW_TO_ORDER, type SidebarEntry } from '../../integrations/sidebar.mjs';

let root: string | undefined;
afterEach(() => {
  if (root) fs.rmSync(root, { recursive: true, force: true });
  root = undefined;
});

function docs(files: Record<string, string>) {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'sidebar-'));
  for (const [name, fm] of Object.entries(files)) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `---\ntitle: ${path.basename(name)}\n${fm}\n---\n\nText.\n`);
  }
  return root;
}

const labels = (items: unknown[] | undefined) => (items ?? []).map((i) => (i as { label: string }).label);
const section = (sidebar: SidebarEntry[], label: string) => {
  const found = sidebar.find((s) => s.label === label);
  if (!found) throw new Error(`no ${label} section`);
  return found;
};

describe('buildSidebar', () => {
  const files = {
    'roles/employee.mdx': 'draft: true',
    'getting-started/sign-in.mdx': 'draft: true',
    'how-to/leave/request-leave.mdx': 'area: Leave\ndraft: true',
    'how-to/payroll/use-the-reports.mdx': 'area: Payroll and reports\ndraft: true',
    'how-to/leave-admin/set-a-blackout.mdx': 'area: Leave set-up',
    'how-it-works/two-apps.mdx': 'draft: true',
    'rules/sick-pay.mdx': 'draft: true',
    'glossary.mdx': 'draft: true',
    'who-to-ask.mdx': 'draft: true',
    '_fixtures/published-task.mdx': '',
  };

  it('has every section in order when drafts are shown', () => {
    const sidebar = buildSidebar({ root: docs(files), withDrafts: true });
    expect(labels(sidebar)).toEqual(['Start here', 'Getting started', 'How-to', 'How it works', 'How the rules work', 'Glossary', 'Who to ask', 'Review status']);
    expect(section(sidebar, 'Glossary')).toEqual({ label: 'Glossary', slug: 'glossary' });
    expect(section(sidebar, 'Review status')).toEqual({ label: 'Review status', link: '/review-status/' });
  });

  it('labels each how-to folder with its area, in reading order, collapsed', () => {
    const howTo = section(buildSidebar({ root: docs(files), withDrafts: true }), 'How-to');
    expect(howTo.items).toEqual([
      { label: 'Leave', collapsed: true, items: [{ autogenerate: { directory: 'how-to/leave' } }] },
      { label: 'Leave set-up', collapsed: true, items: [{ autogenerate: { directory: 'how-to/leave-admin' } }] },
      { label: 'Payroll and reports', collapsed: true, items: [{ autogenerate: { directory: 'how-to/payroll' } }] },
    ]);
  });

  it('leaves out sections and pages with nothing built, so no slug names a missing page', () => {
    const sidebar = buildSidebar({ root: docs(files), withDrafts: false });
    expect(labels(sidebar)).toEqual(['How-to']);
    expect(labels(sidebar[0]!.items)).toEqual(['Leave set-up']);
  });

  it('reads draft as YAML, as Astro does (finding M8)', () => {
    const dir = docs({ 'glossary.mdx': 'draft:   true   # until approved', 'who-to-ask.mdx': "draft: 'true'" });
    // A comment after `true` is still a draft; the string 'true' is not (Astro's schema would refuse it).
    expect(labels(buildSidebar({ root: dir }))).toEqual(['Who to ask']);
  });

  it('has no Review status link without drafts', () => {
    expect(labels(buildSidebar({ root: docs(files) }))).not.toContain('Review status');
  });

  it('adds the test fixtures only when asked', () => {
    expect(labels(buildSidebar({ root: docs(files), fixtures: true }))).toContain('Test fixtures');
  });

  it('refuses a how-to folder whose pages disagree on their area', () => {
    const dir = docs({ 'how-to/leave/a.mdx': 'area: Leave', 'how-to/leave/b.mdx': 'area: Holidays' });
    expect(() => buildSidebar({ root: dir, withDrafts: true })).toThrow(/how-to\/leave/);
  });
});

describe('the real docs folder', () => {
  const real = 'src/content/docs';
  it('gives every how-to folder a readable label and a place in the order', () => {
    const folders = fs.readdirSync(path.join(real, 'how-to'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
    expect([...folders].sort()).toEqual([...HOW_TO_ORDER].sort());
    const howTo = section(buildSidebar({ root: real, withDrafts: true }), 'How-to');
    for (const label of labels(howTo.items)) expect(label).toMatch(/^[A-Z][a-z]+( [a-z-]+)*$/);
  });
});
