import { describe, expect, it } from 'vitest';
import { filterPublished, groupTasks, pageHref, type PageLike } from '../../src/lib/pages';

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
      page('Apple', { kind: 'task', roles: ['employee', 'partner'], area: 'Leave' }),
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
    const groups = groupTasks([page('T', { kind: 'task', roles: ['partner'] })], 'partner');
    expect(groups.get('Other')!.map((e) => e.id)).toEqual(['T']);
  });
  it('returns an empty map when nothing matches', () => {
    expect(groupTasks([page('T', { kind: 'task', roles: ['partner'] })], 'employee').size).toBe(0);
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
