import { describe, it, expect } from 'vitest';
import { TIDY_RULES, settleMessagesScript, tidyScript, type TidyRule } from '../../capture/tidy';
import { CAPTURE_NOW } from '../../capture/apps';

const all: TidyRule[] = [...TIDY_RULES['shift-central'], ...TIDY_RULES['practice-hr']];

describe('TIDY_RULES', () => {
  it('covers the staging text the seeds write where staff see it', () => {
    const sc = TIDY_RULES['shift-central'];
    const has = (model: string, field: string, from: string) =>
      sc.some((r) => r.model === model && r.field === field && r.from === from);
    expect(has('shifts.OpenShift', 'comment', 'demo data: ')).toBe(true);
    expect(has('shifts.Entry', 'text', 'demo data: ')).toBe(true);
    expect(has('leave.Booking', 'manager_note', 'demo data')).toBe(true);
    expect(has('leave.Booking', 'staff_note', 'demo data')).toBe(true);
    expect(has('messaging.Notice', 'body', ' This is a test notice.')).toBe(true);
    expect(has('messaging.Message', 'subject', 'Welcome to the staging box')).toBe(true);
  });

  it('renames the welcome message rather than deleting it', () => {
    const subject = TIDY_RULES['shift-central'].find((r) => r.model === 'messaging.Message' && r.field === 'subject')!;
    expect(subject.to).toBe('Welcome to Shift Central');
  });

  it('is idempotent: no replacement brings back text a rule looks for', () => {
    for (const r of all) {
      for (const other of all.filter((o) => o.model === r.model && o.field === r.field)) {
        if (other.match === 'contains') expect(r.to.includes(other.from)).toBe(false);
        else expect(r.to).not.toBe(other.from);
      }
    }
  });

  it('strips the "demo data: " prefix before clearing a bare "demo data" note', () => {
    const sc = TIDY_RULES['shift-central'];
    const prefix = sc.findIndex((r) => r.model === 'people.AuditEntry' && r.from === 'demo data: ');
    const bare = sc.findIndex((r) => r.model === 'people.AuditEntry' && r.from === 'demo data');
    expect(prefix).toBeGreaterThanOrEqual(0);
    expect(prefix).toBeLessThan(bare);
  });

  it('leaves no staging words in what it writes', () => {
    for (const r of all) expect(r.to).not.toMatch(/demo|staging|test notice/i);
  });
});

describe('tidyScript', () => {
  const script = tidyScript(TIDY_RULES['shift-central']);
  it('embeds the rules as JSON Python can read back', () => {
    const m = /^RULES = json\.loads\((".*")\)$/m.exec(script);
    expect(m).not.toBeNull();
    expect(JSON.parse(JSON.parse(m![1]))).toEqual(TIDY_RULES['shift-central']);
  });
  it('changes data with queryset updates only and prints the row count', () => {
    expect(script).toContain('.update(');
    expect(script).not.toMatch(/\.save\(|\.delete\(/);
    expect(script.trim().split('\n').pop()).toBe('print(n)');
  });
});

describe('settleMessagesScript', () => {
  const script = settleMessagesScript();
  it('stamps the seeded messages at the capture time exactly, so a scenario message is always newer', () => {
    expect(script).toContain(`datetime.fromisoformat("${CAPTURE_NOW}")`);
    expect(script).toContain('Message.objects.exclude(created_at=NOW).update(created_at=NOW)');
  });
  it('changes data with a queryset update only and prints the row count', () => {
    expect(script).not.toMatch(/\.save\(|\.delete\(/);
    expect(script.trim().split('\n').pop()).toMatch(/^print\(/);
  });
});
