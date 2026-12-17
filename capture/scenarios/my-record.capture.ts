import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { highlight, highlightBoth, shot, spanRect } from '../helpers';
import { appShell, resetApps, stopApps } from '../apps';
import { pdfUpload } from '../example-file';
import { PERSONAS } from '../personas';

// Practice HR, as Sophie Brennan (Receptionist). The demo seed records no checks,
// training, policies or documents, and needs none for any title. So each test first
// has Jo Whitaker (HR admin) set up what it needs, through Practice HR's own
// screens; every test starts from the snapshot and none depends on another.
test.beforeEach(async () => {
  test.setTimeout(240_000);
  await resetApps();
});
test.afterAll(async () => {
  await stopApps();
});

type AsPersona = (persona: 'hr' | 'employee' | 'allteams', app: 'hr') => Promise<Page>;

const SOPHIE = 'Sophie Brennan';

/** Runs an action that makes the page submit itself, and waits for the new page. */
async function reloads(page: Page, action: () => Promise<unknown>): Promise<void> {
  await Promise.all([page.waitForEvent('load'), action()]);
}

/** Jo opens a check type or course in the admin and adds Receptionist to its Positions. */
async function needForReceptionists(asPersona: AsPersona, list: 'checks/checktype' | 'training/course', name: string) {
  const page = await asPersona('hr', 'hr');
  await page.goto(`/admin/${list}/`);
  await page.getByRole('link', { name, exact: true }).click();
  await page.locator('#id_positions_from').selectOption({ label: 'Receptionist' });
  await page.locator('#id_positions_add').click();
  await reloads(page, () => page.getByRole('button', { name: 'Save', exact: true }).click());
  await expect(page.getByText('was changed successfully')).toBeVisible();
  await page.close();
}

/** Jo asks Sophie for evidence of a check (Checks > Ask for evidence). */
async function askForEvidence(asPersona: AsPersona, check: string) {
  const page = await asPersona('hr', 'hr');
  await page.goto('/admin/checks/check/');
  await page.getByRole('link', { name: 'Ask for evidence' }).click();
  await page.getByLabel('Person').selectOption({ label: SOPHIE });
  await page.getByLabel('Check').selectOption({ label: check });
  await reloads(page, () => page.getByRole('button', { name: 'Ask for evidence' }).click());
  await expect(page.getByText(`${SOPHIE} has been asked for their ${check} evidence.`)).toBeVisible();
  await page.close();
}

/** Jo adds a policy for everyone and issues its first version (today, 14 days to sign). */
async function issuePolicy(asPersona: AsPersona, title: string, label: string) {
  const page = await asPersona('hr', 'hr');
  await page.goto('/admin/documents/policy/add/');
  await page.getByLabel('Title').fill(title);
  await reloads(page, () => page.getByRole('button', { name: 'Save and continue editing' }).click());
  await page.getByRole('link', { name: 'Issue new version' }).click();
  await page.getByLabel('Label').fill(label);
  await page
    .locator('#id_upload')
    .setInputFiles(pdfUpload('example-policy.pdf', 'Example policy', [`${title} (${label})`, 'Not a real policy: for the help site pictures.']));
  await reloads(page, () => page.getByRole('button', { name: 'Issue this version' }).click());
  await expect(page.getByText(`${title} (${label}) issued.`)).toBeVisible();
  await page.close();
}

/** Jo records a check for Sophie in the admin (Checks > Add). */
async function recordCheck(asPersona: AsPersona, check: string, doneOn: string) {
  const page = await asPersona('hr', 'hr');
  await page.goto('/admin/checks/check/add/');
  await page.getByLabel('Employee').selectOption({ label: SOPHIE });
  await page.getByLabel('Check type').selectOption({ label: check });
  await page.getByLabel('Done on').fill(doneOn);
  await page.getByLabel('Outcome').selectOption({ label: 'Clear' });
  await reloads(page, () => page.getByRole('button', { name: 'Save', exact: true }).click());
  await expect(page.getByText('was added successfully')).toBeVisible();
  await page.close();
}

