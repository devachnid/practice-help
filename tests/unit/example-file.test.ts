import { describe, it, expect } from 'vitest';
import { examplePdf, pdfUpload } from '../../capture/example-file';

describe('examplePdf', () => {
  const pdf = examplePdf('Example certificate', ['Not a real document (Fire safety)']);
  const text = pdf.toString('latin1');

  it('starts and ends like a PDF, so Practice HR accepts it as one', () => {
    expect(text.startsWith('%PDF-')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
  });

  it('says it is an example, escaping brackets', () => {
    expect(text).toContain('(Example certificate) Tj');
    expect(text).toContain('(Not a real document \\(Fire safety\\)) Tj');
  });

  it('points startxref and each xref entry at the right byte', () => {
    const start = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(start, start + 4)).toBe('xref');
    const entries = [...text.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    expect(entries).toHaveLength(5);
    entries.forEach((off, i) => expect(text.slice(off, off + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
  });

  it('is small', () => {
    expect(pdf.length).toBeLessThan(2000);
    expect(pdfUpload('a.pdf', 'Example').mimeType).toBe('application/pdf');
  });
});
