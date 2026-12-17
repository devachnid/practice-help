import { appShell } from './apps';

// Professional registration lookups, for the pictures only.
//
// A real lookup (Check now, or the nightly) fetches the GMC, NMC or GPhC public
// register. Practice HR has no switch to read saved pages instead: the folder
// registers/adapters/fixtures/ holds only its README, for the parser tests. So a
// capture never presses the final Check now, and every outside request fails
// before it leaves the machine anyway (NO_OUTSIDE_NETWORK in apps.ts).
//
// To picture a person's row after a lookup, this runs Practice HR's own lookup
// service (registers.services.lookups.run, which writes the Lookup and the
// registration's last result) in a manage.py shell, with the one function that
// would fetch the register, registers.adapters.lookup, replaced by a fixed
// result. Nothing is fetched. Registration numbers are fictional.

export type FixtureResult = {
  /** clear | problem | not_found | name_mismatch | unreadable */
  outcome: 'clear' | 'problem' | 'not_found' | 'name_mismatch' | 'unreadable';
  /** The register's own words, or the error's class for an unreadable page. */
  status: string;
  /** The name the register showed ("" for none). */
  name: string;
};

export type FixtureLookup = FixtureResult & {
  /** The employee, "First Last". */
  person: string;
  /** The register body's code: gmc, mpl_wales, nmc or gphc. */
  body: string;
  /** Email of the HR admin it is run for (an on-demand lookup). */
  by: string;
};

/** The Python a fixture lookup runs (exported for the unit test). */
export function fixtureLookupScript(): string {
  return [
    'import json, os',
    'from accounts.models import User',
    'from registers import adapters',
    'from registers.models import Lookup, Registration',
    'from registers.services import lookups',
    'r = json.loads(os.environ["FIXTURE_LOOKUP"])',
    // the only function that would reach the register: replaced, so nothing is fetched
    'adapters.lookup = lambda code, number, surname: adapters.Result(r["outcome"], r["status"], r["name"], "")',
    'lookups.jitter = lambda: 0',
    'first, last = r["person"].split(" ", 1)',
    'reg = Registration.objects.get(employee__first_name=first, employee__last_name=last, body__code=r["body"])',
    'by = User.objects.get(email__iexact=r["by"])',
    'lk = lookups.run(reg, Lookup.Trigger.ON_DEMAND, requested_by=by)',
    'print(lk.outcome)',
  ].join('\n');
}

/** Writes one lookup result for a person's registration, through Practice HR's
 *  own lookup service, without fetching anything. Returns the outcome written. */
export function fixtureLookup(lookup: FixtureLookup): string {
  const out = appShell('practice-hr', fixtureLookupScript(), { FIXTURE_LOOKUP: JSON.stringify(lookup) });
  if (out !== lookup.outcome) throw new Error(`fixture lookup wrote "${out}", expected "${lookup.outcome}"`);
  return out;
}

/** Moves a registration's lookups so far back by `days`, with its Checked date:
 *  the earlier result, ahead of a later lookup that fails. */
export function backdateLookups(person: string, body: string, days: number): void {
  appShell(
    'practice-hr',
    [
      'import os',
      'from datetime import timedelta',
      'from registers.models import Registration',
      'first, last = os.environ["PERSON"].split(" ", 1)',
      'reg = Registration.objects.get(employee__first_name=first, employee__last_name=last, body__code=os.environ["BODY"])',
      'back = timedelta(days=int(os.environ["DAYS"]))',
      'for lk in reg.lookups.all():',
      '    lk.run_at -= back',
      '    lk.save(update_fields=["run_at"])',
      'if reg.last_checked_at: reg.last_checked_at -= back',
      'if reg.last_unreadable_at: reg.last_unreadable_at -= back',
      'reg.save(update_fields=["last_checked_at", "last_unreadable_at"])',
      'print(reg.lookups.count())',
    ].join('\n'),
    { PERSON: person, BODY: body, DAYS: String(days) },
  );
}
