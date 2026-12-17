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
        // Starlight's own search button: its name is "Search" but the visible text also shows the Ctrl K hint.
        // Upstream markup we do not own; every other rule still applies to it.
        .disableRules(['label-content-name-mismatch'])
        .analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    });
  }
}
