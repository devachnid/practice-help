import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';
import inlineScriptHashes from './integrations/inline-script-hashes.mjs';
import { chooseOutDir } from './integrations/out-dir.mjs';
import { buildSidebar } from './integrations/sidebar.mjs';

export default defineConfig({
  // Always ./dist, with or without SHOW_DRAFTS (Vercel serves dist). Only the local site tests
  // set OUT_DIR=dist-drafts, so the two builds can sit side by side.
  outDir: chooseOutDir(),
  site: 'https://help.ashgrovemedicalgroup.app',
  // Strict CSP: Astro hashes the inline scripts and styles Starlight emits.
  // frame-ancestors is ignored in a <meta>, so it is sent as a header (vercel.json).
  security: {
    csp: {
      directives: [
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
    inlineScriptHashes(),
    starlight({
      title: 'Practice Help',
      logo: { src: './src/assets/logo.svg', alt: 'Ashgrove Medical Group' },
      defaultLocale: 'root',
      locales: { root: { label: 'English', lang: 'en-GB' } },
      components: { PageTitle: './src/components/PageTitle.astro' },
      routeMiddleware: './src/starlightRouteData.ts',
      customCss: ['./src/styles/brand.css'],
      // The practice's emblem, copied from practice-apps/public (the front door uses the same three files).
      favicon: '/favicon.svg',
      head: [
        { tag: 'meta', attrs: { name: 'robots', content: 'noindex, nofollow' } },
        { tag: 'link', attrs: { rel: 'icon', href: '/favicon.ico', sizes: '48x48' } },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' } },
      ],
      sidebar: buildSidebar({ withDrafts: process.env.SHOW_DRAFTS === '1', fixtures: process.env.FIXTURES === '1' }),
      plugins: [starlightLinksValidator()],
    }),
  ],
});
