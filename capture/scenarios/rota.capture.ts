import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { clip, clipCaption, clipResult, clipStep, highlight, highlightBoth, keyHint, moveTo, shot, showPointer, spanRect } from '../helpers';
import { appShell, resetApps, stopApps } from '../apps';

// Rosa Delgado (Reception Manager, all-teams manager) builds the Reception rota.
// The seed gives Reception a rota for this week and the next four: Sophie and
// Liam alternate early (08:00) and late (10:15) weeks, Rosa is early, Tomasz
// works Tuesday and Thursday, Aisha Monday, Wednesday and Friday, and Aisha has
// approved holiday on Friday 12 March. Every test starts from the snapshot and
// makes what else it needs through the rota itself, as Rosa.
test.beforeEach(async () => {
  test.setTimeout(240_000);
  await resetApps();
});
test.afterAll(async () => {
  await stopApps();
});

const THIS_WEEK = '2027-03-01';
const NEXT_WEEK = '2027-03-08';

let receptionId: string | undefined;
/** The Reception team's id, for the rota's own team filter in the address. */
function reception(): string {
  receptionId ??= appShell('shift-central', 'from people.models import Team; print(Team.objects.get(name="Reception").pk)');
  return receptionId;
}

/** The rota for one week, filtered to Reception (as Filters › Teams does). */
async function receptionRota(page: Page, from: string): Promise<void> {
  await page.goto(`/rota/?from=${from}&team=${reception()}`);
  await expect(page.locator('tr[data-person]').first()).toBeVisible();
}

const row = (page: Page, name: string) => page.locator('tr[data-person]', { hasText: name });
const cell = (page: Page, name: string, day: string) => row(page, name).locator(`td[data-cell$=":${day}"]`);
const grid = (page: Page) => page.locator('.rota-wrap');
const bar = (page: Page) => page.locator('#rota-bar');

/** Types a cell's text as Rosa would: select it, type, Enter. */
async function typeCell(page: Page, name: string, day: string, text: string, delay = 0): Promise<void> {
  await cell(page, name, day).click();
  await page.keyboard.type(text, { delay });
  await page.keyboard.press('Enter');
  await expect(page.locator('.rota-editor')).toHaveCount(0);
}

/** Selects a block by dragging across it, as a mouse user does. */
async function dragSelect(page: Page, from: Locator, to: Locator, steps = 10): Promise<void> {
  await moveTo(page, from, 5);
  await page.mouse.down();
  await moveTo(page, to, steps);
  await page.mouse.up();
}

/** Right-click a cell and open a submenu path, e.g. ['Add', 'Overtime']. */
async function menu(page: Page, target: Locator, path: string[]): Promise<Locator> {
  await target.click({ button: 'right' });
  const m = page.locator('.rota-menu');
  await expect(m).toBeVisible();
  for (const label of path) await m.getByRole('menuitem', { name: label, exact: true }).click();
  return m;
}

/** Waits for a dialog's form to answer {"refresh": true} and the page to reload. */
async function submitsAndReloads(page: Page, action: () => Promise<unknown>): Promise<void> {
  await Promise.all([page.waitForEvent('load'), action()]);
}

test('enter-shifts-on-the-grid: typing into a cell, then the clip', async ({ asPersona }) => {
  const page = await asPersona('allteams', 'sc');
  await receptionRota(page, THIS_WEEK);

  // Tomasz Kowal's Wednesday is empty: select it and start typing.
  await cell(page, 'Tomasz Kowal', '2027-03-03').click();
  await page.keyboard.type('8-1 Reception PMC');
  const editor = page.locator('.rota-editor');
  await expect(editor).toHaveValue('8-1 Reception PMC');
  await highlight(page, cell(page, 'Tomasz Kowal', '2027-03-03'), '3', { offset: 1 });
  await shot(page, 'rota/enter-shifts-on-the-grid-1', { clip: grid(page) });
  await page.keyboard.press('Escape'); // abandoned: the clip types it for real

  await clip(
    'rota/enter-shifts-on-the-grid-2',
    async (p) => {
      // Each change is outlined and captioned before it happens, then its result is held.
      await showPointer(p);
      await receptionRota(p, THIS_WEEK);
      const tomasz = cell(p, 'Tomasz Kowal', '2027-03-03');
      const aisha = cell(p, 'Aisha Rahman', '2027-03-02');
      await clipStep(p, tomasz, "Select Tomasz's empty Wednesday and type: 8-1 Reception PMC", async () => {
        await moveTo(p, tomasz);
        await typeCell(p, 'Tomasz Kowal', '2027-03-03', '8-1 Reception PMC', 110);
      });
      await expect(tomasz).toContainText('08:00–13:00');
      await clipResult(p, tomasz, 'It becomes 08:00–13:00 at Reception PMC');
      await clipStep(p, aisha, 'Times, a 30-minute break and a place: 9:00-17:30 30m Reception PMC', async () => {
        await moveTo(p, aisha);
        await typeCell(p, 'Aisha Rahman', '2027-03-02', '9:00-17:30 30m Reception PMC', 110);
      });
      await expect(aisha).toContainText('09:00–17:30');
      await p.mouse.move(700, 600, { steps: 10 }); // the pointer off the tiles for the last frame
      await clipResult(p, aisha, '09:00–17:30 with a 30-minute break', 3200);
    },
    'allteams',
    'sc',
  );
});

