export const ROLES = ['employee', 'line-manager', 'hr-manager', 'practice-manager', 'partner'] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  employee: 'Employee',
  'line-manager': 'Line manager',
  'hr-manager': 'HR manager',
  'practice-manager': 'Practice manager',
  partner: 'Partner',
};
