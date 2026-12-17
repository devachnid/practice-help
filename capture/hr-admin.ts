import type { Page } from '@playwright/test';
import { expect } from './fixtures';
import { pdfUpload } from './example-file';
import type { AppKey } from './login';
import { personaEmail, type PersonaKey } from './personas';

// Practice HR set-up steps for the scenarios, each done by Jo Whitaker (HR admin)
// through Practice HR's own screens. The demo seed records no checks, training,
// policies or documents, and needs none for any title, so a scenario adds what
// it shows. Each step opens its own page and closes it.

export type AsPersona = (persona: PersonaKey, app: AppKey) => Promise<Page>;

/** Runs an action that makes the page submit itself, and waits for the new page. */
export async function reloads(page: Page, action: () => Promise<unknown>): Promise<void> {
  await Promise.all([page.waitForEvent('load'), action()]);
}

/** The admin lists whose items say, in Positions, which titles need them. */
export type NeedList = 'checks/checktype' | 'training/course' | 'registers/registerbody' | 'documents/policy';

/** Jo opens a check type, course, register body or policy in the admin and adds
 *  position titles to its Positions. */
export async function needFor(
  asPersona: AsPersona,
  list: NeedList,
  name: string,
  titles: string[],
): Promise<void> {
  const page = await asPersona('hr', 'hr');
  await page.goto(`/admin/${list}/`);
  await page.getByRole('link', { name, exact: true }).click();
  await page.locator('#id_positions_from').selectOption(titles.map((label) => ({ label })));
  await page.locator('#id_positions_add').click();
  await reloads(page, () => page.getByRole('button', { name: 'Save', exact: true }).click());
  await expect(page.getByText('was changed successfully')).toBeVisible();
  await page.close();
}

/** Jo asks someone for evidence of a check (Checks > Ask for evidence). */
export async function askForEvidence(asPersona: AsPersona, person: string, check: string): Promise<void> {
  const page = await asPersona('hr', 'hr');
  await page.goto('/admin/checks/check/');
  await page.getByRole('link', { name: 'Ask for evidence' }).click();
  await page.getByLabel('Person').selectOption({ label: person });
  await page.getByLabel('Check').selectOption({ label: check });
  await reloads(page, () => page.getByRole('button', { name: 'Ask for evidence' }).click());
  await expect(page.getByText(`${person} has been asked for their ${check} evidence.`)).toBeVisible();
  await page.close();
}

/** Jo adds a policy and issues its first version, as she would: Positions
 *  (empty: everyone), then Issue new version with today's date and `days` to sign. */
export async function issuePolicy(
  asPersona: AsPersona,
  title: string,
  label: string,
  opts: { titles?: string[]; days?: number } = {},
): Promise<void> {
  const page = await asPersona('hr', 'hr');
  await page.goto('/admin/documents/policy/add/');
  await page.getByLabel('Title').fill(title);
  if (opts.titles?.length) {
    await page.locator('#id_positions_from').selectOption(opts.titles.map((t) => ({ label: t })));
    await page.locator('#id_positions_add').click();
  }
  await reloads(page, () => page.getByRole('button', { name: 'Save and continue editing' }).click());
  await page.getByRole('link', { name: 'Issue new version' }).click();
  await fillIssue(page, title, label, opts.days);
  await reloads(page, () => page.getByRole('button', { name: 'Issue this version' }).click());
  await expect(page.getByText(`${title} (${label}) issued.`)).toBeVisible();
  await page.close();
}

/** The Issue new version form, filled in with an example PDF (not submitted). */
export async function fillIssue(page: Page, title: string, label: string, days?: number): Promise<void> {
  await page.getByLabel('Label').fill(label);
  if (days !== undefined) await page.getByLabel('Sign within (days)').fill(String(days));
  await page
    .locator('#id_upload')
    .setInputFiles(pdfUpload('example-policy.pdf', 'Example policy', [`${title} (${label})`, 'Not a real policy: for the help site pictures.']));
}

/** Jo records a clear check for someone in the admin (Checks > Add). `evidence`
 *  attaches an example PDF, for a type whose evidence is a file. */
