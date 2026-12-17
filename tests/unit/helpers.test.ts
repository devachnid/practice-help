import { describe, it, expect } from 'vitest';
import { personaEmail, PERSONAS } from '../../capture/personas';
import { ffmpegArgs, checkDuration, MAX_CLIP_SECONDS } from '../../capture/helpers';

describe('personaEmail', () => {
  it('builds a lower-case demo address', () => {
    expect(personaEmail('Sophie', 'Brennan')).toBe('staff+sophie.brennan@example.org');
  });
  it('is what PERSONAS use', () => {
    expect(PERSONAS.employee.email).toBe('staff+sophie.brennan@example.org');
    expect(PERSONAS.allteams.allTeams && PERSONAS.hr.allTeams && PERSONAS.pm.allTeams).toBe(true);
    expect(PERSONAS.employee.allTeams || PERSONAS.partner.allTeams).toBe(false);
  });
});

describe('ffmpegArgs', () => {
  const args = ffmpegArgs('in.webm', 'out.mp4');
  const joined = args.join(' ');
  it('strips audio and makes the file streamable', () => {
    expect(args).toContain('-an');
    expect(args).toContain('-movflags');
    expect(args).toContain('+faststart');
  });
  it('encodes H.264 at crf 28', () => {
    expect(joined).toContain('-c:v libx264');
    expect(joined).toContain('-crf 28');
  });
  it('reads the input and writes the output', () => {
    expect(joined).toContain('-i in.webm');
    expect(args.at(-1)).toBe('out.mp4');
  });
});

describe('checkDuration', () => {
  it('accepts up to 15 seconds', () => {
    expect(() => checkDuration(15, 'x')).not.toThrow();
    expect(MAX_CLIP_SECONDS).toBe(15);
  });
  it('throws over 15 seconds', () => {
    expect(() => checkDuration(15.5, 'x')).toThrow('longer than 15 seconds');
  });
});
