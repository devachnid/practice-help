// The review site's "Review status" page (/review-status/): every content page by section, draft or approved,
// with its reviewed line, so approvers can review and approve in batches. The route is injected only when
// SHOW_DRAFTS=1, so the page never exists in production.
import { HOW_TO_ORDER } from './how-to-order.mjs';
import { pageStatus } from './page-status.mjs';

export const REVIEW_STATUS_PATH = '/review-status/';

const SECTIONS = [
  ['getting-started', 'Getting started'],
  ...HOW_TO_ORDER.map((folder) => [`how-to/${folder}`, undefined]),
  ['how-it-works', 'How it works'],
  ['rules', 'How the rules work'],
];

/**
 * Content pages grouped into sections in sidebar order. Navigation pages (the home page and roles/, kind
 * `page`, never drafts) and test fixtures are left out: they are not approved page by page.
 * @param {ReturnType<typeof pageStatus>} pages
 * @returns {{ label: string, pages: { slug: string, title: string, draft: boolean, reviewed?: string }[] }[]}
 */
export function reviewSections(pages) {
  const rows = [...pages.values()]
    .filter((p) => p.slug !== '' && !p.slug.startsWith('roles/') && !p.slug.startsWith('_fixtures'))
    .map((p) => ({
      slug: p.slug,
      title: String(p.data.title ?? p.slug),
      draft: p.draft,
      reviewed: p.data.reviewed === undefined ? undefined : String(p.data.reviewed),
      order: p.data.sidebar?.order ?? Infinity,
      area: p.data.area,
    }));
  const byOrder = (a, b) => a.order - b.order || a.title.localeCompare(b.title, 'en-GB');
  const sections = [];
  const taken = new Set();
  for (const [dir, label] of SECTIONS) {
    const inDir = rows.filter((r) => r.slug.startsWith(`${dir}/`));
    if (inDir.length === 0) continue;
    inDir.forEach((r) => taken.add(r.slug));
    sections.push({ label: label ?? `How-to: ${inDir[0].area ?? dir}`, pages: inDir.sort(byOrder) });
  }
  const other = rows.filter((r) => !taken.has(r.slug)).sort(byOrder);
  if (other.length > 0) sections.push({ label: 'Reference', pages: other });
  return sections.map(({ label, pages: list }) => ({
    label,
    pages: list.map(({ slug, title, draft, reviewed }) => ({ slug, title, draft, reviewed })),
  }));
}

/** @param {{ withDrafts?: boolean }} options */
export default function reviewStatus({ withDrafts = false } = {}) {
  return {
    name: 'practice-help:review-status',
    hooks: {
      'astro:config:setup': ({ injectRoute }) => {
        if (!withDrafts) return;
        injectRoute({ pattern: REVIEW_STATUS_PATH, entrypoint: './src/review/ReviewStatus.astro', prerender: true });
      },
    },
  };
}
