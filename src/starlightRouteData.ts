import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { publishedPages } from './lib/pages';
import { roleOfPage, roleTocItems } from './lib/role-toc';

// Role pages render their lists through components, whose headings Starlight's table of contents
// does not see. Add them, so a long role page can be scanned from "On this page".
export const onRequest = defineRouteMiddleware(async (context) => {
  const route = context.locals.starlightRoute;
  const role = roleOfPage(route.id);
  if (!role || !route.toc) return;
  route.toc.items.push(...roleTocItems(await publishedPages(), role));
});
