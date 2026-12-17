import { describe, expect, it } from 'vitest';
import { fixtureLookupScript } from '../../capture/register-lookups';

// The capture pictures a registration after a lookup without fetching the
// register: Practice HR's own lookup service runs with the one function that
// would fetch (registers.adapters.lookup) replaced by a fixed result.
describe('fixtureLookupScript', () => {
  const lines = fixtureLookupScript().split('\n');
  const at = (pattern: RegExp) => lines.findIndex((l) => pattern.test(l));

  it('replaces adapters.lookup before the lookup service runs', () => {
    const replaced = at(/^adapters\.lookup = lambda /);
    const run = at(/lookups\.run\(/);
    expect(replaced).toBeGreaterThan(-1);
    expect(run).toBeGreaterThan(replaced);
  });

  it('never touches the module that fetches pages', () => {
    expect(fixtureLookupScript()).not.toMatch(/registers\.http|import http|urllib|requests/);
  });
});
