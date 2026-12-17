import { describe, expect, it } from 'vitest';
import { captureNames, lintPage } from '../../scripts/lint-content';

const caps = new Set(['leave/request']);
// Pages are drafts unless a test says otherwise (the draft-or-reviewed rule).
const fm = (data: Record<string, string>) =>
  `---\n${Object.entries({ draft: 'true', ...data })
    .filter(([, v]) => v !== '')
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n')}\n---\n`;
const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ');
const rules = (f: ReturnType<typeof lintPage>) => f.map((x) => `${x.level}:${x.rule}`);
const taskFm = fm({ title: 'T', kind: 'task', roles: '[employee]' });
const ruleFm = (sources: string) => fm({ title: 'R', kind: 'rule', sources });

describe('lintPage', () => {
  it('clean page gives no findings', () => {
    const src = `${taskFm}\n## Steps\n\nOpen the **Leave** page.\n\n<Shot src="leave/request" alt="The leave form" />\n`;
    expect(lintPage('how-to/leave/request.mdx', src, caps)).toEqual([]);
  });

  describe('task-needs-roles', () => {
    it('errors on a how-to task without roles', () => {
      const f = lintPage('how-to/a.mdx', fm({ title: 'T', kind: 'task' }) + '\nBody.\n', caps);
      expect(rules(f)).toContain('error:task-needs-roles');
    });
    it('errors on a how-to page that is not a task', () => {
      const f = lintPage('how-to/a.mdx', fm({ title: 'T', roles: '[employee]' }) + '\nBody.\n', caps);
      expect(rules(f)).toContain('error:task-needs-roles');
    });
    it('ignores pages outside how-to', () => {
      expect(lintPage('concepts/a.mdx', fm({ title: 'T' }) + '\nBody.\n', caps)).toEqual([]);
    });
  });

  describe('rule-needs-sources', () => {
    it('errors on a rules page with empty sources', () => {
      const f = lintPage('rules/a.mdx', fm({ title: 'R', kind: 'rule', sources: '[]' }) + '\nBody.\n', caps);
      expect(rules(f)).toContain('error:rule-needs-sources');
    });
    it('errors on a rules page with no sources field', () => {
      const f = lintPage('rules/a.mdx', fm({ title: 'R', kind: 'rule' }) + '\nBody.\n', caps);
      expect(rules(f)).toContain('error:rule-needs-sources');
    });
    it('passes with sources', () => {
      expect(lintPage('rules/a.mdx', ruleFm('[Q-05]') + '\n## In short\n\nBody.\n', caps)).toEqual([]);
    });
  });

  describe('under-review', () => {
    for (const q of ['Q-01', 'Q-02', 'Q-03', 'Q-13']) {
      it(`errors for ${q} without the note`, () => {
        const f = lintPage('rules/a.mdx', ruleFm(`[${q}]`) + '\nBody.\n', caps);
        expect(rules(f)).toContain('error:under-review');
      });
    }
    it('applies outside rules/ too (finding M6a)', () => {
      const f = lintPage('how-to/payroll/a.mdx', fm({ title: 'T', kind: 'task', roles: '[employee]', sources: '[Q-02]' }) + '\nBody.\n', caps);
      expect(rules(f)).toEqual(['error:under-review']);
      expect(lintPage('how-it-works/a.mdx', fm({ title: 'C', sources: '[Q-13]' }) + '\n<UnderReview topic="Q-13">x</UnderReview>\n', caps)).toEqual([]);
    });
    it('passes with <UnderReview>', () => {
      const f = lintPage('rules/a.mdx', ruleFm('[Q-01]') + '\n<UnderReview />\n\n## In short\n\nBody.\n', caps);
      expect(f).toEqual([]);
    });
  });

  describe('shot-alt', () => {
    it('errors on empty alt', () => {
      const f = lintPage('a.mdx', fm({ title: 'T' }) + '\n<Shot src="leave/request" alt="" />\n', caps);
      expect(rules(f)).toContain('error:shot-alt');
    });
    it('errors on missing alt', () => {
      const f = lintPage('a.mdx', fm({ title: 'T' }) + '\n<Shot src="leave/request" />\n', caps);
      expect(rules(f)).toContain('error:shot-alt');
    });
  });

  describe('clip-caption', () => {
    it('errors on a missing caption', () => {
      const f = lintPage('a.mdx', fm({ title: 'T' }) + '\n<Clip src="leave/request" />\n', caps);
      expect(rules(f)).toContain('error:clip-caption');
    });
    it('errors on an empty caption', () => {
      const f = lintPage('a.mdx', fm({ title: 'T' }) + '\n<Clip src="leave/request" caption="" />\n', caps);
      expect(rules(f)).toContain('error:clip-caption');
    });
    it('passes with a caption', () => {
      const f = lintPage('a.mdx', fm({ title: 'T' }) + '\n<Clip src="leave/request" caption="Asking for leave" />\n', caps);
      expect(f).toEqual([]);
    });
  });

  describe('capture-exists', () => {
    it('errors on a Shot with a missing capture', () => {
      const f = lintPage('a.mdx', fm({ title: 'T' }) + '\n<Shot src="leave/missing" alt="a"/>\n', caps);
      expect(rules(f)).toEqual(['error:capture-exists']);
      expect(f[0].message).toContain('leave/missing');
    });
    it('errors on a Clip with a missing capture', () => {
      const f = lintPage('a.mdx', fm({ title: 'T' }) + '\n<Clip src="leave/missing" caption="c"/>\n', caps);
      expect(rules(f)).toEqual(['error:capture-exists']);
    });
  });

  describe('length', () => {
    const page = (n: number) => taskFm + `\nimport Shot from '../x.astro';\n\n<Shot src="leave/request" alt="${words(50)}" />\n\n\`\`\`\n${words(500)}\n\`\`\`\n\n${words(n)}\n`;
    it('no finding at 300 words', () => {
      expect(lintPage('how-to/a.mdx', page(300), caps)).toEqual([]);
    });
    it('warns at 301 to 400 words', () => {
      expect(rules(lintPage('how-to/a.mdx', page(301), caps))).toEqual(['warning:length']);
      expect(rules(lintPage('how-to/a.mdx', page(400), caps))).toEqual(['warning:length']);
    });
    it('errors over 400 words', () => {
      expect(rules(lintPage('how-to/a.mdx', page(401), caps))).toEqual(['error:length']);
    });
    it('counts headings', () => {
      const src = taskFm + `\n# ${words(301)}\n`;
      expect(rules(lintPage('how-to/a.mdx', src, caps))).toEqual(['warning:length']);
    });
    it('does not apply to rules or concept pages', () => {
      expect(lintPage('rules/a.mdx', ruleFm('[Q-05]') + `\n## In short\n\nOne.\n\n${words(500)}\n`, caps)).toEqual([]);
      expect(lintPage('how-it-works/a.mdx', fm({ title: 'C', kind: 'concept' }) + `\n${words(500)}\n`, caps)).toEqual([]);
    });
    it('applies to task pages outside how-to, such as getting-started (finding M6c)', () => {
      expect(rules(lintPage('getting-started/a.mdx', taskFm + `\n${words(401)}\n`, caps))).toEqual(['error:length']);
    });
  });

  describe('in-short', () => {
    it('errors on a rules page without In short', () => {
      expect(rules(lintPage('rules/a.mdx', ruleFm('[Q-05]') + '\n## Example\n\nText.\n', caps))).toEqual(['error:in-short']);
    });
    it('errors on more than three sentences', () => {
      const src = ruleFm('[Q-05]') + '\n## In short\n\nOne. Two. Three. Four.\n\n## A worked example\n\nMore. Text. Here. Now.\n';
      expect(rules(lintPage('rules/a.mdx', src, caps))).toEqual(['error:in-short']);
    });
    it('passes three sentences and ignores the under-review note', () => {
      const src = ruleFm('[Q-05]') + '\n## In short\n\nOne. Two. Three.\n\n<UnderReview topic="Q-03">Checked. By the adviser.</UnderReview>\n';
      expect(lintPage('rules/a.mdx', src, caps)).toEqual([]);
    });
  });

  describe('draft-or-reviewed (finding M6b)', () => {
    it('errors on a page with neither draft nor reviewed', () => {
      expect(rules(lintPage('glossary.mdx', fm({ title: 'G', draft: '' }) + '\nText.\n', caps))).toEqual(['error:draft-or-reviewed']);
    });
    it('passes an approved page with its reviewed line', () => {
      expect(lintPage('glossary.mdx', fm({ title: 'G', draft: '', reviewed: '2027-03-10, A. Manager' }) + '\nText.\n', caps)).toEqual([]);
    });
    it('errors on a reviewed line without a name, or on a page that is both', () => {
      expect(rules(lintPage('glossary.mdx', fm({ title: 'G', draft: '', reviewed: '2027-03-10' }) + '\nText.\n', caps))).toEqual(['error:draft-or-reviewed']);
      expect(rules(lintPage('glossary.mdx', fm({ title: 'G', reviewed: '2027-03-10, A. Manager' }) + '\nText.\n', caps))).toEqual(['error:draft-or-reviewed']);
    });
    it('exempts the home page and the role pages', () => {
      expect(lintPage('index.mdx', fm({ title: 'H', draft: '' }) + '\nText.\n', caps)).toEqual([]);
      expect(lintPage('roles/employee.mdx', fm({ title: 'E', draft: '' }) + '\nText.\n', caps)).toEqual([]);
    });
  });

  describe('banned-phrase', () => {
    const phrases = ['it is important to note', 'please note', 'simply', 'just click', 'in order to', 'leverage', 'seamless', 'robust', 'delve', 'navigate to', 'utilise', 'a variety of'];
    for (const p of phrases) {
      it(`errors on "${p}" (any case)`, () => {
        const f = lintPage('a.mdx', fm({ title: 'T' }) + `\nSome text. ${p.toUpperCase()} here.\n`, caps);
        expect(rules(f)).toEqual(['error:banned-phrase']);
        expect(f[0].message.toLowerCase()).toContain(p);
      });
    }
    it('ignores phrases in code', () => {
      expect(lintPage('a.mdx', fm({ title: 'T' }) + '\n```\nsimply\n```\n', caps)).toEqual([]);
    });
  });
});