test('move-and-copy-shifts: drag a shift, then copy a week onto the next', async ({ asPersona }) => {
  const page = await asPersona('allteams', 'sc');
  await receptionRota(page, THIS_WEEK);

  // A still of the drag: Aisha's Friday shift on its way to Thursday, the
  // dashed outline where it will land.
  const fri = cell(page, 'Aisha Rahman', '2027-03-05');
  const thu = cell(page, 'Aisha Rahman', '2027-03-04');
  await fri.click();
  await moveTo(page, fri, 2);
  await page.mouse.down();
  await moveTo(page, thu, 8);
  await expect(thu).toHaveClass(/is-drop/);
  await shot(page, 'rota/move-and-copy-shifts-1', { clip: grid(page) });
  await page.mouse.up();
  await expect(thu).toContainText('10:15–18:30');
  await page.keyboard.press('Control+z'); // put it back for the clip
  await expect(fri).toContainText('10:15–18:30');

  await clip(
    'rota/move-and-copy-shifts-2',
    async (p) => {
      await showPointer(p);
      await receptionRota(p, THIS_WEEK);
      const from = cell(p, 'Aisha Rahman', '2027-03-05');
      const to = cell(p, 'Aisha Rahman', '2027-03-04');
      await clipStep(p, from, "Select Aisha's Friday shift", async () => {
        await moveTo(p, from);
        await from.click();
      });
      await clipStep(p, to, 'Drag it to Thursday and let go', async () => {
        await moveTo(p, from);
        await p.mouse.down();
        await moveTo(p, to, 45);
        await p.waitForTimeout(700);
        await p.mouse.up();
      });
      await expect(to).toContainText('10:15–18:30');
      await expect(from).not.toContainText('10:15');
      await p.mouse.move(700, 600, { steps: 10 });
      await clipResult(p, to, 'The shift is now on Thursday. Ctrl + Z undoes it', 3200);
    },
    'allteams',
    'sc',
  );

  // The clip moved Aisha's Friday to Thursday: drag it back, so the week copied below is the seeded one.
  await page.reload();
  await expect(thu).toContainText('10:15–18:30');
  await thu.click();
  await moveTo(page, thu, 2);
  await page.mouse.down();
  await moveTo(page, fri, 8);
  await page.mouse.up();
  await expect(fri).toContainText('10:15–18:30');
  await expect(thu).not.toContainText('10:15');

  // Next week, made empty for Reception first (selected and cleared with
  // Delete), so the copy is plain to see. Aisha's approved holiday on Friday
  // 12 March cannot be selected, so it stays.
  await receptionRota(page, NEXT_WEEK);
  await dragSelect(page, cell(page, 'Sophie Brennan', '2027-03-08'), cell(page, 'Aisha Rahman', '2027-03-14'));
  await page.keyboard.press('Delete');
  await expect(row(page, 'Sophie Brennan')).not.toContainText('Reception');
  await expect(row(page, 'Tomasz Kowal')).not.toContainText('Reception');

  // Copying a week reads the browser's clipboard: allowed in this test only.
  await clip(
    'rota/move-and-copy-shifts-3',
    async (p) => {
      await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      await showPointer(p);
      await receptionRota(p, THIS_WEEK);
      const monday = cell(p, 'Sophie Brennan', '2027-03-01');
      await clipStep(p, monday, 'Drag from the first Monday to the last Sunday to select the week', () =>
        dragSelect(p, monday, cell(p, 'Aisha Rahman', '2027-03-07'), 45),
      );
      await clipCaption(p, 'Ctrl + C copies it');
      await p.waitForTimeout(800);
      await keyHint(p, 'Ctrl + C');
      await p.keyboard.press('Control+c');
      await p.waitForTimeout(1400);
      const forward = p.getByRole('link', { name: 'Forward' });
      await clipStep(p, forward, 'Go Forward to next week', async () => {
        await moveTo(p, forward);
        await Promise.all([p.waitForEvent('load'), forward.click()]);
      });
      await expect(p.locator('tr[data-person]').first()).toBeVisible();
      const target = cell(p, 'Sophie Brennan', '2027-03-08');
      await clipStep(p, target, 'Select the first Monday, then Ctrl + V', async () => {
        await moveTo(p, target);
        await target.click();
        await p.waitForTimeout(600);
        await keyHint(p, 'Ctrl + V');
        await p.keyboard.press('Control+v');
      });
      await expect(cell(p, 'Tomasz Kowal', '2027-03-09')).toContainText('08:00–16:15');
      await expect(bar(p)).toContainText("1 leave day couldn't be pasted onto.");
      await p.mouse.move(700, 600, { steps: 10 });
      await clipResult(p, grid(p), 'The week is copied onto next week');
      await clipResult(p, bar(p), "Aisha's approved holiday is left as it is", 3200);
    },
    'allteams',
    'sc',
  );
});

