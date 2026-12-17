import { pathToFileURL } from 'node:url';
import { PERSONAS, type PersonaKey } from './personas';
import { readPins, sessionKey, type AppName } from './apps';

export type AppKey = 'hr' | 'sc';
export const APP_BY_KEY: Record<AppKey, AppName> = { hr: 'practice-hr', sc: 'shift-central' };

/** A fresh session for a persona in one app. Runs login.py on every call, so
 *  nothing is cached or shared (the apps must be started first: the clock
 *  anchor has to exist). */
export function login(persona: string, app: string): { name: string; value: string; port: number } {
  const p = PERSONAS[persona as PersonaKey];
  if (!p) throw new Error(`Unknown persona "${persona}". Choose one of: ${Object.keys(PERSONAS).join(', ')}`);
  if (app !== 'hr' && app !== 'sc') throw new Error(`App must be hr or sc, not "${app}"`);
  const full = APP_BY_KEY[app];
  const value = sessionKey(full, p.email, p.allTeams);
  return { name: 'sessionid', value, port: readPins()[full].port };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const [persona, app] = process.argv.slice(2);
    const c = login(persona, app);
    console.log(`${c.name}=${c.value}`);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
