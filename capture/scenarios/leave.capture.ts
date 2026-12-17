import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { CLIP_HOLD_BEFORE, clip, clipCaption, clipResult, clipStep, highlight, highlightBoth, shot, spanRect } from '../helpers';
import { appShell, resetApps, runSync, stopApps } from '../apps';
import { PERSONAS } from '../personas';

// Every test starts from the snapshot, so none depends on another's requests.
// Seed data used: Sophie's approved Holiday 5 to 9 April and her Sick leave
// 9 to 10 February; Liam's Holiday 12 to 16 April (he works Monday to Thursday).
test.beforeEach(async () => {
  test.setTimeout(180_000);
  await resetApps();
});
test.afterAll(async () => {
  await stopApps();
});

/** Runs an action that makes the page submit itself, and waits for the new page. */
async function reloads(page: Page, action: () => Promise<unknown>): Promise<void> {
  await Promise.all([page.waitForEvent('load'), action()]);
}

/** Sophie asks for whole days through the request page, as staff do. */
async function requestDays(page: Page, first: string, last: string): Promise<void> {
  await page.goto('/time-off/request/');
  await page.getByLabel('Type of time off').selectOption({ label: 'Holiday' });
  await page.getByLabel('First day off').fill(first);
  await reloads(page, () => page.getByLabel('Last day off').fill(last));
  await expect(page.locator('.preview-table')).toBeVisible();
}

const bookingsTable = (page: Page) => page.locator('main table').last();

test('request-leave: a whole day, a half day and by the hour, then sent', async ({ asPersona }) => {
  // The clip: one day (Thu 18 March, rota 08:00 to 16:15 with a 45 minute break)
  // as a whole day, a morning, then 14:00 to 16:15.
  await clip(
    'leave/request-leave-1',
    async (page) => {
      // Each change is outlined with a caption that matches the page's step, held,
      // made, and then its result is outlined and held (the owner found the first,
      // 10-second version too fast to follow).
      await page.goto('/time-off/request/');
      const type = page.getByLabel('Type of time off');
      const first = page.getByLabel('First day off');
      const last = page.getByLabel('Last day off');
      const include = page.getByLabel('Days to include');
      const table = page.locator('.preview-table');
      await clipCaption(page, 'Request time off: one day, Thursday 18 March');
      await page.waitForTimeout(CLIP_HOLD_BEFORE);
      await clipStep(page, type, '2. Choose the Type of time off: Holiday', () => type.selectOption({ label: 'Holiday' }));
      await clipStep(page, first, '3. First day off: 18 March', () => first.fill('2027-03-18'));
      await clipStep(page, last, '3. Last day off: the same date, for one day', () =>
        reloads(page, () => last.fill('2027-03-18')),
      );
      await expect(table).toContainText('7 h 30 min');
      await clipResult(page, table, 'A whole day costs 7 h 30 min');
      await clipStep(page, include, '4. Days to include: Morning', () =>
        reloads(page, () => include.selectOption({ label: 'Morning' })),
      );
      await expect(table).toContainText('3 h 45 min');
      await clipResult(page, table, 'A morning costs 3 h 45 min');
      const start = page.getByLabel('Start');
      const finish = page.getByLabel('Finish');
      await clipStep(page, start, '4. For Times, give the Start: 14:00', () => reloads(page, () => start.fill('14:00')));
      await clipStep(page, finish, '4. …and the Finish: 16:15', () => reloads(page, () => finish.fill('16:15')));
      await clipStep(page, include, '4. Days to include: Times', () =>
        reloads(page, () => include.selectOption({ label: 'Times' })),
      );
      await expect(table).toContainText('2 h 15 min');
      await clipResult(page, table, '14:00 to 16:15 costs 2 h 15 min');
      await clipResult(page, page.getByRole('button', { name: 'Send request' }), '5. Check the cost, then Send request', 3200);
    },
    'employee',
    'sc',
  );

  // A week, Monday 15 to Friday 19 March, ready to send.
  const page = await asPersona('employee', 'sc');
  await requestDays(page, '2027-03-15', '2027-03-19');
  const form = page.locator('form.request-form');
  const send = page.getByRole('button', { name: 'Send request' });
  // The button spans the form: the badge goes inside it, left of the centred label.
  const rect = await spanRect(page, form, form);
  await highlight(page, send, '5', { inside: true });
  await shot(page, 'leave/request-leave-2', { rect });

  // Sent: My leave lists it as waiting.
  await page.setViewportSize({ width: 1280, height: 800 });
  await reloads(page, () => send.click());
  await expect(page).toHaveURL(/\/time-off\/mine\/$/);
  const row = bookingsTable(page).getByRole('row', { name: /Waiting for approval/ });
  await expect(row).toBeVisible();
  const rect3 = await spanRect(page, bookingsTable(page), bookingsTable(page));
  await highlight(page, row);
  await shot(page, 'leave/request-leave-3', { rect: rect3 });
});

