// Which content pages a build includes, read from each page's frontmatter (parsed as YAML, as Astro reads it).
// The sidebar, the draft-link plugin and the review status page all use this, so they agree with each other
// and with the build: a page is built unless it is a draft (and drafts are hidden) or a test fixture
// (and FIXTURES is not set).
import fs from 'node:fs';
import path from 'node:path';
import { parseDocument } from 'yaml';

export const DOCS_ROOT = 'src/content/docs';
const PAGE = /\.mdx?$/;
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

/** A page file's frontmatter as an object ({} when it has none). Throws, naming the file, on bad YAML. */
export function readFrontmatter(file) {
  const match = FRONTMATTER.exec(fs.readFileSync(file, 'utf8'));
  if (!match) return {};
  // The same options as Astro's own frontmatter parser (@astrojs/internal-helpers/yaml).
  const doc = parseDocument(match[1], { customTags: ['timestamp'], merge: true, schema: 'core' });
  if (doc.errors.length > 0) throw new Error(`${file}: frontmatter is not valid YAML (${doc.errors[0].message})`);
  return doc.toJS() ?? {};
}

/** True when the frontmatter marks the page as a draft (`draft: true`, as the content schema reads it). */
export const isDraft = (data) => data?.draft === true;

/** Page files under a folder, at any depth, skipping files that start with "_" (as the docs loader does). */
export function pageFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((d) => {
      const full = path.join(dir, d.name);
      if (d.isDirectory()) return pageFiles(full);
      return PAGE.test(d.name) && !d.name.startsWith('_') ? [full] : [];
    });
}

/** The site slug of a page file: 'how-to/leave/request-leave.mdx' -> 'how-to/leave/request-leave', 'index.mdx' -> ''. */
export function slugOf(root, file) {
  return path
    .relative(root, file)
    .split(path.sep)
    .join('/')
    .replace(PAGE, '')
    .replace(/(^|\/)index$/, '')
    .toLowerCase();
}

/**
 * Every page under the docs folder with its frontmatter and whether this build includes it.
 * @param {{ root?: string, withDrafts?: boolean, fixtures?: boolean }} options
 *   withDrafts: SHOW_DRAFTS=1; fixtures: FIXTURES=1 (the site tests' fixture pages).
 * @returns {Map<string, { file: string, slug: string, data: Record<string, any>, draft: boolean, built: boolean }>} by slug
 */
export function pageStatus({ root = DOCS_ROOT, withDrafts = false, fixtures = false } = {}) {
  const pages = new Map();
  for (const file of pageFiles(root)) {
    const slug = slugOf(root, file);
    const data = readFrontmatter(file);
    const draft = isDraft(data);
    const fixture = slug === '_fixtures' || slug.startsWith('_fixtures/');
    pages.set(slug, { file, slug, data, draft, built: (fixtures || !fixture) && (withDrafts || !draft) });
  }
  return pages;
}

/**
 * The slug an internal link points at ('/rules/sick-pay/#tiers' -> 'rules/sick-pay'), or undefined for
 * anything that is not a root-relative link to a page (external, mailto, a bare #hash, a file).
 */
export function linkSlug(href) {
  if (typeof href !== 'string' || !href.startsWith('/') || href.startsWith('//')) return undefined;
  const pathname = href.replace(/[?#].*$/, '');
  if (/\.[a-z0-9]+$/i.test(pathname.replace(/\/$/, ''))) return undefined;
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return undefined;
  }
  return decoded.replace(/^\/+|\/+$/g, '').toLowerCase();
}
