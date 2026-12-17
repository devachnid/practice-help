/** Small, obviously fictional files for the captures' uploads (a certificate,
 *  a policy). Never a real document: each page says it is an example. */

const escape = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);

/** A one-page A4 PDF: `title` in large type, then each of `lines`. Practice HR
 *  checks only that the bytes start like a PDF; this is also a valid one. */
export function examplePdf(title: string, lines: string[] = []): Buffer {
  const text = [
    'BT',
    '/F1 28 Tf 72 740 Td',
    `(${escape(title)}) Tj`,
    '/F1 14 Tf',
    ...lines.flatMap((l) => ['0 -32 Td', `(${escape(l)}) Tj`]),
    'ET',
  ].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(text, 'latin1')} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(body, 'latin1'));
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(body, 'latin1');
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('');
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

/** The shape Playwright's setInputFiles takes. */
export function pdfUpload(name: string, title: string, lines: string[] = []) {
  return { name, mimeType: 'application/pdf', buffer: examplePdf(title, lines) };
}
