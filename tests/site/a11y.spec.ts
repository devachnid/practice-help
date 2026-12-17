import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Later tasks add one page of each kind to this list.
const PAGES = ['/', '/_fixtures/components/'];

for (const scheme of ['light', 'dark'] as const) {
  for (const url of PAGES) {
    test(`${url} has no axe violations (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.addInitScript((s) => localStorage.setItem('starlight-theme', s), scheme);
      await page.goto(url);
      await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      // Starlight's own search button is named "Search" but shows the Ctrl K hint too. That is upstream
      // markup we do not own, so this one rule is allowed on that one node; anything else fails.
      const violations = results.violations
        .map((v) => ({ ...v, nodes: v.nodes.filter((n) => !(v.id === 'label-content-name-mismatch' && n.target.join(' ') === 'button[data-open-modal=""]')) }))
        .filter((v) => v.nodes.length > 0);
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    });
  }
}
