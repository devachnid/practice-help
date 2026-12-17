// Two Markdown plugins for every page (.md and .mdx), added to Astro's Sätteri processor:
//
// 1. Links to pages this build leaves out (drafts in production, test fixtures without FIXTURES=1) become
//    plain text, so an approved page can link to pages still in review. In a "Related …" list, an item that
//    was only such a link is dropped, and the heading too if its list empties. Draft status comes from the
//    pages' frontmatter (page-status.mjs, as the sidebar reads it). A link to a page that does not exist at
//    all is left alone, so starlight-links-validator still fails the build on a typo. With SHOW_DRAFTS=1
//    every page is built and nothing changes.
// 2. Every Markdown table is wrapped in a named, focusable scroll region, so a reader on a phone can scroll
//    a wide table from the keyboard (WCAG 2.1.1). brand.css styles .table-scroll.
import { linkSlug, pageStatus } from './page-status.mjs';

/** True for an mdast node that is a link this build turns into text. */
function isHiddenLink(node, pages) {
  if (node?.type !== 'link') return false;
  const slug = linkSlug(node.url);
  if (slug === undefined) return false;
  const page = pages.get(slug);
  return page !== undefined && !page.built;
}

/**
 * For starlight-links-validator's `exclude` option in the drafts build: true for a link to a draft page.
 * Those pages are built there, but the validator never reads a draft (it skips `draft: true` frontmatter),
 * so it would call every link to one invalid. A link to a page that does not exist is still checked.
 * @param {Map<string, { draft: boolean }>} pages from pageStatus()
 */
export function linksToDrafts(pages) {
  return ({ link }) => {
    const slug = linkSlug(link);
    return slug !== undefined && pages.get(slug)?.draft === true;
  };
}

/** A list item holding nothing but one link (an optional trailing full stop aside). */
function onlyLink(item) {
  if (item.children.length !== 1 || item.children[0].type !== 'paragraph') return undefined;
  const parts = item.children[0].children.filter((c) => !(c.type === 'text' && /^[\s.]*$/.test(c.value)));
  return parts.length === 1 && parts[0].type === 'link' ? parts[0] : undefined;
}

/**
 * The mdast plugin for draft links.
 * @param {Map<string, { built: boolean }>} pages from pageStatus()
 */
export function draftLinksPlugin(pages) {
  return {
    name: 'practice-help:draft-links',
    // Runs before the visitors, so a dropped list item's link is never visited.
    before(root, ctx) {
      const kids = root.children;
      for (let i = 0; i < kids.length - 1; i++) {
        const heading = kids[i];
        const list = kids[i + 1];
        if (heading.type !== 'heading' || list.type !== 'list' || !/^Related\b/.test(ctx.textContent(heading).trim())) continue;
        const drop = list.children.filter((item) => isHiddenLink(onlyLink(item), pages));
        if (drop.length === 0) continue;
        if (drop.length === list.children.length) {
          ctx.removeNode(heading);
          ctx.removeNode(list);
        } else {
          for (const item of drop) ctx.removeNode(item);
        }
      }
    },
    link(node, ctx) {
      if (isHiddenLink(node, pages)) return { type: 'text', value: ctx.textContent(node) };
    },
  };
}

const HEADING = /^h[1-6]$/;

/** Text of a heading, without Starlight's "Section titled …" anchor link if it has already been added. */
function headingText(node) {
  if (node.type === 'text') return node.value;
  if (node.type !== 'element' || (node.properties?.className ?? []).includes('sl-anchor-link')) return '';
  return (node.children ?? []).map(headingText).join('');
}

/** The hast plugin that wraps tables in a scroll region named after the heading above them. */
export function tableScrollPlugin() {
  return {
    name: 'practice-help:table-scroll',
    before(root, ctx) {
      let heading = '';
      const count = new Map();
      const walk = (node) => {
        if (node.type === 'element' && HEADING.test(node.tagName)) {
          heading = headingText(node).trim();
          return;
        }
        if (node.type === 'element' && node.tagName === 'table') {
          const n = (count.get(heading) ?? 0) + 1;
          count.set(heading, n);
          const name = heading ? `Table${n > 1 ? ` ${n}` : ''}: ${heading}` : `Table${n > 1 ? ` ${n}` : ''}`;
          ctx.wrapNode(node, {
            type: 'element',
            tagName: 'div',
            properties: { className: ['table-scroll'], role: 'region', tabIndex: 0, ariaLabel: name },
            children: [],
          });
          return;
        }
        for (const child of node.children ?? []) walk(child);
      };
      walk(root);
    },
  };
}

/**
 * The Astro integration that adds both plugins to the Markdown processor (which .mdx pages share).
 * @param {{ withDrafts?: boolean, fixtures?: boolean, root?: string }} options
 */
export default function markdownPlugins({ withDrafts = false, fixtures = false, root } = {}) {
  return {
    name: 'practice-help:markdown-plugins',
    hooks: {
      'astro:config:setup': ({ config }) => {
        const processor = config.markdown.processor;
        if (processor?.name !== 'satteri' || !Array.isArray(processor.options?.mdastPlugins)) {
          throw new Error(`markdown-plugins: expected Astro's Sätteri Markdown processor, found "${processor?.name}".`);
        }
        const pages = pageStatus({ root, withDrafts, fixtures });
        processor.options.mdastPlugins.push(draftLinksPlugin(pages));
        processor.options.hastPlugins.push(tableScrollPlugin());
      },
    },
  };
}