test('use-a-rota-template: save a week, then apply it to the next', async ({ asPersona }) => {
  const page = await asPersona('allteams', 'sc');
  await receptionRota(page, THIS_WEEK);

  // The whole Reception week, Monday to Sunday, saved as a template.
  await dragSelect(page, cell(page, 'Sophie Brennan', '2027-03-01'), cell(page, 'Aisha Rahman', '2027-03-07'));
  await menu(page, cell(page, 'Aisha Rahman', '2027-03-07'), []);
  const save = page.locator('.rota-menu').getByRole('menuitem', { name: 'Save selection as template…' });
  await highlight(page, save, '2', { offset: 1 });
  await shot(page, 'rota/use-a-rota-template-1');
  await save.click();
  const dialog = page.locator('.dialog');
  await expect(dialog.getByText('Save as template')).toBeVisible();
  await dialog.getByLabel('Name').fill('Reception week, Sophie early');
  await highlight(page, dialog.getByRole('button', { name: 'Save template' }), '3');
  await shot(page, 'rota/use-a-rota-template-2', { clip: dialog });
  await dialog.getByRole('button', { name: 'Save template' }).click();
  await expect(dialog).toBeHidden();

  // Next week: select its first cell, then Templates › Apply.
  await receptionRota(page, NEXT_WEEK);
  await cell(page, 'Sophie Brennan', '2027-03-08').click();
  await page.getByRole('link', { name: 'Templates' }).click();
  const list = page.locator('.dialog');
  const tRow = list.getByRole('row', { name: /Reception week, Sophie early/ });
  await expect(tRow).toBeVisible();
  await highlight(page, tRow.getByRole('button', { name: 'Apply' }), '4', { offset: 0 });
  await shot(page, 'rota/use-a-rota-template-3', { clip: list });
  await tRow.getByRole('button', { name: 'Apply' }).click();
  // Aisha's approved holiday on Friday 12 March is left alone, and the dialog says so.
  const warning = list.getByText("1 leave day couldn't be pasted onto.");
  await expect(warning).toBeVisible();
  await highlight(page, warning, undefined, { offset: 2 });
  await shot(page, 'rota/use-a-rota-template-4', { clip: list });
  await list.getByRole('button', { name: 'Close' }).click();
  await page.reload();
  await expect(cell(page, 'Sophie Brennan', '2027-03-08')).toContainText('08:00–16:15');
});

