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
  it('has Grace Tanaka, a Nursing staff member Fiona manages, as nurse', () => {
    expect(PERSONAS.nurse).toEqual({ name: 'Grace Tanaka', email: 'staff+grace.tanaka@example.org', allTeams: false });
  });
  it('has Aisha Rahman, a Reception staff member Rosa manages, as latedesk', () => {
    expect(PERSONAS.latedesk).toEqual({ name: 'Aisha Rahman', email: 'staff+aisha.rahman@example.org', allTeams: false });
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
  it('accepts up to 40 seconds', () => {
    expect(() => checkDuration(40, 'x')).not.toThrow();
    expect(MAX_CLIP_SECONDS).toBe(40);
  });
  it('throws over 40 seconds', () => {
    expect(() => checkDuration(40.5, 'x')).toThrow('longer than 40 seconds');
  });
});

import { contextOptions, highlightGeometry } from '../../capture/helpers';

describe('contextOptions', () => {
  it.each([{}, { phone: true }, { video: true }, { phone: true, video: true }])('UK, calm and sharp for %o', (o) => {
    const c = contextOptions(o);
    expect(c.locale).toBe('en-GB');
    expect(c.timezoneId).toBe('Europe/London');
    expect(c.reducedMotion).toBe('reduce');
    expect(c.deviceScaleFactor).toBe(2);
  });
  it('desktop is 1280x800', () => {
    expect(contextOptions().viewport).toEqual({ width: 1280, height: 800 });
  });
  it('phone keeps the iPhone 13 viewport and agent', () => {
    const c = contextOptions({ phone: true });
    expect(c.viewport).toEqual({ width: 390, height: 664 });
    expect('userAgent' in c ? c.userAgent : undefined).toMatch(/iPhone/);
  });
  it('video is 1280x800 on desktop and the phone viewport on a phone', () => {
    expect(contextOptions({ video: true }).recordVideo?.size).toEqual({ width: 1280, height: 800 });
    expect(contextOptions({ phone: true, video: true }).recordVideo?.size).toEqual({ width: 390, height: 664 });
  });
});

describe('highlightGeometry', () => {
  const vp = { width: 1280, height: 800 };
  it('keeps a full-width element at x=0 inside the viewport, badge inside the box', () => {
    const g = highlightGeometry({ x: 0, y: 100, width: 208, height: 40 }, vp);
    expect(g.outline.left).toBeGreaterThanOrEqual(3);
    expect(g.badgeInside).toBe(true);
    expect(g.badge.left).toBeGreaterThanOrEqual(g.outline.left);
    expect(g.badge.top).toBeGreaterThanOrEqual(g.outline.top);
  });
  it('clamps right and top edges', () => {
    const g = highlightGeometry({ x: 1000, y: 0, width: 280, height: 30 }, vp);
    expect(g.outline.left + g.outline.width).toBeLessThanOrEqual(1277);
    expect(g.outline.top).toBeGreaterThanOrEqual(3);
  });
  it('puts an ordinary element 7 px out with the badge outside', () => {
    const g = highlightGeometry({ x: 300, y: 300, width: 100, height: 40 }, vp);
    expect(g.outline).toEqual({ left: 293, top: 293, width: 114, height: 54 });
    expect(g.badgeInside).toBe(false);
    expect(g.badge).toEqual({ left: 281, top: 281 });
  });
  it('can put the badge at the top right, clear of a link to the left', () => {
    const g = highlightGeometry({ x: 300, y: 300, width: 100, height: 40 }, vp, 4, 3, 'right');
    expect(g.badgeInside).toBe(false);
    expect(g.badge).toEqual({ left: 403, top: 281 });
    expect(g.badge.left).toBeGreaterThan(400); // clear of the element's own text
  });
  it('can put the badge inside, at the left', () => {
    const g = highlightGeometry({ x: 300, y: 300, width: 400, height: 40 }, vp, 4, 3, 'left', true);
    expect(g.badgeInside).toBe(true);
    expect(g.badge.left).toBe(g.outline.left + 5);
  });
  it('takes a smaller offset for tightly packed lines', () => {
    const g = highlightGeometry({ x: 300, y: 300, width: 100, height: 40 }, vp, 1);
    expect(g.outline).toEqual({ left: 296, top: 296, width: 108, height: 48 });
  });
});
