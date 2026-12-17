import { describe, expect, it } from 'vitest';
import type { PageLike } from '../../src/lib/pages';
import { roleOfPage, roleTocItems } from '../../src/lib/role-toc';

const page = (id: string, data: Partial<PageLike['data']> = {}): PageLike => ({ id, data: { title: id, ...data } });

describe('roleOfPage', () => {
  it('names the role of a role page only', () => {
    expect(roleOfPage('roles/line-manager')).toBe('line-manager');
    expect(roleOfPage('roles/partner')).toBeUndefined();
    expect(roleOfPage('how-to/leave/request-leave')).toBeUndefined();
  });
});

describe('roleTocItems', () => {
  it('lists the task areas in reading order, then the other lists', () => {
    const pages = [
      page('how-to/payroll/a', { kind: 'task', roles: ['practice-manager'], area: 'Payroll and reports' }),
      page('getting-started/sign-in', { kind: 'task', roles: ['practice-manager'], area: 'Getting started' }),
      page('rules/r', { kind: 'rule', roles: ['practice-manager'] }),
      page('glossary'),
    ];
    expect(roleTocItems(pages, 'practice-manager')).toEqual([
      {
        depth: 2, slug: 'your-tasks', text: 'Your tasks', children: [
          { depth: 3, slug: 'getting-started', text: 'Getting started', children: [] },
          { depth: 3, slug: 'payroll-and-reports', text: 'Payroll and reports', children: [] },
        ],
      },
      { depth: 2, slug: 'worth-understanding', text: 'Worth understanding', children: [] },
      { depth: 2, slug: 'also-useful', text: 'Also useful', children: [] },
    ]);
  });
  it('is empty when nothing is built for the role', () => {
    expect(roleTocItems([page('how-to/x', { kind: 'task', roles: ['employee'] })], 'hr-manager')).toEqual([]);
  });
});
