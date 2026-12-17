import type { Locator, Page } from '@playwright/test';
import { expect } from './fixtures';
import { adminSaves, type AsPersona } from './hr-admin';
import { appShell, runSync } from './apps';
import { PERSONAS } from './personas';

// Shift Central leave steps shared by the rules scenarios, each done through
// the app's own screens as the persona named.

export const DESKTOP = { width: 1280, height: 800 };
/** Dialogs scroll inside 88% of the window: a tall window shows them whole. */
export const TALL = { width: 1280, height: 1700 };

/** Runs an action that makes the page load again, and waits for the new page. */
export async function reloads(page: Page, action: () => Promise<unknown>): Promise<void> {
  await Promise.all([page.waitForEvent('load'), action()]);
}

/** Moves focus out of the form, so no box shows a focus ring or a selection. */
export const blur = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

/** Morgan Ellis (pm) in Shift Central. */
export async function morgan(asPersona: AsPersona): Promise<Page> {
  const page = await asPersona('pm', 'sc');
  await page.setViewportSize(DESKTOP);
  return page;
}

/** Opens someone's profile pop-up from the Staff list, on a tab. */
export async function openProfile(page: Page, name: string, tab?: string): Promise<Locator> {
  await page.setViewportSize({ width: 1280, height: 3000 });
  await page.goto('/staff/');
  await page.getByRole('link', { name, exact: true }).first().click();
  const dialog = page.locator('.dialog');
  await expect(dialog.getByText(new RegExp(`^${name}.s profile$`))).toBeVisible();
  if (tab) {
    await dialog.getByRole('link', { name: tab }).click();
    await expect(dialog.locator('section.statement')).toBeVisible();
    await page.waitForLoadState('networkidle');
  }
  return dialog;
}

/** A rect round a pop-up's own box, from `top` to `bottom` inside it. */
export async function dialogRect(dialog: Locator, top: Locator, bottom: Locator, pad = 6) {
  // The pop-up can still be drawing its tab: wait until all three are there.
  for (const l of [dialog, top, bottom]) await expect(l).toBeVisible();
  const d = (await dialog.boundingBox())!;
  const t = (await top.boundingBox())!;
  const b = (await bottom.boundingBox())!;
  return { x: d.x, y: t.y - pad, width: d.width, height: b.y + b.height + pad - (t.y - pad) };
}

/** A rect round a pop-up with a margin, so a badge just outside it is not cut
 *  off. The page behind is hidden for the picture, so the margin is plain. */
export async function aroundDialog(dialog: Locator, margin = 20) {
  await dialog.page().evaluate(() => {
    for (const el of Array.from(document.body.children) as HTMLElement[]) {
      if (!el.querySelector('.dialog') && !el.matches('.dialog') && !el.hasAttribute('data-capture-highlight')) el.style.visibility = 'hidden';
    }
  });
  const d = (await dialog.boundingBox())!;
  return { x: d.x - margin, y: d.y - margin, width: d.width + 2 * margin, height: d.height + 2 * margin };
}

/** On the profile's Pay & time off tab: a year's two typed allowances, with the
 *  reason, saved with Update profile. Hours as plain numbers ("138"). */
export async function typeAllowance(profile: Locator, year: number, annual: string, bankHoliday: string, reason: string): Promise<void> {
  await profile.getByLabel(`Annual leave allowance ${year} (hours)`).fill(annual);
  await profile.getByLabel(`Bank holiday allowance ${year} (hours)`).fill(bankHoliday);
  await profile.getByLabel('Reason for the change').fill(reason);
  await profile.getByRole('button', { name: 'Update profile' }).click();
  await expect(profile.getByText(`Annual leave allowance ${year} (hours)`)).toBeVisible();
}

/** Jo sets a contract type's usual leave terms in Practice HR's admin: a base
 *  (days for an hours type, weeks for a sessions type) and any steps, as
 *  [after complete years, total]. The demo types come with none. */
export async function setUsualTerms(
  asPersona: AsPersona,
  type: string,
  base: string,
  steps: readonly (readonly [string, string])[] = [],
): Promise<void> {
  const page = await asPersona('hr', 'hr');
  await page.goto('/admin/people/contracttype/');
  await page.getByRole('link', { name: type, exact: true }).click();
  await expect(page.locator('#id_leave_base')).toBeVisible();
  await page.locator('#id_leave_base').fill(base);
  const add = page.getByRole('link', { name: 'Add another Step' }).first();
  for (const [n, [after, total]] of steps.entries()) {
    await add.click();
    await page.locator(`#id_leave_steps-${n}-after_years`).fill(after);
    await page.locator(`#id_leave_steps-${n}-total`).fill(total);
  }
  await adminSaves(page);
  await expect(page.getByText('was changed successfully')).toBeVisible();
  await page.close();
}

/** Grace Tanaka's contract gets a sick pay scheme in Practice HR (the People
 *  guide's example: from 0 years 1 month full and 1 month half pay, from 1
 *  year 2 and 2, from 5 years 6 and 6), then Shift Central reads it, as the
 *  15-minute sync does. Capture-only: the demo seed gives nobody a scheme. */
export async function giveGraceSickPay(): Promise<void> {
  appShell(
    'practice-hr',
    [
      'import os',
      'from decimal import Decimal',
      'from people.models import Contract, ContractSickPayStep',
      'c = Contract.objects.get(employment__employee__work_email__iexact=os.environ["SCHEME_EMAIL"], to_date__isnull=True)',
      'for years, full, half in [(0, 1, 1), (1, 2, 2), (5, 6, 6)]:',
      '    ContractSickPayStep.objects.update_or_create(contract=c, after_years=years, defaults={"full_months": Decimal(full), "half_months": Decimal(half)})',
      'print(c.sick_pay_steps.count())',
    ].join('\n'),
    { SCHEME_EMAIL: PERSONAS.nurse.email },
  );
  await runSync();
}
