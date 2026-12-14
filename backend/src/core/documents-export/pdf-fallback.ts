interface ParsedTable {
  headers: string[];
  rightCols: boolean[];
  rows: string[][];
}

interface ParsedDocument {
  brand: string;
  dateText: string;
  titles: string[];
  boxes: string[][];
  tables: ParsedTable[];
  isWamir: boolean;
}

const WIN_ANSI_EXTRA: Record<number, number> = {
  0x20ac: 0x80, // €
  0x2013: 0x96, // –
  0x2014: 0x97, // —
  0x2018: 0x91, // ‘
  0x2019: 0x92, // ’
  0x201c: 0x93, // “
  0x201d: 0x94, // ”
  0x2022: 0x95, // •
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '));
}

function parseCorporateHtml(html: string): ParsedDocument {
  const brandMatch = html.match(/<div class="brand">([\s\S]*?)<\/div>/i);
  const brand = brandMatch ? stripTags(brandMatch[1]) : 'Plataforma Holding';

  const dateMatch = html.match(/Emitido em\s*([^<]+)/i);
  const dateText = dateMatch ? `Emitido em ${decodeHtmlEntities(dateMatch[1])}` : '';

  const titles: string[] = [];
  for (const m of html.matchAll(/<div class="title"[^>]*>([\s\S]*?)<\/div>/gi)) {
    const t = stripTags(m[1]);
    if (t) titles.push(t);
  }

  const boxes: string[][] = [];
  for (const m of html.matchAll(/<div class="box"[^>]*>([\s\S]*?)<\/div>/gi)) {
    const inner = m[1];
    const pMatches = Array.from(inner.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi));
    if (pMatches.length > 0) {
      boxes.push(pMatches.map((p) => stripTags(p[1])).filter(Boolean));
    } else {
      const single = stripTags(inner);
      if (single) boxes.push([single]);
    }
  }

  const tables: ParsedTable[] = [];
  for (const tm of html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)) {
    const tableHtml = tm[1];
    const headers: string[] = [];
    const rightCols: boolean[] = [];

    const theadMatch = tableHtml.match(/<thead[^>]*>([\s\S]*?)<\/thead>/i);
    if (theadMatch) {
      for (const th of theadMatch[1].matchAll(/<th([^>]*)>([\s\S]*?)<\/th>/gi)) {
        rightCols.push(/class="[^"]*right[^"]*"/i.test(th[1]));
        headers.push(stripTags(th[2]));
      }
    }

    const rows: string[][] = [];
    const tbodyMatch = tableHtml.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
    const rowsSource = tbodyMatch ? tbodyMatch[1] : tableHtml;
    for (const tr of rowsSource.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells = Array.from(tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)).map((td) =>
        stripTags(td[1]),
      );
      if (cells.length > 0) {
        rows.push(cells);
      }
    }

    tables.push({ headers, rightCols, rows });
  }

  return {
    brand,
    dateText,
    titles,
    boxes,
    tables,
    isWamir: brand.toLowerCase().includes('wamir'),
  };
}

function encodePdfWinAnsi(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    let byte = 0x3f; // '?'
    if (code >= 0x20 && code <= 0xff) {
      byte = code;
    } else if (WIN_ANSI_EXTRA[code] !== undefined) {
      byte = WIN_ANSI_EXTRA[code];
    }

    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) {
      out += '\\' + String.fromCharCode(byte);
    } else if (byte < 0x20 || byte > 0x7e) {
      out += '\\' + byte.toString(8).padStart(3, '0');
    } else {
      out += String.fromCharCode(byte);
    }
  }
  return out;
}

