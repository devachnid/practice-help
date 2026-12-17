import { pathToFileURL } from 'node:url';
import { PERSONAS, type PersonaKey } from './personas';
import { sessionKey } from './apps';

/** `npm run login -- <persona> <hr|sc>`: prints the cookie name and value. */
export function login(persona: string, app: string): { name: string; value: string; port: number } {
  const p = PERSONAS[persona as PersonaKey];
  if (!p) throw new Error(`Unknown persona "${persona}". Choose one of: ${Object.keys(PERSONAS).join(', ')}`);
  if (app !== 'hr' && app !== 'sc') throw new Error(`App must be hr or sc, not "${app}"`);
  const full = app === 'hr' ? 'practice-hr' : 'shift-central';
  const value = sessionKey(full, p.email, p.allTeams);
  return { name: 'sessionid', value, port: app === 'hr' ? 8322 : 8323 };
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
