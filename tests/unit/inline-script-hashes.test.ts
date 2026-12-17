import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { addInlineScriptHashes } from '../../integrations/inline-script-hashes.mjs';

const hash = (s: string) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
const meta = (policy: string) => `<meta http-equiv="content-security-policy" content="${policy}">`;
const POLICY = "img-src 'self'; script-src 'self' 'sha256-abc='; style-src 'self';";

describe('addInlineScriptHashes', () => {
  it('hashes inline scripts, including ones with attributes', () => {
    const html = `<head>${meta(POLICY)}<script>a()</script><script aria-hidden="true">b()</script></head>`;
    const out = addInlineScriptHashes(html);
    expect(out).toContain(hash('a()'));
    expect(out).toContain(hash('b()'));
    expect(out).toContain("'sha256-abc='");
    expect(out).toContain("style-src 'self';");
  });

  it('does not hash scripts with a src', () => {
    const html = `<head>${meta(POLICY)}<script type="module" src="/x.js"></script><script>a()</script></head>`;
    const out = addInlineScriptHashes(html);
    expect(out).toContain(hash('a()'));
    expect(out).not.toContain(hash(''));
  });

  it('is idempotent', () => {
    const html = `<head>${meta(POLICY)}<script>a()</script></head>`;
    const once = addInlineScriptHashes(html);
    expect(addInlineScriptHashes(once)).toBe(once);
  });

  it('throws when inline scripts have no CSP meta', () => {
    expect(() => addInlineScriptHashes('<head><script>a()</script></head>', 'p.html')).toThrow(/p\.html.*no CSP/);
  });

  it('throws when the CSP meta has no script-src', () => {
    const html = `<head>${meta("img-src 'self';")}<script>a()</script></head>`;
    expect(() => addInlineScriptHashes(html)).toThrow(/script-src/);
  });

  it('leaves pages without inline scripts alone', () => {
    const html = `<head><script src="/x.js"></script></head>`;
    expect(addInlineScriptHashes(html)).toBe(html);
  });
});