/** Jo records a course Sophie has done, on her training page (Training matrix > her name). */
async function recordTraining(asPersona: AsPersona, course: string, doneOn: string) {
  const page = await asPersona('hr', 'hr');
  await page.goto('/training/matrix/');
  await page.getByRole('link', { name: SOPHIE }).click();
  await page.getByLabel('Course').selectOption({ label: course });
  await page.getByLabel('Date done').fill(doneOn);
  await reloads(page, () => page.getByRole('button', { name: 'Record' }).click());
  await expect(page.getByText(`${course} recorded for ${SOPHIE}.`)).toBeVisible();
  await page.close();
}

/** Jo adds a file to Sophie's record that she may see (Files > Add). */
async function addDocument(asPersona: AsPersona, category: string, title: string) {
  const page = await asPersona('hr', 'hr');
  await page.goto('/admin/documents/file/add/');
  await page.getByLabel('Employee').selectOption({ label: SOPHIE });
  await page.getByLabel('Category').selectOption({ label: category });
  await page.getByLabel('Title').fill(title);
  await page.locator('#id_upload').setInputFiles(pdfUpload('example-contract.pdf', 'Example contract', ['Not a real contract: for the help site pictures.']));
  await reloads(page, () => page.getByRole('button', { name: 'Save', exact: true }).click());
  await expect(page.getByText('was added successfully')).toBeVisible();
  await page.close();
}

/** Sophie in Practice HR, without the passkey offer (the snooze its Not now button sets). */
async function sophie(asPersona: AsPersona, width = 1280): Promise<Page> {
  const page = await asPersona('employee', 'hr');
  await page.addInitScript(() => localStorage.setItem('rota-passkey-snooze', '99999999999999'));
  await page.setViewportSize({ width, height: 800 });
  return page;
}

/** A Training-card rect cut just above "Record training you have done", which
 *  follows the table with no gap (the cut is in the heading's top leading). */
async function trainingTableRect(page: Page, top: ReturnType<Page['locator']>) {
  const training = card(page, 'Training');
  const rect = await spanRect(page, top, training.locator('table'), 8);
  const h3 = await training.locator('h3').boundingBox();
  return { ...rect, height: h3!.y + 3 - rect.y };
}

const card = (page: Page, heading: string) =>
  page.locator('section.card', { has: page.getByRole('heading', { name: heading, exact: true }) });
const flash = (page: Page) => page.locator('.flashes .flash').first();

test('see-your-hr-record: details, checks, training and documents', async ({ asPersona }) => {
  await needForReceptionists(asPersona, 'checks/checktype', 'References');
  await recordCheck(asPersona, 'References', '2018-09-10');
  await needForReceptionists(asPersona, 'training/course', 'Basic life support');
  await needForReceptionists(asPersona, 'training/course', 'Fire safety');
  await recordTraining(asPersona, 'Basic life support', '2026-11-12');
  await addDocument(asPersona, 'Contract', 'Contract of employment');

  const page = await sophie(asPersona);
  await page.goto('/people/me/');
  await expect(page.locator('#passkey-nudge')).toBeHidden();
  const details = page.locator('section.card').first();
  const rect1 = await spanRect(page, page.locator('header, .topbar, nav').first(), details);
  // No badge: there is no room above the menu, and inside it would cover the label.
  await highlight(page, page.getByRole('link', { name: 'My record', exact: true }).first());
  await shot(page, 'my-record/see-your-hr-record-1', { rect: { ...rect1, y: 0, height: rect1.height + rect1.y } });

  const checks = card(page, 'Checks');
  const training = card(page, 'Training');
  const rect2 = await trainingTableRect(page, checks);
  await shot(page, 'my-record/see-your-hr-record-2', { rect: rect2 });

  const docs = card(page, 'Documents');
  const rect3 = await spanRect(page, docs, docs);
  await highlight(page, docs.getByRole('link', { name: 'Download' }), '3');
  await shot(page, 'my-record/see-your-hr-record-3', { rect: rect3 });

  const personal = card(page, 'Personal details');
  await personal.getByLabel('Phone').fill('07700 900123');
  const rect4 = await spanRect(page, personal, personal);
  await highlight(page, personal.getByRole('button', { name: 'Save' }), '4');
  await shot(page, 'my-record/see-your-hr-record-4', { rect: rect4 });
  await reloads(page, () => personal.getByRole('button', { name: 'Save' }).click());
  await expect(flash(page)).toHaveText('Saved.');
});

