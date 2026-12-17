export type PersonaKey = 'employee' | 'parttime' | 'linemanager' | 'allteams' | 'hr' | 'pm' | 'partner';
export type Persona = { name: string; email: string; allTeams: boolean };

const email = (first: string, last: string) => `staff+${first.toLowerCase()}.${last.toLowerCase()}@example.org`;

export const PERSONAS: Record<PersonaKey, Persona> = {
  employee: { name: 'Sophie Brennan', email: email('Sophie', 'Brennan'), allTeams: false },
  parttime: { name: 'Liam Doyle', email: email('Liam', 'Doyle'), allTeams: false },
  linemanager: { name: 'Fiona Marsh', email: email('Fiona', 'Marsh'), allTeams: false },
  allteams: { name: 'Rosa Delgado', email: email('Rosa', 'Delgado'), allTeams: true },
  hr: { name: 'Jo Whitaker', email: email('Jo', 'Whitaker'), allTeams: true },
  pm: { name: 'Morgan Ellis', email: email('Morgan', 'Ellis'), allTeams: true },
  partner: { name: 'Priya Nair', email: email('Priya', 'Nair'), allTeams: false },
};
