import type { AcademicResource } from '../types/academic.ts';

function sanitizePdfAscii(text: string): string {
  return text
    .replace(/[\u2014\u2013]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '*')
    .replace(/\u2192/g, '->')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function escapePdfString(text: string): string {
  return sanitizePdfAscii(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const words = sanitizePdfAscii(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }

  if (current) {
    lines.push(current);
  }
  return lines;
}

interface PdfLine {
  text: string;
  font: 'F1' | 'F2';
  size: number;
  spaceAfter?: number;
}

export function generateDemoResourcePdf(resource: AcademicResource): Buffer {
  const lines: PdfLine[] = [
    {
      text: 'DEMO SAMPLE - NOT AN OFFICIAL QUESTION PAPER',
      font: 'F2',
      size: 12,
      spaceAfter: 6,
    },
    {
      text: 'StudyVault Demo Content Preview Document',
      font: 'F1',
      size: 10,
      spaceAfter: 12,
    },
  ];

  for (const titleLine of wrapText(resource.title, 68)) {
    lines.push({ text: titleLine, font: 'F2', size: 15, spaceAfter: 4 });
  }
  lines.push({ text: '', font: 'F1', size: 10, spaceAfter: 4 });

  const metaRows = [
    `Subject: ${resource.subject}`,
    `Branch: ${resource.branch}${resource.specialization ? ` (${resource.specialization})` : ''}`,
    `Academic Level: ${resource.academicYear} | ${resource.semester}`,
    `Category: ${resource.category}`,
    `Campus Structure: ${resource.college}`,
    `Attribution: ${resource.uploaderLabel}`,
  ];

  for (const row of metaRows) {
    for (const wrapped of wrapText(row, 84)) {
      lines.push({ text: wrapped, font: 'F1', size: 10, spaceAfter: 3 });
    }
  }

  lines.push({ text: '--------------------------------------------------------------------------', font: 'F1', size: 10, spaceAfter: 8 });
  lines.push({ text: 'Summary', font: 'F2', size: 12, spaceAfter: 4 });

  for (const descLine of wrapText(resource.description, 84)) {
    lines.push({ text: descLine, font: 'F1', size: 10.5, spaceAfter: 3 });
  }
  lines.push({ text: '', font: 'F1', size: 10, spaceAfter: 6 });

  if (resource.previewSections && resource.previewSections.length > 0) {
    for (const section of resource.previewSections) {
      for (const hLine of wrapText(section.heading, 74)) {
        lines.push({ text: hLine, font: 'F2', size: 12, spaceAfter: 4 });
      }
      for (const bLine of wrapText(section.body, 84)) {
        lines.push({ text: bLine, font: 'F1', size: 10.5, spaceAfter: 3 });
      }
      if (section.points) {
        for (const point of section.points) {
          const wrappedPoint = wrapText(`* ${point}`, 80);
          for (const pLine of wrappedPoint) {
            lines.push({ text: pLine, font: 'F1', size: 10, spaceAfter: 3 });
          }
        }
      }
      lines.push({ text: '', font: 'F1', size: 10, spaceAfter: 6 });
    }
  }

  lines.push({
    text: 'DEMO SAMPLE - Original educational sample prepared for StudyVault MVP.',
    font: 'F1',
    size: 9,
    spaceAfter: 0,
  });

  // Build single-page or multi-page stream
  const pages: string[] = [];
  let streamCommands: string[] = [];
  let y = 752;
  const bottomMargin = 54;

  for (const line of lines) {
    const lineHeight = line.size + (line.spaceAfter ?? 4);
    if (y - lineHeight < bottomMargin) {
      pages.push(streamCommands.join('\n'));
      streamCommands = [];
      y = 752;
      streamCommands.push(
        `BT /F2 9 Tf 54 ${y} Td (${escapePdfString('DEMO SAMPLE - NOT AN OFFICIAL QUESTION PAPER (Continued)')}) Tj ET`
      );
      y -= 20;
    }

    if (line.text.trim().length > 0) {
      streamCommands.push(
        `BT /${line.font} ${line.size} Tf 54 ${y} Td (${escapePdfString(line.text)}) Tj ET`
      );
    }
    y -= lineHeight;
  }

  if (streamCommands.length > 0) {
    pages.push(streamCommands.join('\n'));
  }

  // Construct PDF objects
  // 1: Catalog, 2: Pages, 3: Font Regular (Helvetica), 4: Font Bold (Helvetica-Bold)
  const objects: string[] = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  const pageObjStart = 5;
  const kidsRefs: string[] = [];
  const pageObjects: string[] = [];
  const contentObjects: string[] = [];

  pages.forEach((content, index) => {
    const pageObjNum = pageObjStart + index * 2;
    const contentObjNum = pageObjNum + 1;
    kidsRefs.push(`${pageObjNum} 0 R`);

    pageObjects.push(
      `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNum} 0 R >>\nendobj\n`
    );

    const byteLength = Buffer.byteLength(content, 'latin1');
    contentObjects.push(
      `${contentObjNum} 0 obj\n<< /Length ${byteLength} >>\nstream\n${content}\nendstream\nendobj\n`
    );
  });

  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${kidsRefs.join(' ')}] /Count ${pages.length} >>\nendobj\n`
  );
  objects.push(
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n'
  );
  objects.push(
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n'
  );

  for (let i = 0; i < pageObjects.length; i++) {
    objects.push(pageObjects[i]);
    objects.push(contentObjects[i]);
  }

  let pdfBody = '%PDF-1.4\n';
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdfBody, 'latin1'));
    pdfBody += obj;
  }

  const xrefStart = Buffer.byteLength(pdfBody, 'latin1');
  pdfBody += `xref\n0 ${offsets.length}\n`;
  pdfBody += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    const offsetStr = String(offsets[i]).padStart(10, '0');
    pdfBody += `${offsetStr} 00000 n \n`;
  }

  pdfBody += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdfBody, 'latin1');
}
