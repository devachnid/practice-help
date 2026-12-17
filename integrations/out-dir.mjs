/**
 * Build output folder. Always `./dist` (what vercel.json serves), whatever SHOW_DRAFTS is.
 * Only the local site tests set OUT_DIR (scripts/serve-test-sites.sh) so two builds can sit side by side.
 */
export function chooseOutDir(env = process.env) {
  return env.OUT_DIR ? `./${env.OUT_DIR.replace(/^\.\//, '')}` : './dist';
}

/**
 * Astro's cache folder, one per mode (drafts or not, fixtures or not), so a cache written by one mode is
 * never read by another. The content cache stores each page's draft flag after the schema has run.
 */
export function chooseCacheDir(env = process.env) {
  const mode = `${env.SHOW_DRAFTS === '1' ? 'drafts' : 'live'}${env.FIXTURES === '1' ? '-fixtures' : ''}`;
  return `./node_modules/.astro/${mode}/`;
}
