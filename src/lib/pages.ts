import type { Role } from './roles';

/** The parts of a docs entry that the page model needs. */
export interface PageLike {
  id: string;
  data: {
    title: string;
    draft?: boolean;
    kind?: 'task' | 'rule' | 'concept' | 'page';
    roles?: Role[];
    area?: string;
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

/** All pages, minus drafts unless SHOW_DRAFTS=1. */
export async function publishedPages() {
  const { getCollection } = await import('astro:content');
  return filterPublished(await getCollection('docs'), showDrafts());
}

export async function tasksFor(role: Role) {
  return groupTasks(await publishedPages(), role);
}
