export type PersonaKey = 'employee' | 'parttime' | 'linemanager' | 'allteams' | 'hr' | 'pm' | 'partner' | 'nurse' | 'latedesk' | 'starter';
export type Persona = { name: string; email: string; allTeams: boolean };

/** Demo address: staff+<first>.<last>@example.org, lower case. */
export const personaEmail = (first: string, last: string) =>
  `staff+${first.toLowerCase()}.${last.toLowerCase()}@example.org`;
const email = personaEmail;

export const PERSONAS: Record<PersonaKey, Persona> = {
  employee: { name: 'Sophie Brennan', email: email('Sophie', 'Brennan'), allTeams: false },
  parttime: { name: 'Liam Doyle', email: email('Liam', 'Doyle'), allTeams: false },
  linemanager: { name: 'Fiona Marsh', email: email('Fiona', 'Marsh'), allTeams: false },
  allteams: { name: 'Rosa Delgado', email: email('Rosa', 'Delgado'), allTeams: true },
  hr: { name: 'Jo Whitaker', email: email('Jo', 'Whitaker'), allTeams: true },
  pm: { name: 'Morgan Ellis', email: email('Morgan', 'Ellis'), allTeams: true },
  partner: { name: 'Priya Nair', email: email('Priya', 'Nair'), allTeams: false },
  // Grace Tanaka, Practice Nurse (30 h, Monday to Thursday): Fiona Marsh's team member, who asks her for leave.
  nurse: { name: 'Grace Tanaka', email: email('Grace', 'Tanaka'), allTeams: false },
  // Aisha Rahman, Receptionist (22.5 h, Monday, Wednesday and Friday, late shifts): one of Rosa's team.
  latedesk: { name: 'Aisha Rahman', email: email('Aisha', 'Rahman'), allTeams: false },
  // Bethan Lloyd, Receptionist starting 15 March 2027: not in either seed. A scenario
  // first makes her through Practice HR's admin (capture/hr-admin.ts setUpStarter).
  starter: { name: 'Bethan Lloyd', email: email('Bethan', 'Lloyd'), allTeams: false },
};
