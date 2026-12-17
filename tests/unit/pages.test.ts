import { describe, expect, it } from 'vitest';
import { filterPublished, firstIn, orderedAreas, groupTasks, pageHref, pagesById, readingFor, rolePages, type PageLike } from '../../src/lib/pages';

const page = (id: string, data: Partial<PageLike['data']> = {}): PageLike => ({ id, data: { title: id, ...data } });

describe('filterPublished', () => {
  const entries = [page('a'), page('b', { draft: true })];
  it('drops drafts when drafts are hidden', () => {
    expect(filterPublished(entries, false).map((e) => e.id)).toEqual(['a']);
  });
  it('keeps drafts when drafts are shown', () => {
    expect(filterPublished(entries, true).map((e) => e.id)).toEqual(['a', 'b']);
  });
});

describe('groupTasks', () => {
  it('keeps only tasks for the role, grouped by area and sorted by title', () => {
    const entries = [
      page('Zebra', { kind: 'task', roles: ['employee'], area: 'Leave' }),
      page('Apple', { kind: 'task', roles: ['employee', 'hr-manager'], area: 'Leave' }),
      page('Sick', { kind: 'task', roles: ['employee'], area: 'Absence' }),
      page('Manager only', { kind: 'task', roles: ['line-manager'], area: 'Leave' }),
      page('A rule', { kind: 'rule', roles: ['employee'], area: 'Leave' }),
      page('No kind', { roles: ['employee'], area: 'Leave' }),
    ];
    const groups = groupTasks(entries, 'employee');
    expect([...groups.keys()].sort()).toEqual(['Absence', 'Leave']);
    expect(groups.get('Leave')!.map((e) => e.id)).toEqual(['Apple', 'Zebra']);
  });
  it('puts tasks with no area under Other', () => {
    const groups = groupTasks([page('T', { kind: 'task', roles: ['hr-manager'] })], 'hr-manager');
    expect(groups.get('Other')!.map((e) => e.id)).toEqual(['T']);
  });
  it('returns an empty map when nothing matches', () => {
    expect(groupTasks([page('T', { kind: 'task', roles: ['hr-manager'] })], 'employee').size).toBe(0);
  });
});

describe('pageHref', () => {
  it('links index entries to their folder', () => {
    expect(pageHref('leave/index')).toBe('/leave/');
    expect(pageHref('index')).toBe('/');
  });
  it('links ordinary entries', () => {
    expect(pageHref('how-to/leave/request-leave')).toBe('/how-to/leave/request-leave/');
  });
});

describe('rolePages', () => {
  it('returns the role pages that exist, in role order', () => {
    const entries = [page('roles/practice-manager'), page('how-to/x'), page('roles/employee'), page('roles/partner')];
    expect(rolePages(entries).map((r) => [r.role, r.page.id])).toEqual([
      ['employee', 'roles/employee'],
      ['practice-manager', 'roles/practice-manager'],
    ]);
  });
});

describe('firstIn', () => {
  it('picks the folder page with the lowest sidebar order, then by title', () => {
    const entries = [
      page('rules/b', { title: 'B', sidebar: { order: 2 } }),
      page('rules/a', { title: 'A' }),
      page('rules/c', { title: 'C', sidebar: { order: 1 } }),
      page('rulesx/z', { title: 'Z', sidebar: { order: 0 } }),
    ];
    expect(firstIn(entries, 'rules')?.id).toBe('rules/c');
  });
  it('is undefined for an empty folder', () => {
    expect(firstIn([page('how-to/x')], 'rules')).toBeUndefined();
  });
});

describe('readingFor', () => {
  const entries = [
    page('rules/r2', { title: 'R2', kind: 'rule', roles: ['line-manager'], sidebar: { order: 2 } }),
    page('rules/r1', { title: 'R1', kind: 'rule', roles: ['line-manager'], sidebar: { order: 1 } }),
    page('how-it-works/b', { title: 'B', kind: 'concept', roles: ['line-manager', 'employee'] }),
    page('how-it-works/a', { title: 'A', kind: 'concept', roles: ['line-manager'] }),
    page('how-to/t', { title: 'T', kind: 'task', roles: ['line-manager'] }),
    page('rules/other', { title: 'O', kind: 'rule', roles: ['hr-manager'] }),
  ];
  it('lists concepts then rules for the role, each in order', () => {
    expect(readingFor(entries, 'line-manager').map((e) => e.id)).toEqual(['how-it-works/a', 'how-it-works/b', 'rules/r1', 'rules/r2']);
  });
  it('puts the pages named first at the top, once', () => {
    expect(readingFor(entries, 'line-manager', ['how-it-works/b', 'missing']).map((e) => e.id)).toEqual([
      'how-it-works/b', 'how-it-works/a', 'rules/r1', 'rules/r2',
    ]);
  });
  it('leaves out pages for other roles', () => {
    expect(readingFor(entries, 'employee').map((e) => e.id)).toEqual(['how-it-works/b']);
  });
});

describe('pagesById', () => {
  it('keeps the pages that exist, in the order asked', () => {
    expect(pagesById([page('a'), page('b')], ['b', 'x', 'a']).map((e) => e.id)).toEqual(['b', 'a']);
  });
});

describe('orderedAreas', () => {
  it('puts getting started first, then the how-to areas in sidebar order, then others by name', () => {
    const groups = new Map([
      ['Payroll and reports', [page('how-to/payroll/a')]],
      ['Zeta', [page('elsewhere/z')]],
      ['Getting started', [page('getting-started/sign-in')]],
      ['Alpha', [page('elsewhere/a')]],
      ['Leave', [page('how-to/leave/b')]],
      ['Compliance', [page('how-to/compliance/c')]],
    ]);
    expect(orderedAreas(groups).map(([area]) => area)).toEqual(['Getting started', 'Leave', 'Compliance', 'Payroll and reports', 'Alpha', 'Zeta']);
  });
});