describe('captureNames', () => {
  it('strips extensions and folds posters into the clip name', () => {
    const names = captureNames(['leave/request.webp', 'leave/clip.mp4', 'leave/clip.poster.webp']);
    expect([...names].sort()).toEqual(['leave/clip', 'leave/request']);
  });
});

describe('tags containing ">" in attribute values', () => {
  const body = (s: string) => `${fm({ title: 'T' })}\n${s}\n`;
  it('does not report a false shot-alt for alt="a > b"', () => {
    expect(lintPage('concepts/a.mdx', body('<Shot src="leave/request" alt="a > b" />'), caps)).toEqual([]);
  });
  it('does not report a false clip-caption for a caption containing ">"', () => {
    expect(lintPage('concepts/a.mdx', body('<Clip src="leave/request" caption="Click Next > Save" />'), caps)).toEqual([]);
  });
  it('copes with => inside a {} attribute', () => {
    const f = lintPage('concepts/a.mdx', body('<Shot src="leave/request" alt="ok" data={items.map((i) => i)} />'), caps);
    expect(f).toEqual([]);
  });
  it('still reports a missing alt on such a tag', () => {
    const f = lintPage('concepts/a.mdx', body('<Shot src="leave/request" title="a > b" />'), caps);
    expect(rules(f)).toContain('error:shot-alt');
  });
});
