import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { docsSchema } from '@astrojs/starlight/schema';
import { z } from 'astro/zod';
import { ROLES } from './lib/roles';
import { showDrafts } from './lib/pages';

export const DRAFT_BANNER = 'Draft: not yet approved. Do not rely on this page.';

// Same pattern as Starlight's docsLoader (files starting with "_" are skipped),
// plus: the _fixtures test pages are only built when FIXTURES=1.
const pattern = ['**/[^_]*.{md,mdx}'];
if (process.env.FIXTURES !== '1') pattern.push('!_fixtures/**');

const extended = docsSchema({
  extend: z.object({
    kind: z.enum(['task', 'rule', 'concept', 'page']).default('page'),
    roles: z.array(z.enum(ROLES)).default([]),
    area: z.string().optional(),
    sources: z.array(z.string()).default([]),
    reviewed: z.string().optional(),
  }),
});

export const collections = {
  docs: defineCollection({
    loader: glob({ base: './src/content/docs', pattern }),
    // Starlight drops `draft: true` pages from production builds. With SHOW_DRAFTS=1 we
    // clear the flag so they are built (in the sidebar, pages and search) and add a banner.
    // Without it, drafts keep draft: true and Starlight leaves them out.
    schema: (context) =>
      extended(context).transform((data) =>
        showDrafts() && data.draft ? { ...data, draft: false, banner: { content: DRAFT_BANNER } } : data,
      ),
  }),
};