test('read-and-sign-a-policy: Policies, the sign page, and signed', async ({ asPersona }) => {
  // Signing asks for the password again: Sophie is given one first (capture-only),
  // before her session is made, so changing it does not sign her out.
  const password = 'capture-only-signing-password';
  appShell(
    'practice-hr',
    [
      'import os',
      'from django.contrib.auth import get_user_model',
      'u = get_user_model().objects.get(email__iexact=os.environ["SIGN_EMAIL"])',
      'u.set_password(os.environ["SIGN_PASSWORD"]); u.save()',
      'print(u.pk)',
    ].join('\n'),
    { SIGN_EMAIL: PERSONAS.employee.email, SIGN_PASSWORD: password },
  );
  await issuePolicy(asPersona, 'Chaperone policy', 'v1');

  const page = await sophie(asPersona, 1000);
  await page.goto('/documents/policies/');
  const table = page.locator('main section.card');
  const row = table.getByRole('row', { name: /Chaperone policy/ });
  await expect(row).toContainText('Awaiting signature');
  const rect1 = await spanRect(page, page.locator('main h1'), table);
  await highlight(page, row.getByRole('link', { name: 'Sign' }), '3');
  await shot(page, 'my-record/read-and-sign-a-policy-1', { rect: rect1 });

  await page.setViewportSize({ width: 1000, height: 800 });
  await row.getByRole('link', { name: 'Sign' }).click();
  await expect(page.getByRole('heading', { name: 'Sign Chaperone policy' })).toBeVisible();
  const box = page.getByLabel('I confirm I have read and understood Chaperone policy (v1).');
  await box.check();
  await page.getByLabel('Your password').fill(password);
  const rect2 = await spanRect(page, page.locator('main .page-head'), card(page, 'Sign'));
  // The box and its sentence, without a badge (it would touch the line above).
  await highlightBoth(page, box, page.getByText('I confirm I have read and understood Chaperone policy (v1).'));
  await highlight(page, page.getByRole('button', { name: 'Sign with my password' }), '5');
  await shot(page, 'my-record/read-and-sign-a-policy-2', { rect: rect2 });

  await page.setViewportSize({ width: 1000, height: 800 });
  await reloads(page, () => page.getByRole('button', { name: 'Sign with my password' }).click());
  await expect(flash(page)).toHaveText('Signed: Chaperone policy (v1).');
  const signed = page.locator('main section.card').getByRole('row', { name: /Chaperone policy/ });
  await expect(signed).toContainText('Signed on 3 Mar 2027');
  const rect3 = await spanRect(page, flash(page), page.locator('main section.card'));
  await highlight(page, signed.getByText('Signed on 3 Mar 2027'));
  await shot(page, 'my-record/read-and-sign-a-policy-3', { rect: rect3 });
});

