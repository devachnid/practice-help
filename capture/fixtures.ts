import { test as base, type BrowserContext, type Page } from '@playwright/test';
import { personaContext, openPage } from './helpers';
import type { AppKey } from './login';
import type { PersonaKey } from './personas';

type Fixtures = {
  /** A page signed in as a persona in one app: a fresh browser context and a
   *  fresh login.py session on every call, frozen at 3 March 2027, 10:00. */
  asPersona: (persona: PersonaKey, app: AppKey) => Promise<Page>;
  /** The same on an iPhone 13. */
  phone: (persona: PersonaKey, app: AppKey) => Promise<Page>;
};

export const test = base.extend<Fixtures>({
  asPersona: async ({ browser }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async (persona, app) => {
      const { context } = await personaContext(browser, persona, app);
      contexts.push(context);
      return openPage(context);
    });
    await Promise.all(contexts.map((c) => c.close()));
  },
  phone: async ({ browser }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async (persona, app) => {
      const { context } = await personaContext(browser, persona, app, { phone: true });
      contexts.push(context);
      return openPage(context);
    });
    await Promise.all(contexts.map((c) => c.close()));
  },
});

export { expect } from '@playwright/test';
