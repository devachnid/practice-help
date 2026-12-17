// The Starlight sidebar, built from the docs folder so that it never names a page the build leaves out.
// Starlight drops draft pages from a production build, and a sidebar `slug` naming one fails the build,
// so a section or page with nothing built is left out here (unless drafts are shown).
import fs from 'node:fs';
import path from 'node:path';

/** How-to area folders, in the order a reader meets them: staff first, then managers, then HR and admin. */
export const HOW_TO_ORDER = [
  'leave',
  'shifts',
  'my-record',
  'managing-leave',
  'rota',
  'team',
  'people',
  'compliance',
  'leave-admin',
  'payroll',
];

const PAGE = /\.mdx?$/;

function frontmatter(file) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(fs.readFileSync(file, 'utf8'));
  return match ? match[1] : '';
}

function field(fm, name) {
  const match = new RegExp(`^${name}:\\s*(.+?)\\s*$`, 'm').exec(fm);
  return match ? match[1].replace(/^(['"])(.*)\1$/, '$2') : undefined;
}

const isDraft = (fm) => field(fm, 'draft') === 'true';

/** Page files under a folder, at any depth, skipping files that start with "_" (as the docs loader does). */
function pageFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const full = path.join(dir, d.name);
    if (d.isDirectory()) return pageFiles(full);
    return PAGE.test(d.name) && !d.name.startsWith('_') ? [full] : [];
  });
}

/**
 * @param {{ root?: string, withDrafts?: boolean, fixtures?: boolean }} options
 *   root: the docs folder; withDrafts: SHOW_DRAFTS=1; fixtures: FIXTURES=1 (the site tests' fixture pages).
 */
export function buildSidebar({ root = 'src/content/docs', withDrafts = false, fixtures = false } = {}) {
  const built = (file) => withDrafts || !isDraft(frontmatter(file));
  const hasBuilt = (dir) => pageFiles(path.join(root, dir)).some(built);

  const group = (label, directory, extra = {}) =>
    hasBuilt(directory) ? { label, ...extra, items: [{ autogenerate: { directory } }] } : undefined;

  const page = (label, slug) => {
    const file = ['.mdx', '.md'].map((ext) => path.join(root, slug + ext)).find((f) => fs.existsSync(f));
    return file && built(file) ? { label, slug } : undefined;
  };

  // Each how-to folder is labelled with the `area` its pages share, so the sidebar and the role pages agree.
  const howToDir = path.join(root, 'how-to');
  const folders = fs.existsSync(howToDir)
    ? fs.readdirSync(howToDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
    : [];
  const rank = (name) => (HOW_TO_ORDER.includes(name) ? HOW_TO_ORDER.indexOf(name) : HOW_TO_ORDER.length);
  folders.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const howTo = folders
    .map((name) => {
      const areas = [...new Set(pageFiles(path.join(howToDir, name)).map((f) => field(frontmatter(f), 'area')))];
      if (areas.length !== 1 || !areas[0]) {
        throw new Error(`how-to/${name}: every page needs the same area (found ${areas.map(String).join(', ') || 'none'}).`);
      }
      return group(areas[0], `how-to/${name}`, { collapsed: true });
    })
    .filter(Boolean);

  return [
    group('Start here', 'roles'),
    group('Getting started', 'getting-started'),
    howTo.length > 0 ? { label: 'How-to', items: howTo } : undefined,
    group('How it works', 'how-it-works'),
    group('How the rules work', 'rules'),
    page('Glossary', 'glossary'),
    page('Who to ask', 'who-to-ask'),
    fixtures ? group('Test fixtures', '_fixtures') : undefined,
  ].filter(Boolean);
}