test('cancel-or-change-leave: ask to cancel approved leave', async ({ asPersona }) => {
  const page = await asPersona('employee', 'sc');
  await page.goto('/time-off/mine/');
  const table = bookingsTable(page);
  const row = table.getByRole('row', { name: /Holiday/ });
  const ask = row.getByRole('link', { name: 'Request cancellation' });
  const rect1 = await spanRect(page, table, table);
  // The View link is just to its left: badge at the right, outline close in.
  await highlight(page, ask, '2', { side: 'right', offset: 0 });
  await shot(page, 'leave/cancel-or-change-leave-1', { rect: rect1 });

  await page.setViewportSize({ width: 1280, height: 800 });
  await ask.click();
  const dialog = page.locator('.dialog');
  await expect(dialog.getByText('Ask to cancel time off')).toBeVisible();
  await dialog.getByLabel('Note').fill('My plans have changed.');
  await highlight(page, dialog.getByRole('button', { name: 'Ask to cancel' }), '3');
  await shot(page, 'leave/cancel-or-change-leave-2', { clip: dialog });

  await reloads(page, () => dialog.getByRole('button', { name: 'Ask to cancel' }).click());
  const asked = bookingsTable(page).getByRole('row', { name: /Cancellation requested/ });
  await expect(asked).toBeVisible();
  const rect3 = await spanRect(page, bookingsTable(page), bookingsTable(page));
  await highlight(page, asked);
  await shot(page, 'leave/cancel-or-change-leave-3', { rect: rect3 });
});

test('read-your-leave-statement: the summary, the lines, and a part-time example', async ({ asPersona }) => {
  // A request waiting (Thu 18 March), so the statement shows Requested and Available to request.
  const page = await asPersona('employee', 'sc');
  await requestDays(page, '2027-03-18', '2027-03-18');
  await reloads(page, () => page.getByRole('button', { name: 'Send request' }).click());
  await expect(page).toHaveURL(/\/time-off\/mine\/$/);

  // The summary, in a narrower window so its short lines read at a useful size.
  await page.setViewportSize({ width: 900, height: 800 });
  const statement = page.locator('section.statement');
  const summary = statement.locator('dl.defs');
  const rect1 = await spanRect(page, statement.locator('form.filters'), summary);
  const remaining = summary.locator('dt', { hasText: 'Annual leave remaining' });
  // The lines are packed tight: a 1 px offset keeps the outline in the gap between them.
  await highlightBoth(page, remaining, remaining.locator('xpath=following-sibling::dd[1]'), undefined, { offset: 1 });
  await shot(page, 'leave/read-your-leave-statement-1', { rect: rect1 });

  await page.setViewportSize({ width: 1280, height: 800 });
  const lines = statement.locator('table').first();
  const rect2 = await spanRect(page, lines, statement.locator('table').nth(1));
  await highlight(page, lines.getByRole('row', { name: /Requested/ }));
  await shot(page, 'leave/read-your-leave-statement-2', { rect: rect2 });

  // Liam Doyle, 30 hours over Monday to Thursday: his Friday off costs nothing.
  const liam = await asPersona('parttime', 'sc');
  await liam.goto('/time-off/mine/');
  const liamLines = liam.locator('section.statement table').first();
  await expect(liamLines).toContainText('Fri 16 Apr: Holiday (annual, no shift)');
  const rect3 = await spanRect(liam, liamLines, liamLines);
  await highlight(liam, liamLines.getByRole('row', { name: /Fri 16 Apr/ }));
  await shot(liam, 'leave/read-your-leave-statement-3', { rect: rect3 });
});

test('check-your-sick-pay: the Sick pay block and a sickness entry', async ({ asPersona }) => {
  // Sophie's contract gets a sick pay scheme in Practice HR (the example in its
  // People guide), then Shift Central reads it, as the 15-minute sync does.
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
    { SCHEME_EMAIL: PERSONAS.employee.email },
  );
  await runSync();

  const page = await asPersona('employee', 'sc');
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto('/time-off/mine/');
  const block = page.locator('section.sick-pay');
  await expect(block.getByText('Full pay left')).toBeVisible();
  const rect = await spanRect(page, page.getByText(/^Sickness: /), block);
  await highlight(page, block.locator('dl.defs'));
  await shot(page, 'leave/check-your-sick-pay-1', { rect });

  await page.setViewportSize({ width: 1280, height: 800 });
  const sick = bookingsTable(page).getByRole('row', { name: /Sick leave/ });
  await sick.getByRole('link', { name: 'View' }).click();
  const dialog = page.locator('.dialog');
  const split = dialog.locator('.sick-pay-split');
  await expect(split).toBeVisible();
  // From the type to the days: the seed's own "Decided by" line is left out.
  const rect2 = await spanRect(page, split, dialog.locator('.preview-table'));
  await highlight(page, split);
  await shot(page, 'leave/check-your-sick-pay-2', { rect: rect2 });
});