test('upload-evidence-hr-asked-for: the request on My record, then sent', async ({ asPersona }) => {
  await needForReceptionists(asPersona, 'checks/checktype', 'Right to work');
  await askForEvidence(asPersona, 'Right to work');

  const page = await sophie(asPersona);
  await page.goto('/people/me/');
  const checks = card(page, 'Checks');
  const row = checks.getByRole('row', { name: /Right to work/ });
  await expect(row).toContainText('Awaiting');
  await row.getByLabel('Upload your right to work evidence').setInputFiles(
    pdfUpload('example-evidence.pdf', 'Example document', ['Not a real document: for the help site pictures.']),
  );
  const rect1 = await spanRect(page, checks, checks);
  await highlight(page, row.getByRole('button', { name: 'Upload', exact: true }), '3');
  await shot(page, 'my-record/upload-evidence-hr-asked-for-1', { rect: rect1 });

  await page.setViewportSize({ width: 1280, height: 800 });
  await reloads(page, () => row.getByRole('button', { name: 'Upload', exact: true }).click());
  await expect(flash(page)).toHaveText('Uploaded. HR will record your Right to work check.');
  const sent = card(page, 'Checks').getByRole('row', { name: /Right to work/ });
  await expect(sent).toContainText('Sent. HR will record it.');
  const rect2 = await spanRect(page, card(page, 'Checks'), card(page, 'Checks'));
  await highlight(page, sent.getByText('Sent. HR will record it.'));
  await shot(page, 'my-record/upload-evidence-hr-asked-for-2', { rect: rect2 });
});

test('record-your-own-training: record a course, waiting, then turned down', async ({ asPersona }) => {
  await needForReceptionists(asPersona, 'training/course', 'Fire safety');

  const page = await sophie(asPersona);
  await page.goto('/people/me/');
  const training = card(page, 'Training');
  await expect(training.getByRole('row', { name: /Fire safety/ })).toContainText('Missing');
  await training.getByLabel('Course').selectOption({ label: 'Fire safety' });
  await training.getByLabel('Date done').fill('2027-03-01');
  await training.getByLabel('Certificate').setInputFiles(
    pdfUpload('example-certificate.pdf', 'Example certificate', ['Fire safety', 'Not a real certificate: for the help site pictures.']),
  );
  await page.locator('main h1').click(); // out of the date box, so no part of it is selected
  const rect1 = await spanRect(page, training, training);
  await highlight(page, training.getByRole('button', { name: 'Record' }), '5');
  await shot(page, 'my-record/record-your-own-training-1', { rect: rect1 });

  await page.setViewportSize({ width: 1280, height: 800 });
  await reloads(page, () => training.getByRole('button', { name: 'Record' }).click());
  await expect(flash(page)).toHaveText('Recorded. HR or your manager will verify your Fire safety training.');
  const waiting = card(page, 'Training').getByRole('row', { name: /Fire safety/ });
  await expect(waiting).toContainText('Awaiting verification');
  const rect2 = await trainingTableRect(page, card(page, 'Training'));
  await highlight(page, waiting, undefined, { offset: 0 }); // the next heading follows the table closely
  await shot(page, 'my-record/record-your-own-training-2', { rect: rect2 });

  // Rosa Delgado, her line manager, turns it down from My team.
  const rosa = await asPersona('allteams', 'hr');
  await rosa.goto('/people/team/');
  await rosa.getByRole('row', { name: new RegExp(SOPHIE) }).getByRole('link', { name: /to verify/ }).click();
  await rosa.getByRole('link', { name: 'Reject' }).click();
  await rosa.getByLabel('Why it is turned down').fill('This certificate has no date on it. Please upload the one from the e-learning site.');
  await reloads(rosa, () => rosa.getByRole('button', { name: 'Turn it down' }).click());
  await expect(rosa.getByText(`Fire safety turned down for ${SOPHIE}; they have been told why.`)).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/people/me/');
  const again = card(page, 'Training');
  const line = again.getByText(/was turned down:/);
  await expect(line).toBeVisible();
  const rect3 = await trainingTableRect(page, again);
  await highlight(page, line, undefined, { offset: 0 }); // the next heading follows the table closely
  await shot(page, 'my-record/record-your-own-training-3', { rect: rect3 });
});