test('mark-overtime: an extra morning for Tomasz, marked as paid overtime', async ({ asPersona }) => {
  const page = await asPersona('allteams', 'sc');
  await receptionRota(page, THIS_WEEK);
  // Tomasz (15 h, Tuesday and Thursday) covers Wednesday morning as well.
  const wed = cell(page, 'Tomasz Kowal', '2027-03-03');
  await typeCell(page, 'Tomasz Kowal', '2027-03-03', '8-1 Reception PMC');
  await expect(wed).toContainText('08:00–13:00');

  const m = await menu(page, wed, ['Add', 'Overtime']);
  const paid = m.getByRole('menuitem', { name: 'Paid', exact: true });
  await expect(paid).toBeVisible();
  await highlight(page, paid, '2', { offset: 1, side: 'right' });
  await shot(page, 'rota/mark-overtime-1');
  await paid.click();
  await expect(wed).toContainText('OT paid');

  const tomasz = row(page, 'Tomasz Kowal');
  await expect(tomasz.locator('.rota-hours')).toContainText('OT');
  await page.mouse.click(700, 700); // the selection off the tile, for the picture
  await highlight(page, wed.locator('.tile'), undefined, { offset: 2 });
  await highlight(page, tomasz.locator('th.rota-name'), undefined, { offset: 0 });
  await shot(page, 'rota/mark-overtime-2', { clip: grid(page) });

  // The Hours report: overtime in its own column.
  await page.goto('/reports/hours/?from=2027-03-01&to=2027-03-07');
  await page.getByLabel('Person').selectOption({ label: 'Tomasz Kowal' });
  await page.getByRole('button', { name: 'Refresh' }).click();
  await page.waitForLoadState('load');
  const table = page.locator('table').first();
  await expect(table).toContainText('5 h');
  await highlight(page, table.getByRole('columnheader', { name: 'Overtime' }), undefined, { offset: 2 });
  await shot(page, 'rota/mark-overtime-3', { rect: await spanRect(page, page.locator('main h2, main h3').first(), table) });
});

test('notify-staff-of-changes: two people changed, the Notify staff box', async ({ asPersona }) => {
  const page = await asPersona('allteams', 'sc');
  await receptionRota(page, THIS_WEEK);
  // Tomasz covers Wednesday morning; Aisha swaps Friday for Thursday.
  await typeCell(page, 'Tomasz Kowal', '2027-03-03', '8-1 Reception PMC');
  await typeCell(page, 'Aisha Rahman', '2027-03-04', '10:15-18:30 45m Reception PMC');
  await cell(page, 'Aisha Rahman', '2027-03-05').click();
  await page.keyboard.press('Delete');
  await expect(cell(page, 'Aisha Rahman', '2027-03-05')).not.toContainText('10:15');

  await page.reload(); // a fresh grid, so no cell is outlined; the count stays
  await expect(page.locator('tr[data-person]').first()).toBeVisible();
  const notify = page.locator('#notify-staff');
  await expect(notify).toHaveText(/Notify staff \(\s*2\s*\)/);
  await highlight(page, notify, undefined, { offset: 2 });
  await shot(page, 'rota/notify-staff-of-changes-1', { rect: { x: 220, y: 0, width: 1060, height: 420 } });

  await notify.click();
  const dialog = page.locator('.dialog');
  await expect(dialog.getByText('Aisha Rahman')).toBeVisible();
  await highlight(page, dialog.getByRole('button', { name: 'Send' }), '3', { offset: 2 });
  await shot(page, 'rota/notify-staff-of-changes-2', { clip: dialog });
});

test('post-an-open-shift-and-decide-claims: post, a claim, decide', async ({ asPersona }) => {
  const rosa = await asPersona('allteams', 'sc');
  await rosa.setViewportSize({ width: 1280, height: 1200 }); // room for the whole Post dialog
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
  await highlight(rosa, post.getByRole('button', { name: 'Post it' }), '5');
  await shot(rosa, 'rota/post-an-open-shift-and-decide-claims-1', { clip: post });
  await submitsAndReloads(rosa, () => post.getByRole('button', { name: 'Post it' }).click());
  await expect(rosa.locator('.open-card', { hasText: 'Saturday flu clinic' })).toBeVisible();

  // Sophie claims it as paid overtime.
  const sophie = await asPersona('employee', 'sc');
  await sophie.goto('/rota/open/');
  await sophie.locator('.open-card', { hasText: 'Saturday flu clinic' }).getByRole('link', { name: 'Claim' }).click();
  const claim = sophie.locator('.dialog');
  await claim.getByLabel('Overtime – paid').check();
  await claim.getByLabel('Note for the manager').fill('Happy to do this one.');
  await submitsAndReloads(sophie, () => claim.getByRole('button', { name: 'Claim it' }).click());

  // Rosa sees the claim on the card, with Decide.
  await rosa.reload();
  const card = rosa.locator('.open-card', { hasText: 'Saturday flu clinic' });
  const decide = card.locator('.open-claim', { hasText: 'Sophie Brennan' }).getByRole('link', { name: 'Decide' });
  await expect(decide).toBeVisible();
  const rect = await spanRect(rosa, card, card);
  await highlight(rosa, decide, undefined, { offset: 1 });
  await shot(rosa, 'rota/post-an-open-shift-and-decide-claims-2', { rect });
  await rosa.setViewportSize({ width: 1280, height: 800 });

  await decide.click();
  const dialog = rosa.locator('.dialog');
  await expect(dialog.getByRole('button', { name: 'Approve' })).toBeVisible();
  await highlight(rosa, dialog.getByRole('button', { name: 'Approve' }), '4');
  await shot(rosa, 'rota/post-an-open-shift-and-decide-claims-3', { clip: dialog });
  await submitsAndReloads(rosa, () => dialog.getByRole('button', { name: 'Approve' }).click());

  // Filled: under Filled and past, and on Sophie's rota.
  await rosa.locator('.open-past summary').click();
  const filled = rosa.locator('.open-past tr', { hasText: 'filled by Sophie Brennan' });
  await expect(filled).toBeVisible();
});