export async function recordCheck(
  asPersona: AsPersona,
  person: string,
  check: string,
  doneOn: string,
  opts: { evidence?: boolean } = {},
): Promise<void> {
  const page = await asPersona('hr', 'hr');
  await page.goto('/admin/checks/check/add/');
  await page.getByLabel('Employee').selectOption({ label: person });
  await page.getByLabel('Check type').selectOption({ label: check });
  await page.getByLabel('Done on').fill(doneOn);
  await page.getByLabel('Outcome').selectOption({ label: 'Clear' });
  if (opts.evidence) {
    await page
      .locator('#id_upload')
      .setInputFiles(pdfUpload('example-evidence.pdf', 'Example document', ['Not a real document: for the help site pictures.']));
  }
  await reloads(page, () => page.getByRole('button', { name: 'Save', exact: true }).click());
  await expect(page.getByText('was added successfully')).toBeVisible();
  await page.close();
}

/** Jo records a course someone has done, on their training page (Training matrix > their name). */
export async function recordTraining(asPersona: AsPersona, person: string, course: string, doneOn: string): Promise<void> {
  const page = await asPersona('hr', 'hr');
  await page.goto('/training/matrix/');
  await page.getByRole('link', { name: person }).click();
  await page.getByLabel('Course').selectOption({ label: course });
  await page.getByLabel('Date done').fill(doneOn);
  await reloads(page, () => page.getByRole('button', { name: 'Record' }).click());
  await expect(page.getByText(`${course} recorded for ${person}.`)).toBeVisible();
  await page.close();
}

// ---- People: setting someone up, through the admin's own forms -------------

/** Bethan Lloyd: the help site's new starter (not in either app's seed). A
 *  receptionist on 22.5 hours, Tuesday to Thursday, reporting to Rosa Delgado,
 *  who starts on Monday 15 March 2027. */
export const STARTER = {
  first: 'Bethan',
  last: 'Lloyd',
  name: 'Bethan Lloyd',
  email: personaEmail('Bethan', 'Lloyd'),
  personal: 'staff+bethan.home@example.org',
  start: '15/03/2027',
  title: 'Receptionist',
  team: 'Reception',
  manager: 'Rosa Delgado',
  contractType: 'Reception',
  hours: '22.5',
  days: [1, 2, 3], // Tuesday to Thursday (Monday is 0)
};

const adminSave = (page: Page) => page.locator('button[name="_save"]');

/** Saves an admin form with its Save button and waits for the next page. */
export async function adminSaves(page: Page): Promise<void> {
  await reloads(page, () => adminSave(page).click());
}

/** The Add employee form, filled in. `personal`: a starter who cannot read the
 *  work mailbox yet, so the invitation goes to their personal email. */
export async function fillEmployee(page: Page, opts: { personal?: boolean } = {}): Promise<void> {
  await page.goto('/admin/people/employee/add/');
  await page.locator('#id_first_name').fill(STARTER.first);
  await page.locator('#id_last_name').fill(STARTER.last);
  await page.locator('#id_work_email').fill(STARTER.email);
  if (opts.personal) {
    await page.locator('#id_personal_email').fill(STARTER.personal);
    await page.locator('#id_invite_to').selectOption({ label: 'Personal email' });
  }
}

/** The Add employment form, filled in: a primary position and a contract. */
export async function fillEmployment(page: Page, team = STARTER.team): Promise<void> {
  await page.goto('/admin/people/employment/add/');
  await page.locator('#id_employee').selectOption({ label: STARTER.name });
  await page.locator('#id_start_date').fill(STARTER.start);
  await page.getByRole('link', { name: 'Add another Position' }).click();
  await page.locator('#id_positions-0-title').selectOption({ label: STARTER.title });
  await page.locator('#id_positions-0-team').selectOption({ label: team });
  await page.locator('#id_positions-0-line_manager').selectOption({ label: STARTER.manager });
  await page.locator('#id_positions-0-primary').check();
  await page.locator('#id_positions-0-from_date').fill(STARTER.start);
  await page.getByRole('link', { name: 'Add another Contract' }).click();
  await page.locator('#id_contracts-0-contract_type').selectOption({ label: STARTER.contractType });
  await page.locator('#id_contracts-0-basis').selectOption({ label: 'Permanent' });
  await page.locator('#id_contracts-0-from_date').fill(STARTER.start);
  await page.locator('#id_contracts-0-weekly_amount').fill(STARTER.hours);
}

