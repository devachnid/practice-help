import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const cfg = JSON.parse(readFileSync('vercel.json', 'utf8'));

describe('vercel.json', () => {
  it('builds the production site into dist with Astro', () => {
    expect(cfg.buildCommand).toBe('npm run build');
    expect(cfg.outputDirectory).toBe('dist');
    expect(cfg.framework).toBe('astro');
  });

  it('sends the security and noindex headers on every path', () => {
    const rule = cfg.headers.find((h: { source: string }) => h.source === '/(.*)');
    expect(rule).toBeTruthy();
    const map = Object.fromEntries(rule.headers.map((h: { key: string; value: string }) => [h.key, h.value]));
    expect(map['X-Robots-Tag']).toBe('noindex, nofollow');
    expect(map['X-Content-Type-Options']).toBe('nosniff');
    expect(map['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(map['Permissions-Policy']).toBe('camera=(), microphone=(), geolocation=()');
    expect(map['Content-Security-Policy']).toBe("frame-ancestors 'none'");
    expect(map['Strict-Transport-Security']).toBe('max-age=63072000');
  });
});
