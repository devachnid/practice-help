import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Later tasks add one page of each kind to these lists. Published pages are checked
// against the default build; draft pages against the SHOW_DRAFTS=1 build (dist-drafts/, the "drafts"
// project), since the default build leaves them out. Move a page across when it is approved.
const PAGES = ['/', '/_fixtures/components/', '/roles/employee/', '/roles/line-manager/', '/roles/hr-manager/', '/roles/practice-manager/'];
const DRAFT_PAGES = [
  '/',
  // Navigation pages again, with their lists full of drafts.
  '/roles/employee/',
  '/roles/line-manager/',
  '/roles/hr-manager/',
  '/roles/practice-manager/',
  '/glossary/',
  '/who-to-ask/',
  '/how-it-works/two-apps-one-system/',
  '/getting-started/sign-in/',
  '/getting-started/add-a-passkey/',
  '/getting-started/forgotten-password/',
  '/getting-started/finding-your-way/',
  '/getting-started/put-shift-central-on-your-phone/',
  '/how-to/leave/request-leave/',
  '/how-to/leave/cancel-or-change-leave/',
  '/how-to/leave/read-your-leave-statement/',
  '/how-to/leave/check-your-sick-pay/',
  '/how-to/shifts/see-your-shifts/',
  '/how-to/shifts/claim-an-open-shift/',
  '/how-to/shifts/read-messages-and-notices/',
  '/how-to/my-record/see-your-hr-record/',
  '/how-to/my-record/read-and-sign-a-policy/',
  '/how-to/my-record/upload-evidence-hr-asked-for/',
  '/how-to/my-record/record-your-own-training/',
  '/how-to/managing-leave/approve-or-decline-leave/',
  '/how-to/managing-leave/book-leave-for-someone/',
  '/how-to/managing-leave/record-sickness/',
  '/how-to/managing-leave/convert-holiday-to-sickness/',
  '/how-to/managing-leave/check-someones-balance/',
  '/how-to/managing-leave/act-on-a-sickness-trigger/',
  '/how-to/managing-leave/see-whos-off/',
  '/how-to/rota/enter-shifts-on-the-grid/',
  '/how-to/rota/move-and-copy-shifts/',
  '/how-to/rota/use-a-rota-template/',
  '/how-to/rota/mark-overtime/',
  '/how-to/rota/notify-staff-of-changes/',
  '/how-to/rota/post-an-open-shift-and-decide-claims/',
  '/how-to/rota/message-your-team/',
  '/how-to/rota/print-the-rota/',
  '/how-to/team/see-your-teams-checks/',
  '/how-to/team/record-training-for-someone/',
  '/how-to/team/verify-an-upload/',
  '/how-to/team/record-a-training-session/',
  '/how-to/team/work-your-to-do-list/',
  '/how-to/people/add-a-new-employee/',
  '/how-to/people/set-up-a-starter-before-day-one/',
  '/how-to/people/change-hours-or-working-pattern/',
  '/how-to/people/change-someones-line-manager/',
  '/how-to/people/enter-a-sick-pay-scheme/',
  '/how-to/people/correct-a-mistake/',
  '/how-to/people/record-a-leaver-and-work-the-checklist/',
  '/how-to/compliance/record-a-check/',
  '/how-to/compliance/ask-someone-for-evidence/',
  '/how-to/compliance/record-a-professional-registration/',
  '/how-to/compliance/set-who-needs-a-course/',
  '/how-to/compliance/issue-a-policy-for-signing/',
  '/how-to/leave-admin/check-the-health-card-and-sync/',
  '/how-to/leave-admin/check-and-confirm-allowances/',
  '/how-to/leave-admin/add-an-hours-change-by-hand/',
  '/how-to/leave-admin/make-a-leave-adjustment/',
  '/how-to/leave-admin/add-bank-holidays/',
  '/how-to/leave-admin/set-a-blackout/',
  '/how-to/leave-admin/grant-team-manager-permission/',
  '/how-to/payroll/run-the-monthly-payroll-report/',
  '/how-to/payroll/correct-a-month-already-sent/',
  '/how-to/payroll/sickness-and-leave-summaries/',
  '/how-to/payroll/act-on-leaver-return-and-year-end-flags/',
  '/how-to/payroll/use-the-reports/',
  '/rules/leave-in-hours/',
  '/rules/starters-and-leavers/',
  '/rules/hours-change-mid-year/',
  '/rules/service-step-mid-year/',
  '/rules/bank-holidays/',
  '/rules/carry-over-and-toil/',
  '/rules/the-leave-statement/',
  '/rules/sickness-triggers/',
  '/rules/sick-pay/',
  '/rules/sick-during-leave/',
  '/review-status/',
];

// Every page at desktop width and at 390 px (a phone), where wide tables must scroll from the keyboard.
const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: '390 px', width: 390, height: 844 },
] as const;

for (const viewport of VIEWPORTS) for (const scheme of ['light', 'dark'] as const) {
  for (const [url, project] of [
    ...PAGES.map((u) => [u, 'default'] as const),
    ...DRAFT_PAGES.map((u) => [u, 'drafts'] as const),
  ]) {
    test(`${url} has no axe violations (${scheme}, ${viewport.name}, ${project} build)`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== project, `checked in the ${project} build`);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.emulateMedia({ colorScheme: scheme });
      await page.addInitScript((s) => localStorage.setItem('starlight-theme', s), scheme);
      const res = await page.goto(url);
      expect(res?.status()).toBe(200);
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