/** Opens someone's employment from People > Employments. */
export async function openEmployment(page: Page, name: string): Promise<void> {
  const last = name.split(' ').pop()!;
  await page.goto(`/admin/people/employment/?q=${last}`);
  await page.getByRole('link', { name: new RegExp(`^${name}`) }).first().click();
  await expect(page.locator('#id_start_date')).toBeVisible();
}

/** On a contract's own page (Change leave terms): Own terms, 27 days rising to 29 after 5 years. */
/** The usual leave terms on a contract type, as Going live step 1 sets them
 *  where leave is held in Shift Central: the standard contract's 22 days,
 *  rising to 23 after 1 year, 25 after 3 and 27 after 5. The demo types come
 *  with none ("none set, so not worked out"). Leaves the filled form unsaved. */
export const USUAL_TERMS = { base: '22', steps: [['1', '23'], ['3', '25'], ['5', '27']] as const };
export async function fillUsualTerms(page: Page, type = STARTER.contractType): Promise<void> {
  await page.goto('/admin/people/contracttype/');
  await page.getByRole('link', { name: type, exact: true }).click();
  await expect(page.locator('#id_leave_base')).toBeVisible();
  await page.locator('#id_leave_base').fill(USUAL_TERMS.base);
  const add = page.getByRole('link', { name: 'Add another Step' }).first();
  for (const [n, [after, total]] of USUAL_TERMS.steps.entries()) {
    await add.click();
    await page.locator(`#id_leave_steps-${n}-after_years`).fill(after);
    await page.locator(`#id_leave_steps-${n}-total`).fill(total);
  }
}

/** From the employment page, Add a working pattern: 7.5 hours a day on the starter's days. */
export async function fillPattern(page: Page, from = STARTER.start, days = STARTER.days, half = '3.75'): Promise<void> {
  await page.getByRole('link', { name: 'Add a working pattern' }).click();
  await page.locator('#id_effective_from').fill(from);
  for (let d = 0; d < 7; d++) {
    const worked = days.includes(d);
    await page.locator(`#id_days-${d}-am_units`).fill(worked ? half : '0');
    await page.locator(`#id_days-${d}-pm_units`).fill(worked ? half : '0');
  }
}

/** Jo sets the starter up: her record and employment, then (unless `recordOnly`)
 *  the usual leave terms on her contract type and her working pattern. `team`:
 *  a team chosen by mistake. */
export async function setUpStarter(
  asPersona: AsPersona,
  opts: { personal?: boolean; team?: string; recordOnly?: boolean } = {},
): Promise<void> {
  const page = await asPersona('hr', 'hr');
  if (!opts.recordOnly) {
    await fillUsualTerms(page);
    await adminSaves(page);
    await expect(page.getByText('was changed successfully')).toBeVisible();
  }
  await fillEmployee(page, opts);
  await adminSaves(page);
  await expect(page.getByText('was added successfully')).toBeVisible();
  await fillEmployment(page, opts.team);
  await adminSaves(page);
  await expect(page.getByText('was added successfully')).toBeVisible();
  if (!opts.recordOnly) {
    await openEmployment(page, STARTER.name);
    await fillPattern(page);
    await adminSaves(page);
    await expect(page.getByText('was added successfully')).toBeVisible();
  }
  await page.close();
}

/** Jo records someone's last day, as "Record a leaver" shows: End date and
 *  Leaving reason on the employment, the same To date on its first position and
 *  contract, then Save. `day` as the admin types it, 05/03/2027. */
export async function recordLeaver(asPersona: AsPersona, name: string, day: string, reason = 'Resigned'): Promise<void> {
  const page = await asPersona('hr', 'hr');
  await page.setViewportSize({ width: 1600, height: 800 });
  await openEmployment(page, name);
  await page.locator('#id_end_date').fill(day);
  await page.locator('#id_leaving_reason').selectOption({ label: reason });
  await page.locator('#id_positions-0-to_date').fill(day);
  await page.locator('#id_contracts-0-to_date').fill(day);
  await adminSaves(page);
  await expect(page.getByText('was changed successfully')).toBeVisible();
  await page.close();
}