function wrapText(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function fitCell(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return text.slice(0, Math.max(maxChars - 3, 1)) + '...';
}

export function renderCorporateFallbackPdf(html: string): Buffer {
  const doc = parseCorporateHtml(html);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 40;
  const contentWidth = pageWidth - marginX * 2;
  const primaryRgb = doc.isWamir ? '0.102 0.161 0.259' : '0.082 0.502 0.780';
  const accentRgb = doc.isWamir ? '0.710 0.580 0.286' : '0.043 0.369 0.490';

  const pages: string[][] = [];
  let cmds: string[] = [];
  let y = pageHeight - 48;

  const startNewPage = (withHeader: boolean): void => {
    if (cmds.length > 0) {
      pages.push(cmds);
    }
    cmds = [];
    y = pageHeight - 48;

    if (withHeader) {
      // Brand name
      cmds.push(`BT /F2 14 Tf ${primaryRgb} rg ${marginX} ${y.toFixed(2)} Td (${encodePdfWinAnsi(fitCell(doc.brand, 68))}) Tj ET`);
      if (doc.dateText) {
        const dateEstWidth = doc.dateText.length * 4.7;
        const dateX = pageWidth - marginX - dateEstWidth;
        cmds.push(`BT /F1 9 Tf 0.39 0.45 0.55 rg ${dateX.toFixed(2)} ${y.toFixed(2)} Td (${encodePdfWinAnsi(doc.dateText)}) Tj ET`);
      }
      y -= 14;
      cmds.push(`BT /F1 9 Tf 0.39 0.45 0.55 rg ${marginX} ${y.toFixed(2)} Td (${encodePdfWinAnsi('Grupo Holding — Documento Oficial')}) Tj ET`);
      y -= 10;
      cmds.push(`${primaryRgb} RG 1.8 w ${marginX} ${y.toFixed(2)} m ${(pageWidth - marginX).toFixed(2)} ${y.toFixed(2)} l S`);
      y -= 20;
    }
  };

  const ensureSpace = (neededHeight: number): void => {
    if (y - neededHeight < 55) {
      startNewPage(true);
    }
  };

  startNewPage(true);

  // Main title
  if (doc.titles.length > 0) {
    for (const line of wrapText(doc.titles[0], 72)) {
      ensureSpace(18);
      cmds.push(`BT /F2 12 Tf ${accentRgb} rg ${marginX} ${y.toFixed(2)} Td (${encodePdfWinAnsi(line)}) Tj ET`);
      y -= 16;
    }
    y -= 6;
  }

  // Summary / detail boxes
  for (const boxLines of doc.boxes) {
    const wrapped: string[] = [];
    for (const line of boxLines) {
      wrapped.push(...wrapText(line, 88));
    }
    const boxHeight = wrapped.length * 14 + 16;
    ensureSpace(boxHeight + 10);

    const boxBottom = y - boxHeight + 10;
    cmds.push(`0.97 0.98 0.99 rg 0.88 0.91 0.94 RG 0.8 w ${marginX} ${boxBottom.toFixed(2)} ${contentWidth.toFixed(2)} ${boxHeight.toFixed(2)} re B`);

    let textY = y - 6;
    for (const line of wrapped) {
      cmds.push(`BT /F1 9.5 Tf 0.12 0.16 0.23 rg ${(marginX + 10).toFixed(2)} ${textY.toFixed(2)} Td (${encodePdfWinAnsi(line)}) Tj ET`);
      textY -= 14;
    }
    y = boxBottom - 16;
  }

  // Tables (with secondary titles if present)
  doc.tables.forEach((table, tableIdx) => {
    if (tableIdx > 0 && doc.titles[tableIdx]) {
      ensureSpace(24);
      cmds.push(`BT /F2 11 Tf ${accentRgb} rg ${marginX} ${y.toFixed(2)} Td (${encodePdfWinAnsi(fitCell(doc.titles[tableIdx], 80))}) Tj ET`);
      y -= 16;
    }

    const colCount = Math.max(table.headers.length, table.rows[0]?.length ?? 1);
    const colWidth = contentWidth / colCount;
    const maxCharsPerCell = Math.max(Math.floor(colWidth / 5.2) - 1, 8);

    const drawTableHeader = (): void => {
      if (table.headers.length === 0) return;
      ensureSpace(24);
      cmds.push(`0.94 0.96 0.98 rg ${marginX} ${(y - 16).toFixed(2)} ${contentWidth.toFixed(2)} 18 re f`);
      cmds.push(`0.80 0.84 0.88 RG 0.7 w ${marginX} ${(y - 16).toFixed(2)} m ${(pageWidth - marginX).toFixed(2)} ${(y - 16).toFixed(2)} l S`);

      table.headers.forEach((header, cIdx) => {
        const label = fitCell(header, maxCharsPerCell);
        const cellX = marginX + cIdx * colWidth + 4;
        cmds.push(`BT /F2 8.5 Tf 0.20 0.25 0.33 rg ${cellX.toFixed(2)} ${(y - 10).toFixed(2)} Td (${encodePdfWinAnsi(label)}) Tj ET`);
      });
      y -= 20;
    };

    drawTableHeader();

    for (const row of table.rows) {
      if (y - 18 < 55) {
        startNewPage(true);
        drawTableHeader();
      }

      row.forEach((cell, cIdx) => {
        const text = fitCell(cell, maxCharsPerCell);
        let cellX = marginX + cIdx * colWidth + 4;
        if (table.rightCols[cIdx]) {
          const estWidth = text.length * 4.5;
          cellX = Math.max(marginX + (cIdx + 1) * colWidth - estWidth - 4, marginX + cIdx * colWidth + 2);
        }
        cmds.push(`BT /F1 8.5 Tf 0.12 0.16 0.23 rg ${cellX.toFixed(2)} ${(y - 10).toFixed(2)} Td (${encodePdfWinAnsi(text)}) Tj ET`);
      });

      cmds.push(`0.89 0.91 0.94 RG 0.4 w ${marginX} ${(y - 15).toFixed(2)} m ${(pageWidth - marginX).toFixed(2)} ${(y - 15).toFixed(2)} l S`);
      y -= 17;
    }

    y -= 12;
  });

  if (cmds.length > 0) {
    pages.push(cmds);
  }

  // Add footer to every page
  pages.forEach((pageCmds, idx) => {
    const footer = `Documento gerado electronicamente pela Plataforma Holding (PT-MZ) — Página ${idx + 1} de ${pages.length}`;
    pageCmds.push(`0.89 0.91 0.94 RG 0.5 w ${marginX} 38 m ${(pageWidth - marginX).toFixed(2)} 38 l S`);
    pageCmds.push(`BT /F1 8 Tf 0.39 0.45 0.55 rg ${marginX} 26 Td (${encodePdfWinAnsi(footer)}) Tj ET`);
  });

  // Assemble PDF 1.4 objects
  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  const pageObjNumbers: number[] = [];
  let nextObjNum = 5;
  const pageObjects: string[] = [];

  for (const pageCmds of pages) {
    const contentStream = pageCmds.join('\n');
    const contentLen = Buffer.byteLength(contentStream, 'latin1');
    const pageObjNum = nextObjNum;
    const contentObjNum = nextObjNum + 1;
    nextObjNum += 2;

    pageObjNumbers.push(pageObjNum);
    pageObjects.push(
      `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNum} 0 R >>\nendobj\n`,
    );
    pageObjects.push(
      `${contentObjNum} 0 obj\n<< /Length ${contentLen} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
    );
  }

  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNumbers.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNumbers.length} >>\nendobj\n`,
  );
  objects.push(
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
  );
  objects.push(
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
  );
  objects.push(...pageObjects);

  let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'latin1');
}
