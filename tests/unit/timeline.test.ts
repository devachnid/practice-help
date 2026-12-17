import { describe, expect, it } from 'vitest';
import { layout, monthTicks, checkSegment } from '../../src/lib/timeline';

describe('layout', () => {
  const x = layout('2027-01-01', '2027-12-31', 365);
  it('maps the first day to 0', () => expect(x('2027-01-01')).toBe(0));
  it('maps the last day to width - 1', () => expect(x('2027-12-31')).toBe(364));
  it('maps a mid-year date', () => expect(x('2027-07-02')).toBe(182));
});

describe('monthTicks', () => {
  it('gives one tick per month', () => {
    const t = monthTicks('2027-01-01', '2027-03-31');
    expect(t.map((m) => m.label)).toEqual(['Jan', 'Feb', 'Mar']);
    expect(t.map((m) => m.date)).toEqual(['2027-01-01', '2027-02-01', '2027-03-01']);
  });
  it('starts at the next month when from is mid-month', () => {
    expect(monthTicks('2027-01-15', '2027-03-31').map((m) => m.label)).toEqual(['Feb', 'Mar']);
  });
  it('labels January with its year when the range crosses a year', () => {
    expect(monthTicks('2025-11-01', '2026-02-28').map((m) => m.label)).toEqual(['Nov', 'Dec', '2026', 'Feb']);
  });
});

describe('checkSegment', () => {
  it('throws when a segment ends before it starts', () => {
    expect(() => checkSegment({ from: '2027-03-02', to: '2027-03-01', label: 'x', tone: 'leave' })).toThrow(/ends before/);
  });
  it('accepts a one-day segment', () => {
    expect(() => checkSegment({ from: '2027-03-01', to: '2027-03-01', label: 'x', tone: 'leave' })).not.toThrow();
  });
});
