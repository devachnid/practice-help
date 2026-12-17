/**
 * Build output folder. Always `./dist` (what vercel.json serves), whatever SHOW_DRAFTS is.
 * Only the local site tests set OUT_DIR (scripts/serve-test-sites.sh) so two builds can sit side by side.
 */
export function chooseOutDir(env = process.env) {
  return env.OUT_DIR ? `./${env.OUT_DIR.replace(/^\.\//, '')}` : './dist';
}
