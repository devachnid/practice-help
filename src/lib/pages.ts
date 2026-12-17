import { ROLES, type Role } from './roles';
import { HOW_TO_ORDER } from '../../integrations/how-to-order.mjs';

/** The parts of a docs entry that the page model needs. */
export interface PageLike {
  id: string;
  data: {
    title: string;
    draft?: boolean;
    kind?: 'task' | 'rule' | 'concept' | 'page';
    roles?: Role[];
    area?: string;
    description?: string;
    sidebar?: { order?: number };
  };
}

/** Site path for a docs entry id: 'leave/index' -> '/leave/', 'index' -> '/', honouring the base path. */
export function pageHref(id: string): string {
  const path = id.replace(/(^|\/)index$/, '$1');
  const base = (import.meta.env?.BASE_URL ?? '/').replace(/\/+$/, '');
  return `${base}/${path}${path && !path.endsWith('/') ? '/' : ''}`;
}

export const OTHER_AREA = 'Other';

export function showDrafts(): boolean {
  return process.env.SHOW_DRAFTS === '1';
}

export function filterPublished<T extends PageLike>(entries: T[], withDrafts: boolean): T[] {
  return withDrafts ? entries : entries.filter((e) => !e.data.draft);
}

export function groupTasks<T extends PageLike>(entries: T[], role: Role): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const entry of entries) {
    if (entry.data.kind !== 'task' || !(entry.data.roles ?? []).includes(role)) continue;
    const area = entry.data.area ?? OTHER_AREA;
    groups.set(area, [...(groups.get(area) ?? []), entry]);
  }
  for (const list of groups.values()) list.sort((a, b) => a.data.title.localeCompare(b.data.title, 'en-GB'));
  return groups;
}

const byOrderThenTitle = (a: PageLike, b: PageLike) =>
  (a.data.sidebar?.order ?? Infinity) - (b.data.sidebar?.order ?? Infinity) || a.data.title.localeCompare(b.data.title, 'en-GB');

/** The role pages (roles/<role>) that exist, in ROLES order. */
export function rolePages<T extends PageLike>(entries: T[]): { role: Role; page: T }[] {
  return ROLES.flatMap((role) => {
    const page = entries.find((e) => e.id === `roles/${role}`);
    return page ? [{ role, page }] : [];
  });
}

/** The first page of a folder (e.g. 'rules'), by sidebar order then title; undefined when it has none. */
export function firstIn<T extends PageLike>(entries: T[], dir: string): T | undefined {
  return entries.filter((e) => e.id.startsWith(`${dir}/`)).sort(byOrderThenTitle)[0];
}

/**
 * Background reading for a role: its concept pages, then its rules pages, each in sidebar order then title.
 * Pages named in `first` (ids) lead, in the order given, when they are among them.
 */
export function readingFor<T extends PageLike>(entries: T[], role: Role, first: string[] = []): T[] {
  const mine = entries.filter((e) => (e.data.kind === 'concept' || e.data.kind === 'rule') && (e.data.roles ?? []).includes(role));
  const lead = first.flatMap((id) => mine.filter((e) => e.id === id));
  const rest = (kind: 'concept' | 'rule') => mine.filter((e) => e.data.kind === kind && !first.includes(e.id)).sort(byOrderThenTitle);
  return [...lead, ...rest('concept'), ...rest('rule')];
}

/** The pages among `ids` that exist, in the order given. */
export function pagesById<T extends PageLike>(entries: T[], ids: string[]): T[] {
  return ids.flatMap((id) => entries.filter((e) => e.id === id));
}

/** Where a page's folder comes in reading order: getting started, then the how-to areas as in the sidebar. */
function folderRank(id: string): number {
  if (id.startsWith('getting-started/')) return -1;
  const folder = /^how-to\/([^/]+)\//.exec(id)?.[1];
  const i = folder ? HOW_TO_ORDER.indexOf(folder) : -1;
  return i >= 0 ? i : HOW_TO_ORDER.length;
}

/** Task groups in reading order (as the sidebar has them), then by area name. */
export function orderedAreas<T extends PageLike>(groups: Map<string, T[]>): [string, T[]][] {
  const rank = (pages: T[]) => Math.min(...pages.map((p) => folderRank(p.id)));
  return [...groups].sort(([a, pa], [b, pb]) => rank(pa) - rank(pb) || a.localeCompare(b, 'en-GB'));
}

/** All pages, minus drafts unless SHOW_DRAFTS=1. */
export async function publishedPages() {
  const { getCollection } = await import('astro:content');
  return filterPublished(await getCollection('docs'), showDrafts());
}

export async function tasksFor(role: Role) {
  return groupTasks(await publishedPages(), role);
}