test('message-your-team: a message, who has read it, and a notice', async ({ asPersona }) => {
  const rosa = await asPersona('allteams', 'sc');
  await rosa.setViewportSize({ width: 1280, height: 1300 }); // room for the whole Send and Post dialogs
  await rosa.goto('/messages/sent/');
  await rosa.getByRole('link', { name: 'Send a message +' }).click();
  const send = rosa.locator('.dialog');
  await send.getByLabel('Subject').fill('Easter rota is out');
  await send.getByLabel('Message').fill(
    'The rota for Easter week is on Shift Central now.\n\nIf you need to swap a shift, come and see me by Friday.\n\nRosa',
  );
  await send.getByRole('checkbox', { name: 'Reception', exact: true }).check();
  await highlight(rosa, send.getByRole('button', { name: 'Send' }), undefined, { offset: 2 });
  await shot(rosa, 'rota/message-your-team-1', { clip: send });
  await send.getByRole('button', { name: 'Send' }).click();
  await expect(send.getByText(/^Sent to \d+ people\.$/)).toBeVisible();

  // Sophie, Liam and Aisha open it; Tomasz has not yet.
  for (const who of ['employee', 'parttime', 'latedesk'] as const) {
    const p = await asPersona(who, 'sc');
    await p.goto('/messages/');
    await p.getByRole('link', { name: 'Easter rota is out' }).click();
    await expect(p.getByRole('heading', { name: 'Easter rota is out' })).toBeVisible();
  }

  await rosa.goto('/messages/sent/');
  const sent = rosa.getByRole('row', { name: /Easter rota is out/ });
  await expect(sent.locator('td').last()).toHaveText(/Sophie, Liam, Aisha/);
  await highlight(rosa, sent.locator('td').last(), undefined, { offset: 2 });
  const rect2 = await spanRect(rosa, rosa.locator('table thead'), sent, 0);
  rect2.y = Math.max(0, rect2.y - 12);
  rect2.height += 22;
  rect2.width = 1280 - rect2.x; // to the window's edge, so the Read outline is whole
  await shot(rosa, 'rota/message-your-team-2', { rect: rect2 });
  await rosa.setViewportSize({ width: 1280, height: 1300 });

  // A notice for Reception, told by email.
  await rosa.goto('/notices/');
  await rosa.getByRole('link', { name: 'Post a notice +' }).click();
  const notice = rosa.locator('.dialog');
  await notice.getByLabel('Title').fill('New phone system on Monday');
  await notice.getByLabel('Text').fill('The new phones go live on Monday 8 March. Training is at 8:00 in the meeting room.');
  await notice.getByRole('checkbox', { name: 'Reception', exact: true }).check();
  await notice.getByLabel('Show until').fill('2027-03-12');
  const tell = notice.getByLabel('Also tell staff by email and notification');
  await tell.check();
  await highlight(rosa, tell.locator('xpath=..'), '5', { offset: 2 });
  await shot(rosa, 'rota/message-your-team-3', { clip: notice });
});

test('print-the-rota: Print on the menu, and the printed page', async ({ asPersona }) => {
  const page = await asPersona('allteams', 'sc');
  await receptionRota(page, THIS_WEEK);
  await menu(page, cell(page, 'Liam Doyle', '2027-03-03'), []);
  const print = page.locator('.rota-menu').getByRole('menuitem', { name: 'Print', exact: true });
  await highlight(page, print, '2', { offset: 1 });
  await shot(page, 'rota/print-the-rota-1');
  await page.keyboard.press('Escape');
  await expect(page.locator('.rota-menu')).toBeHidden();

  // What the printer gets: the app's print layout, without the menus (a fresh load, so no cell is selected).
  await receptionRota(page, THIS_WEEK);
  await page.emulateMedia({ media: 'print' });
  await shot(page, 'rota/print-the-rota-2', { clip: grid(page) });
  await page.emulateMedia({ media: 'screen' });
});
