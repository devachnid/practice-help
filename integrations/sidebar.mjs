// The Starlight sidebar, built from the docs folder so that it never names a page the build leaves out.
// Starlight drops draft pages from a production build, and a sidebar `slug` naming one fails the build,
// so a section or page with nothing built is left out here (unless drafts are shown).
import fs from 'node:fs';
import path from 'node:path';

import { HOW_TO_ORDER } from './how-to-order.mjs';
import { isDraft, pageFiles, readFrontmatter } from './page-status.mjs';

export { HOW_TO_ORDER };

/**
 * @typedef {{ autogenerate: { directory: string } }} Autogenerate
 * @typedef {{ label: string, slug?: string, link?: string, collapsed?: boolean, items?: (SidebarEntry | Autogenerate)[] }} SidebarEntry
 */

/**
 * @param {{ root?: string, withDrafts?: boolean, fixtures?: boolean }} options
 *   root: the docs folder; withDrafts: SHOW_DRAFTS=1; fixtures: FIXTURES=1 (the site tests' fixture pages).
 * @returns {SidebarEntry[]}
 */
export function buildSidebar({ root = 'src/content/docs', withDrafts = false, fixtures = false } = {}) {
  /** @param {string} file */
  const built = (file) => withDrafts || !isDraft(readFrontmatter(file));
  const hasBuilt = (dir) => pageFiles(path.join(root, dir)).some(built);

  /** @returns {SidebarEntry | undefined} */
  const group = (label, directory, extra = {}) =>
    hasBuilt(directory) ? { label, ...extra, items: [{ autogenerate: { directory } }] } : undefined;

  /** @returns {SidebarEntry | undefined} */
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
      const areas = [...new Set(pageFiles(path.join(howToDir, name)).map((f) => readFrontmatter(f).area))];
      if (areas.length !== 1 || !areas[0]) {
        throw new Error(`how-to/${name}: every page needs the same area (found ${areas.map(String).join(', ') || 'none'}).`);
      }
      return group(areas[0], `how-to/${name}`, { collapsed: true });
    })
    .filter(defined);

  return [
    group('Start here', 'roles'),
    group('Getting started', 'getting-started'),
    howTo.length > 0 ? { label: 'How-to', items: howTo } : undefined,
    group('How it works', 'how-it-works'),
    group('How the rules work', 'rules'),
    page('Glossary', 'glossary'),
    page('Who to ask', 'who-to-ask'),
    fixtures ? group('Test fixtures', '_fixtures') : undefined,
    // The review site's list of every page and whether it is approved (integrations/review-status.mjs).
    withDrafts ? { label: 'Review status', link: '/review-status/' } : undefined,
  ].filter(defined);
}

/**
 * @template T
 * @param {T | undefined} x
 * @returns {x is T}
 */
function defined(x) {
  return x !== undefined;
}
