import type { AppName } from './apps';

/** One change to the demo data: in `model.field`, a value equal to `from`
 *  (match "exact") or containing it (match "contains") gets `from` replaced by `to`. */
export type TidyRule = { model: string; field: string; match: 'exact' | 'contains'; from: string; to: string };

const WELCOME_SUBJECT = 'Welcome to Shift Central';
const WELCOME_BODY =
  'Welcome to Shift Central. Your rota, your leave and messages from the practice are all here.\n\n' +
  'If anything looks wrong, speak to your manager.';

/** The seeds write staging labels ("demo data", "This is a test notice.") into
 *  text that staff see. The capture tidies them so the pictures read like a real
 *  practice. Order matters: the "demo data: " prefix goes before the bare "demo data" note. */
export const TIDY_RULES: Record<AppName, TidyRule[]> = {
  'shift-central': [
    { model: 'shifts.OpenShift', field: 'comment', match: 'contains', from: 'demo data: ', to: '' },
    { model: 'shifts.Entry', field: 'text', match: 'contains', from: 'demo data: ', to: '' },
    { model: 'people.AuditEntry', field: 'before', match: 'contains', from: 'demo data: ', to: '' },
    { model: 'people.AuditEntry', field: 'after', match: 'contains', from: 'demo data: ', to: '' },
    { model: 'leave.Booking', field: 'staff_note', match: 'exact', from: 'demo data', to: '' },
    { model: 'leave.Booking', field: 'manager_note', match: 'exact', from: 'demo data', to: '' },
    { model: 'people.AuditEntry', field: 'note', match: 'exact', from: 'demo data', to: '' },
    { model: 'people.AuditEntry', field: 'note', match: 'exact', from: 'seed_demo: the seeded rota is the starting point', to: 'The starting rota' },
    { model: 'messaging.Notice', field: 'body', match: 'contains', from: ' This is a test notice.', to: '' },
    { model: 'messaging.Message', field: 'subject', match: 'exact', from: 'Welcome to the staging box', to: WELCOME_SUBJECT },
    { model: 'messaging.Message', field: 'body', match: 'exact', from: 'This is demo data. Nothing here is real.', to: WELCOME_BODY },
    { model: 'people.AuditEntry', field: 'after', match: 'contains', from: 'Welcome to the staging box', to: WELCOME_SUBJECT },
  ],
  'practice-hr': [
    { model: 'absence.Absence', field: 'decision_comment', match: 'exact', from: 'Demo booking', to: '' },
    { model: 'absence.Absence', field: 'decision_comment', match: 'exact', from: 'Demo sickness', to: '' },
  ],
};

/** Python for `manage.py shell -c`: applies the rules with queryset updates (data
 *  only, no app code), and prints how many rows changed. A second run changes nothing. */
export function tidyScript(rules: TidyRule[]): string {
  return [
    'import json',
    'from django.apps import apps',
    'from django.db.models import F, Value',
    'from django.db.models.functions import Replace',
    `RULES = json.loads(${JSON.stringify(JSON.stringify(rules))})`,
    'n = 0',
    'for r in RULES:',
    '    qs = apps.get_model(r["model"]).objects',
    '    f = r["field"]',
    '    if r["match"] == "exact":',
    '        n += qs.filter(**{f: r["from"]}).update(**{f: r["to"]})',
    '    else:',
    '        n += qs.filter(**{f + "__contains": r["from"]}).update(**{f: Replace(F(f), Value(r["from"]), Value(r["to"]))})',
    'print(n)',
  ].join('\n');
}
