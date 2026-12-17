import { readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The capture helpers (src/lib/captures.ts) glob every capture, so Vite emits every picture and clip into
// _astro/, including those of pages this build leaves out (drafts, test fixtures). After the build, delete
// any picture or clip in _astro/ that no built file names. Fonts, scripts, styles and the logo are never
// touched.
const MEDIA = /\.(webp|avif|png|jpe?g|gif|mp4|webm)$/i;
// A reference to a file in _astro/, in HTML, CSS or JS: up to a quote, space, comma, bracket, ? or #.
const REF = /_astro\/([^"'`\s,()?#\\]+)/g;
const TEXT = /\.(html|css|js|mjs|json|xml|txt|webmanifest)$/i;

async function* files(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else yield path;
  }
}

/** Deletes unreferenced media from `<dir>/_astro`; returns the names deleted. */
export async function pruneUnusedMedia(dir) {
  const assets = join(dir, '_astro');
  let names;
  try {
    names = (await readdir(assets)).filter((n) => MEDIA.test(n));
  } catch {
    return [];
  }
  const used = new Set();
  for await (const file of files(dir)) {
    if (!TEXT.test(file)) continue;
    for (const [, name] of (await readFile(file, 'utf8')).matchAll(REF)) used.add(name);
  }
  const unused = names.filter((n) => !used.has(n));
  await Promise.all(unused.map((n) => rm(join(assets, n))));
  return unused;
}

export default function pruneMedia() {
  return {
    name: 'practice-help:prune-media',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const removed = await pruneUnusedMedia(fileURLToPath(dir));
        logger.info(`removed ${removed.length} pictures and clips that no built page uses`);
      },
    },
  };
}
