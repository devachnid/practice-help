import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { highlight, shot, spanRect } from '../helpers';
import { resetApps, stopApps } from '../apps';

// Every test starts from the snapshot. What a test needs that the seed does not
// have (an open shift, a message) a manager makes in that test, through the app.
test.beforeEach(async () => {
  test.setTimeout(180_000);
  await resetApps();
});
test.afterAll(async () => {
  await stopApps();
});

/** Waits for a dialog's form to answer {"refresh": true} and the page to reload. */
async function submitsAndReloads(page: Page, action: () => Promise<unknown>): Promise<void> {
  await Promise.all([page.waitForEvent('load'), action()]);
}

test('see-your-shifts: the grid with your row on top, and the phone list', async ({ asPersona, phone }) => {
  const page = await asPersona('employee', 'sc');
  await page.goto('/rota/');
  const sophie = page.locator('tr[data-person]', { hasText: 'Sophie Brennan' });
  await expect(sophie).toBeVisible();

  // Options > My shifts on top, saved for Sophie alone.
  await page.getByRole('link', { name: 'Options' }).click();
  const dialog = page.locator('.dialog');
  const onTop = dialog.getByLabel('My shifts on top');
  await onTop.check();
  // The dialog's top part: the tick boxes, down to Hide staff with no shifts.
  const rect1 = await spanRect(page, dialog, dialog.getByLabel('Hide staff with no shifts'), 0);
  rect1.height += 16;
  await highlight(page, onTop.locator('xpath=..'), '2');
  await shot(page, 'shifts/see-your-shifts-1', { rect: rect1 });
  // On the rota the grid redraws itself in place (no page load).
  await dialog.getByRole('button', { name: 'Save options' }).click();
  await expect(dialog).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 800 });

  const rows = page.locator('tr[data-person]');
  await expect(rows.first()).toContainText('Sophie Brennan');
  await highlight(page, rows.first());
  await shot(page, 'shifts/see-your-shifts-2');

  // On a phone: a card for each day, your own shift first.
  const mobile = await phone('employee', 'sc');
  await mobile.goto('/rota/');
  const today = mobile.locator('.rota-phone-day.is-today');
  await expect(today).toBeVisible();
  await today.locator('summary', { hasText: 'Whole team' }).click();
  await highlight(mobile, today.locator('.rota-phone-mine'));
  await shot(mobile, 'shifts/see-your-shifts-3');
});

test('claim-an-open-shift: the card, the Claim dialog and the claim made', async ({ asPersona }) => {
  // Rosa Delgado (Reception manager) posts a Saturday morning for Reception.
  const rosa = await asPersona('allteams', 'sc');
  await rosa.goto('/rota/open/');
  await rosa.getByRole('link', { name: 'Post an open shift +' }).click();
  const post = rosa.locator('.dialog');
  await post.getByLabel('Owning team').selectOption({ label: 'Reception' });
  await post.getByLabel('Day').fill('2027-03-13');
  await post.getByLabel('Start').fill('09:00');
  await post.getByLabel('Finish').fill('12:00');
  await post.getByLabel('Department').selectOption({ label: 'Reception AG' });
  await post.getByLabel('Comment').fill('Saturday flu clinic');
  await post.getByRole('checkbox', { name: 'Reception', exact: true }).check();
  await submitsAndReloads(rosa, () => post.getByRole('button', { name: 'Post it' }).click());
  await expect(rosa.locator('.open-card', { hasText: 'Saturday flu clinic' })).toBeVisible();

  // Sophie claims it.
  const page = await asPersona('employee', 'sc');
  await page.goto('/rota/open/');
  const card = page.locator('.open-card', { hasText: 'Saturday flu clinic' });
  const claim = card.getByRole('link', { name: 'Claim' });
  await expect(claim).toBeVisible();
  const cards = page.locator('.open-cards');
  const rect1 = await spanRect(page, cards, cards);
  await highlight(page, claim, '2');
  await shot(page, 'shifts/claim-an-open-shift-1', { rect: rect1 });

  await page.setViewportSize({ width: 1280, height: 800 });
  await claim.click();
  const dialog = page.locator('.dialog');
  await expect(dialog.getByText('Claim this shift')).toBeVisible();
  await dialog.getByLabel('Overtime – paid').check();
  await dialog.getByLabel('Note for the manager').fill('Happy to do this one.');
  await highlight(page, dialog.getByRole('button', { name: 'Claim it' }), '4');
  await shot(page, 'shifts/claim-an-open-shift-2', { clip: dialog });

  await submitsAndReloads(page, () => dialog.getByRole('button', { name: 'Claim it' }).click());
  const claimed = page.locator('.open-card', { hasText: 'Saturday flu clinic' });
  await expect(claimed.getByText("You've claimed this.")).toBeVisible();
  const rect3 = await spanRect(page, claimed, claimed);
  await highlight(page, claimed.getByRole('button', { name: 'Withdraw my claim' }));
  await shot(page, 'shifts/claim-an-open-shift-3', { rect: rect3 });
});

test('read-messages-and-notices: the inbox, a message and the notice board', async ({ asPersona }) => {
  // Rosa Delgado writes to the Reception team.
  const rosa = await asPersona('allteams', 'sc');
  await rosa.goto('/messages/sent/');
  await rosa.getByRole('link', { name: 'Send a message +' }).click();
  const send = rosa.locator('.dialog');
  await send.getByLabel('Subject').fill('Easter rota is out');
  await send.getByLabel('Message').fill(
    'The rota for Easter week is on Shift Central now.\n\nIf you need to swap a shift, come and see me by Friday.\n\nRosa',
  );
  await send.getByRole('checkbox', { name: 'Reception', exact: true }).check();
  await send.getByRole('button', { name: 'Send' }).click();
  await expect(send.getByText(/^Sent to \d+ people\.$/)).toBeVisible();

  // Sophie's inbox: the new message is unread (bold), and Messages shows a count.
  const page = await asPersona('employee', 'sc');
  await page.goto('/messages/');
  const row = page.getByRole('row', { name: /Easter rota is out/ });
  await expect(row).toBeVisible();
  await highlight(page, row, '2');
  await shot(page, 'shifts/read-messages-and-notices-1', { rect: { x: 0, y: 0, width: 1280, height: 420 } });

  await row.getByRole('link', { name: 'Easter rota is out' }).click();
  await expect(page.getByRole('heading', { name: 'Easter rota is out' })).toBeVisible();
  await shot(page, 'shifts/read-messages-and-notices-2', { rect: { x: 0, y: 0, width: 1280, height: 420 } });

  await page.goto('/notices/');
  await expect(page.locator('.notice-card').first()).toBeVisible();
  await shot(page, 'shifts/read-messages-and-notices-3', { rect: { x: 0, y: 0, width: 1280, height: 460 } });
});
