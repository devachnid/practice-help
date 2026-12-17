import { headingId } from './html';
import { groupTasks, orderedAreas, pagesById, readingFor, type PageLike } from './pages';
import { ROLES, type Role } from './roles';

/** The pages every role page lists under "Also useful". */
export const ALSO_USEFUL = ['who-to-ask', 'glossary'];

export interface TocItem {
  depth: number;
  slug: string;
  text: string;
  children: TocItem[];
}

const item = (depth: number, text: string, children: TocItem[] = []): TocItem => ({ depth, slug: headingId(text), text, children });

/** The role a page id is the role page for ('roles/employee' -> 'employee'), if any. */
export function roleOfPage(id: string): Role | undefined {
  const role = /^roles\/([^/]+)$/.exec(id)?.[1];
  return (ROLES as readonly string[]).includes(role ?? '') ? (role as Role) : undefined;
}

/**
 * Table-of-contents entries for the headings a role page's components render (TaskList, ReadingList,
 * PageLinks), which Starlight cannot see in the Markdown. Each appears only when its list has pages.
 */
export function roleTocItems(pages: PageLike[], role: Role): TocItem[] {
  const areas = orderedAreas(groupTasks(pages, role)).map(([area]) => item(3, area));
  return [
    ...(areas.length > 0 ? [item(2, 'Your tasks', areas)] : []),
    ...(readingFor(pages, role).length > 0 ? [item(2, 'Worth understanding')] : []),
    ...(pagesById(pages, ALSO_USEFUL).length > 0 ? [item(2, 'Also useful')] : []),
  ];
}
