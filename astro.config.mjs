import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';
import inlineScriptHashes from './integrations/inline-script-hashes.mjs';
import markdownPlugins, { linksToDrafts } from './integrations/markdown-plugins.mjs';
import { chooseCacheDir, chooseOutDir } from './integrations/out-dir.mjs';
import pruneMedia from './integrations/prune-media.mjs';
import reviewStatus from './integrations/review-status.mjs';
import { pageStatus } from './integrations/page-status.mjs';
import { buildSidebar } from './integrations/sidebar.mjs';

const withDrafts = process.env.SHOW_DRAFTS === '1';
const fixtures = process.env.FIXTURES === '1';

export default defineConfig({
  // Always ./dist, with or without SHOW_DRAFTS (Vercel serves dist). Only the local site tests
  // set OUT_DIR=dist-drafts, so the two builds can sit side by side.
  outDir: chooseOutDir(),
  // One cache per mode. Astro's content cache keeps each page's draft flag as the schema left it, and
  // that depends on SHOW_DRAFTS, so a drafts build must never hand its cache to a production build.
  cacheDir: chooseCacheDir(),
  // No `site`: the site is noindex, so it has no sitemap and no canonical links (the review site's would
  // name production addresses).
  // Strict CSP: Astro hashes the inline scripts and styles Starlight emits.
  // frame-ancestors is ignored in a <meta>, so it is sent as a header (vercel.json).
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "media-src 'self'",
        "font-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
      ],
      // Starlight uses inline style attributes (icon sizes, hidden elements). Scripts get no such allowance.
      styleDirective: {
        resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }],
      },
    },
  },
  // Keep bundled scripts as files (no inline script) so a strict CSP can work later.
  vite: { build: { assetsInlineLimit: 0 } },
  integrations: [
    // Before Starlight, so its Markdown plugins run first (links to drafts become text before the
    // links validator sees them).
    markdownPlugins({ withDrafts, fixtures }),
    reviewStatus({ withDrafts }),
    pruneMedia(),
    inlineScriptHashes(),
    starlight({
      title: 'Practice Help',
      logo: { src: './src/assets/logo.svg', alt: 'Ashgrove Medical Group' },
      defaultLocale: 'root',
      locales: { root: { label: 'English', lang: 'en-GB' } },
      components: { PageTitle: './src/components/PageTitle.astro' },
      routeMiddleware: './src/starlightRouteData.ts',
      customCss: ['./src/styles/brand.css'],
      // Code blocks wrap, so none scrolls sideways on a phone (axe: scrollable-region-focusable at 390 px).
      expressiveCode: { defaultProps: { wrap: true } },
      // The practice's emblem, copied from practice-apps/public (the front door uses the same three files).
      favicon: '/favicon.svg',
      head: [
        { tag: 'meta', attrs: { name: 'robots', content: 'noindex, nofollow' } },
        { tag: 'link', attrs: { rel: 'icon', href: '/favicon.ico', sizes: '48x48' } },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' } },
      ],
      sidebar: buildSidebar({ withDrafts, fixtures }),
      // In production, links to drafts are already plain text (markdown-plugins.mjs). In the drafts build
      // they stay links to built pages, which the validator cannot see into, so they are skipped there.
      plugins: [starlightLinksValidator(withDrafts ? { exclude: linksToDrafts(pageStatus({ withDrafts, fixtures })) } : {})],
    }),
  ],
});
