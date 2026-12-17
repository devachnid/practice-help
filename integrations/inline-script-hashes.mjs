import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

// Astro's CSP hashes the scripts it bundles, but not Starlight's `is:inline` scripts
// (theme, search shortcut, sidebar state). After the build, hash every inline script in
// each page and add the hashes to that page's CSP <meta>. Nothing is loosened: script-src
// stays 'self' plus exact hashes.
const META = /(<meta http-equiv="content-security-policy" content=")([^"]*)(")/;
const INLINE_SCRIPT = /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g;

async function* htmlFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(path);
    else if (entry.name.endsWith('.html')) yield path;
  }
}

export function addInlineScriptHashes(html, name = 'page') {
  const hashes = new Set();
  for (const [, body] of html.matchAll(INLINE_SCRIPT)) {
    if (body.trim()) hashes.add(`'sha256-${createHash('sha256').update(body).digest('base64')}'`);
  }
  if (hashes.size === 0) return html;
  const match = html.match(META);
  if (!match) throw new Error(`${name}: has inline scripts but no CSP <meta>. Did Astro change its CSP output?`);
  if (!/script-src [^;]*/.test(match[2])) throw new Error(`${name}: CSP <meta> has no script-src directive.`);
  const policy = match[2].replace(/script-src ([^;]*)/, (whole, sources) => {
    const have = new Set(sources.split(/\s+/));
    const extra = [...hashes].filter((h) => !have.has(h));
    return extra.length ? `script-src ${sources} ${extra.join(' ')}` : whole;
  });
  for (const h of hashes) {
    if (!policy.includes(h)) throw new Error(`${name}: inline script hash ${h} missing from CSP.`);
  }
  return html.replace(META, (_, a, __, c) => `${a}${policy}${c}`);
}

export default function inlineScriptHashes() {
  return {
    name: 'inline-script-hashes',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        for await (const file of htmlFiles(fileURLToPath(dir))) {
          const html = await readFile(file, 'utf8');
          const next = addInlineScriptHashes(html, file);
          if (next !== html) await writeFile(file, next);
        }
      },
    },
  };
}
