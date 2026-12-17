import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import matter from 'gray-matter';

export type Finding = { path: string; level: 'error' | 'warning'; rule: string; message: string };

const UNDER_REVIEW = ['Q-01', 'Q-02', 'Q-03', 'Q-13'];
const BANNED = [
  'it is important to note', 'please note', 'simply', 'just click', 'in order to', 'leverage',
  'seamless', 'robust', 'delve', 'navigate to', 'utilise', 'a variety of',
];
const WARN_WORDS = 300;
const ERROR_WORDS = 400;

const inDir = (p: string, dir: string) => `/${p.replace(/\\/g, '/')}`.includes(`/${dir}/`);

/** The home page and the role pages: navigation, generated from approved pages, never drafts. */
const isNavigation = (p: string) => /^(index\.mdx?|roles\/[^/]+\.mdx?)$/.test(p.replace(/\\/g, '/'));

/** `reviewed: <date>, <name>`, as the README's approval steps write it. */
const REVIEWED = /^\d{4}-\d{2}-\d{2}, \S.*$/;
const IN_SHORT_SENTENCES = 3;

/** Value of a JSX attribute written as name="x", name='x' or name={"x"}; undefined when absent. */
function attr(tag: string, name: string): string | undefined {
  const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|\\{\\s*(?:"([^"]*)"|'([^']*)'|\`([^\`]*)\`)\\s*\\})`).exec(tag);
  if (!m) return undefined;
  return m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5];
}

/** Body text with code, imports, JSX tags (and their attributes) and link targets removed. */
function prose(body: string): string {
  return body
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, ' ')
    .replace(/^\s*(import|export)\s.*$/gm, ' ')
    .replace(/<\/?[A-Za-z][^>]*>/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/\]\([^)]*\)/g, ']');
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
}

export function lintPage(file: string, source: string, captures: Set<string>): Finding[] {
  const findings: Finding[] = [];
  const add = (level: Finding['level'], rule: string, message: string) => findings.push({ path: file, level, rule, message });
  const { data, content } = matter(source);

  if (inDir(file, 'how-to')) {
    if (data.kind !== 'task') add('error', 'task-needs-roles', 'A how-to page must have kind: task.');
    else if (!Array.isArray(data.roles) || data.roles.length === 0) add('error', 'task-needs-roles', 'A task page must list at least one role in roles.');
  }

  const sources: string[] = Array.isArray(data.sources) ? data.sources.map(String) : [];
  if (inDir(file, 'rules') && sources.length === 0) add('error', 'rule-needs-sources', 'A rules page must list its sources.');
  // Any page, in any folder, that cites a question still with the adviser carries the note.
  if (sources.some((s) => UNDER_REVIEW.includes(s)) && !/<UnderReview\b/.test(content)) {
    add('error', 'under-review', `Sources include ${sources.filter((s) => UNDER_REVIEW.includes(s)).join(', ')}: add <UnderReview />.`);
  }

  // Every content page is either a draft or approved, with the reviewed line.
  if (!isNavigation(file)) {
    const draft = data.draft === true;
    const reviewed = data.reviewed;
    if (!draft && reviewed === undefined) {
      add('error', 'draft-or-reviewed', 'A page needs draft: true, or (once approved) reviewed: <date>, <name>.');
    } else if (draft && reviewed !== undefined) {
      add('error', 'draft-or-reviewed', 'A page cannot be a draft and reviewed: remove draft: true when it is approved.');
    } else if (reviewed !== undefined && !(typeof reviewed === 'string' && REVIEWED.test(reviewed))) {
      add('error', 'draft-or-reviewed', 'Write reviewed as <date>, <name>, for example: reviewed: 2027-03-10, A. Manager');
    }
  }

  const checkSrc = (tag: string, kind: string) => {
    const src = attr(tag, 'src');
    if (src === undefined) return;
    const name = src.replace(/\.(webp|mp4)$/, '').replace(/\.poster$/, '');
    if (!captures.has(name)) add('error', 'capture-exists', `${kind} src "${src}" has no file in src/assets/captures.`);
  };
  const code = content.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, ' ');
  const tagPattern = (name: string) => new RegExp(`<${name}\\b(?:"[^"]*"|'[^']*'|\\{[^}]*\\}|[^>"'{])*>`, 'g');
  for (const [tag] of code.matchAll(tagPattern('Shot'))) {
    if (!attr(tag, 'alt')?.trim()) add('error', 'shot-alt', '<Shot> needs a non-empty alt.');
    checkSrc(tag, '<Shot>');
  }
  for (const [tag] of code.matchAll(tagPattern('Clip'))) {
    if (!attr(tag, 'caption')?.trim()) add('error', 'clip-caption', '<Clip> needs a non-empty caption.');
    checkSrc(tag, '<Clip>');
  }

  const text = prose(content);
  // The spec's how-to limit applies to every task page (how-to/ and getting-started/).
  if (inDir(file, 'how-to') || data.kind === 'task') {
    const n = wordCount(text);
    if (n > ERROR_WORDS) add('error', 'length', `${n} words of prose; limit is ${ERROR_WORDS}.`);
    else if (n > WARN_WORDS) add('warning', 'length', `${n} words of prose; aim for ${WARN_WORDS} or fewer.`);
  }

  // A rules page opens with "In short": two or three sentences (spec, Page anatomy).
  if (inDir(file, 'rules')) {
    const inShort = /^## In short\s*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/m.exec(prose(content.replace(/<UnderReview\b[\s\S]*?<\/UnderReview>/g, ' ')));
    const sentences = inShort ? inShort[1].split(/[.!?](?:\s|$)/).filter((t) => /[\p{L}\p{N}]/u.test(t)).length : 0;
    if (!inShort) add('error', 'in-short', 'A rules page starts with an "## In short" section.');
    else if (sentences > IN_SHORT_SENTENCES) add('error', 'in-short', `"In short" has ${sentences} sentences; keep it to ${IN_SHORT_SENTENCES}.`);
  }

  const lower = text.toLowerCase();
  for (const phrase of BANNED) {
    if (new RegExp(`\\b${phrase}\\b`).test(lower)) add('error', 'banned-phrase', `Banned phrase: "${phrase}".`);
  }
  return findings;
}

/** Capture names ("area/name") from file paths relative to the captures folder. */
export function captureNames(files: string[]): Set<string> {
  return new Set(files.map((f) => f.replace(/\\/g, '/').replace(/\.poster\.webp$/, '').replace(/\.(webp|mp4)$/, '')));
}

function walk(dir: string, skip: (name: string) => boolean): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (skip(e.name)) return [];
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p, skip) : [p];
  });
}

export function main(argv: string[]): number {
  const root = argv[0] ?? 'src/content/docs';
  const capDir = path.join('src', 'assets', 'captures');
  const captures = captureNames(walk(capDir, () => false).map((f) => path.relative(capDir, f)));
  const files = walk(root, (n) => n === '_fixtures').filter((f) => /\.mdx?$/.test(f));
  let errors = 0;
  for (const f of files) {
    const rel = path.relative(root, f);
    for (const x of lintPage(rel, fs.readFileSync(f, 'utf8'), captures)) {
      if (x.level === 'error') errors++;
      console.log(`${x.level.padEnd(7)} ${x.path} [${x.rule}] ${x.message}`);
    }
  }
  console.log(`${files.length} pages checked, ${errors} errors.`);
  return errors > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main(process.argv.slice(2)));
