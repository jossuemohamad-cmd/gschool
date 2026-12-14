import * as fs from 'node:fs';
import * as path from 'node:path';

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

interface JpegAsset {
  bytes: Buffer;
  width: number;
  height: number;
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

function readJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 8 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    offset += 2;
    if (marker === 0xd9 || marker === 0xda) break;
    if (offset + 2 > buf.length) break;
    const len = buf.readUInt16BE(offset);
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      if (offset + 7 <= buf.length) {
        const height = buf.readUInt16BE(offset + 3);
        const width = buf.readUInt16BE(offset + 5);
        return { width, height };
      }
    }
    offset += len;
  }
  return null;
}

function loadCompanyLogo(isWamir: boolean): JpegAsset | null {
  const filename = isWamir ? 'wamir-school.jpg' : 'rei-seguranca.jpg';
  const candidates = [
    path.join(__dirname, 'logos', filename),
    path.resolve(process.cwd(), 'src/core/documents-export/logos', filename),
    path.resolve(process.cwd(), 'dist/core/documents-export/logos', filename),
    path.resolve(process.cwd(), 'backend/src/core/documents-export/logos', filename),
  ];

  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      try {
        const bytes = fs.readFileSync(filePath);
        const dims = readJpegDimensions(bytes);
        if (dims) {
          return { bytes, width: dims.width, height: dims.height };
        }
      } catch {
        // tenta próximo caminho
      }
    }
  }
  return null;
}

function encodePdfWinAnsi(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    let byte = 0x3f;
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

function estimateTextWidth(text: string, fontSize: number): number {
  return text.length * fontSize * 0.51;
}

function detectDocBadge(title: string): string {
  const lower = title.toLowerCase();
  if (lower.includes('recibo') && lower.includes('vencimento')) return 'RECIBO DE VENCIMENTO';
  if (lower.includes('recibo')) return 'RECIBO OFICIAL';
  if (lower.includes('factura')) return 'FACTURA';
  return 'RELATÓRIO OFICIAL';
}

export function renderCorporateFallbackPdf(html: string): Buffer {
  const doc = parseCorporateHtml(html);
  const logo = loadCompanyLogo(doc.isWamir);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginX = 38;
  const contentWidth = pageWidth - marginX * 2;

  // Paleta oficial suave por instituição
  const palette = doc.isWamir
    ? {
        primary: '0.102 0.161 0.259', // #1A2942 (Azul Marinho Wamir)
        accent: '0.710 0.580 0.286', // #B59449 (Dourado Wamir)
        softBg: '0.969 0.976 0.988', // #F7F9FC
        headerBg: '0.945 0.957 0.976', // #F1F4F9
        totalBg: '0.961 0.949 0.914', // #F5F2E9 (Dourado bem suave)
        border: '0.847 0.875 0.910', // #D8DFE8
        institutionName: 'Wamir International School',
        institutionSub: 'Vilankulo — Em frente ao campo polivalente • NUIT 400100201',
      }
    : {
        primary: '0.082 0.502 0.780', // #1580C7 (Azul Rei Segurança)
        accent: '0.043 0.369 0.490', // #0B5E7D (Azul Petróleo Rei)
        softBg: '0.949 0.973 0.992', // #F2F8FD
        headerBg: '0.918 0.957 0.988', // #EAF4FC
        totalBg: '0.910 0.953 0.988', // #E8F3FC (Azul bem suave)
        border: '0.812 0.878 0.929', // #CFE0ED
        institutionName: 'Rei Segurança Privada, Lda',
        institutionSub: 'Maputo, Moçambique — Segurança Privada • NUIT 400100202',
      };

  const mainTitle = doc.titles[0] ?? 'Documento Oficial';
  const docBadge = detectDocBadge(mainTitle);
  const isReceiptOrInvoice =
    docBadge === 'RECIBO OFICIAL' ||
    docBadge === 'FACTURA' ||
    docBadge === 'RECIBO DE VENCIMENTO';

  const pages: string[][] = [];
  let cmds: string[] = [];
  let y = pageHeight - 36;

  const startNewPage = (): void => {
    if (cmds.length > 0) {
      pages.push(cmds);
    }
    cmds = [];

    // Faixa superior oficial dupla (cor primária + cor secundária)
    const topY = pageHeight - 28;
    cmds.push(`${palette.primary} rg ${marginX} ${topY.toFixed(2)} ${contentWidth.toFixed(2)} 4 re f`);
    cmds.push(`${palette.accent} rg ${marginX} ${(topY - 2).toFixed(2)} ${contentWidth.toFixed(2)} 1.5 re f`);

    // Cabeçalho suave com borda fina
    const headerHeight = 68;
    const headerBottom = topY - 2 - headerHeight;
    cmds.push(
      `${palette.softBg} rg ${palette.border} RG 0.7 w ${marginX} ${headerBottom.toFixed(2)} ${contentWidth.toFixed(2)} ${headerHeight.toFixed(2)} re B`,
    );

    // Logo oficial à esquerda (se disponível)
    let textStartX = marginX + 14;
    if (logo) {
      const boxH = 52;
      const boxW = Math.min(boxH * (logo.width / logo.height), 68);
      const drawH = boxW * (logo.height / logo.width);
      const imgX = marginX + 12;
      const imgY = headerBottom + (headerHeight - drawH) / 2;

      // Moldura branca limpa atrás do logo
      cmds.push(
        `1 1 1 rg ${palette.border} RG 0.5 w ${(imgX - 3).toFixed(2)} ${(imgY - 3).toFixed(2)} ${(boxW + 6).toFixed(2)} ${(drawH + 6).toFixed(2)} re B`,
      );
      cmds.push(
        `q ${boxW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${imgX.toFixed(2)} ${imgY.toFixed(2)} cm /Im1 Do Q`,
      );
      textStartX = imgX + boxW + 16;
    }

    // Nome da instituição e subtítulo (sem nunca colidir com a data à direita)
    const nameY = headerBottom + headerHeight - 23;
    cmds.push(
      `BT /F2 13.5 Tf ${palette.primary} rg ${textStartX.toFixed(2)} ${nameY.toFixed(2)} Td (${encodePdfWinAnsi(palette.institutionName)}) Tj ET`,
    );
    cmds.push(
      `BT /F1 8.5 Tf 0.35 0.42 0.51 rg ${textStartX.toFixed(2)} ${(nameY - 14).toFixed(2)} Td (${encodePdfWinAnsi(palette.institutionSub)}) Tj ET`,
    );
    cmds.push(
      `BT /F1 8 Tf 0.48 0.55 0.64 rg ${textStartX.toFixed(2)} ${(nameY - 26).toFixed(2)} Td (${encodePdfWinAnsi('Sistema Integrado de Gestão — Documento Oficial')}) Tj ET`,
    );

    // Badge do tipo de documento + data alinhados à direita
    const badgeW = estimateTextWidth(docBadge, 8.5) + 14;
    const badgeX = pageWidth - marginX - 12 - badgeW;
    const badgeY = headerBottom + headerHeight - 26;
    cmds.push(
      `${palette.headerBg} rg ${palette.border} RG 0.6 w ${badgeX.toFixed(2)} ${badgeY.toFixed(2)} ${badgeW.toFixed(2)} 16 re B`,
    );
    cmds.push(
      `BT /F2 8 Tf ${palette.accent} rg ${(badgeX + 7).toFixed(2)} ${(badgeY + 5).toFixed(2)} Td (${encodePdfWinAnsi(docBadge)}) Tj ET`,
    );

    if (doc.dateText) {
      const dateW = estimateTextWidth(doc.dateText, 8.5);
      const dateX = pageWidth - marginX - 12 - dateW;
      cmds.push(
        `BT /F1 8.5 Tf 0.35 0.42 0.51 rg ${dateX.toFixed(2)} ${(badgeY - 14).toFixed(2)} Td (${encodePdfWinAnsi(doc.dateText)}) Tj ET`,
      );
    }

    y = headerBottom - 22;
  };

  const ensureSpace = (neededHeight: number): void => {
    if (y - neededHeight < 62) {
      startNewPage();
    }
  };

  startNewPage();

  // Título do documento com sublinhado suave
  for (const line of wrapText(mainTitle, 74)) {
    ensureSpace(20);
    cmds.push(
      `BT /F2 12 Tf ${palette.primary} rg ${marginX} ${y.toFixed(2)} Td (${encodePdfWinAnsi(line)}) Tj ET`,
    );
    y -= 16;
  }
  cmds.push(
    `${palette.accent} RG 1.2 w ${marginX} ${(y + 8).toFixed(2)} m ${(marginX + 90).toFixed(2)} ${(y + 8).toFixed(2)} l S`,
  );
  y -= 8;

  // Renderizar caixas (.box) como Tabela 2-Colunas Profissional ou Cards KPI
  for (const boxLines of doc.boxes) {
    // Caso 1: Faixa de resumo com separadores "|" (ex.: Relatórios)
    if (boxLines.length === 1 && boxLines[0].includes('|')) {
      const segments = boxLines[0]
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean);
      const cardCount = segments.length;
      const gap = 8;
      const cardW = (contentWidth - gap * (cardCount - 1)) / cardCount;
      const cardH = 38;
      ensureSpace(cardH + 14);

      const cardBottom = y - cardH + 6;
      segments.forEach((seg, idx) => {
        const colonIdx = seg.indexOf(':');
        const label = colonIdx > 0 ? seg.slice(0, colonIdx).trim() : 'Resumo';
        const val = colonIdx > 0 ? seg.slice(colonIdx + 1).trim() : seg;
        const cx = marginX + idx * (cardW + gap);

        cmds.push(
          `${palette.softBg} rg ${palette.border} RG 0.7 w ${cx.toFixed(2)} ${cardBottom.toFixed(2)} ${cardW.toFixed(2)} ${cardH.toFixed(2)} re B`,
        );
        cmds.push(
          `${palette.accent} rg ${cx.toFixed(2)} ${(cardBottom + cardH - 2.5).toFixed(2)} ${cardW.toFixed(2)} 2.5 re f`,
        );
        cmds.push(
          `BT /F1 7.5 Tf 0.40 0.47 0.56 rg ${(cx + 8).toFixed(2)} ${(cardBottom + cardH - 14).toFixed(2)} Td (${encodePdfWinAnsi(fitCell(label.toUpperCase(), 26))}) Tj ET`,
        );
        cmds.push(
          `BT /F2 10 Tf ${palette.primary} rg ${(cx + 8).toFixed(2)} ${(cardBottom + 9).toFixed(2)} Td (${encodePdfWinAnsi(fitCell(val, 24))}) Tj ET`,
        );
      });

      y = cardBottom - 16;
      continue;
    }

    // Caso 2: Tabela estruturada de detalhes (Recibos / Facturas)
    const pairs = boxLines.map((line) => {
      const idx = line.indexOf(':');
      if (idx > 0 && idx < 34) {
        return { label: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() };
      }
      return { label: 'Detalhe', value: line };
    });

    const totalRows = pairs.filter((p) =>
      /valor total|valor a pagar|sal[aá]rio l[ií]quido/i.test(p.label),
    );
    const detailRows = pairs.filter(
      (p) => !/valor total|valor a pagar|sal[aá]rio l[ií]quido/i.test(p.label),
    );

    const labelColW = 148;

    // Cabeçalho da tabela de detalhes
    ensureSpace(26);
    cmds.push(
      `${palette.headerBg} rg ${palette.border} RG 0.7 w ${marginX} ${(y - 18).toFixed(2)} ${contentWidth.toFixed(2)} 20 re B`,
    );
    cmds.push(
      `BT /F2 8.5 Tf ${palette.primary} rg ${(marginX + 10).toFixed(2)} ${(y - 11).toFixed(2)} Td (${encodePdfWinAnsi('CAMPO')}) Tj ET`,
    );
    cmds.push(
      `BT /F2 8.5 Tf ${palette.primary} rg ${(marginX + labelColW + 10).toFixed(2)} ${(y - 11).toFixed(2)} Td (${encodePdfWinAnsi('INFORMAÇÃO DO DOCUMENTO')}) Tj ET`,
    );
    y -= 20;

    detailRows.forEach((row, idx) => {
      const wrappedVal = wrapText(row.value, 64);
      const rowH = Math.max(wrappedVal.length * 13 + 10, 22);
      ensureSpace(rowH + 4);

      const rowBottom = y - rowH + 2;
      const rowBg = idx % 2 === 0 ? '1 1 1' : '0.985 0.990 0.996';
      // Fundo linha + fundo coluna esquerda suave
      cmds.push(
        `${rowBg} rg ${palette.border} RG 0.5 w ${marginX} ${rowBottom.toFixed(2)} ${contentWidth.toFixed(2)} ${rowH.toFixed(2)} re B`,
      );
      cmds.push(
        `${palette.softBg} rg ${marginX + 0.5} ${(rowBottom + 0.5).toFixed(2)} ${(labelColW - 0.5).toFixed(2)} ${(rowH - 1).toFixed(2)} re f`,
      );
      // Divisória vertical entre label e valor
      cmds.push(
        `${palette.border} RG 0.5 w ${(marginX + labelColW).toFixed(2)} ${rowBottom.toFixed(2)} m ${(marginX + labelColW).toFixed(2)} ${(rowBottom + rowH).toFixed(2)} l S`,
      );

      cmds.push(
        `BT /F2 8.5 Tf 0.24 0.30 0.38 rg ${(marginX + 10).toFixed(2)} ${(rowBottom + rowH - 14).toFixed(2)} Td (${encodePdfWinAnsi(fitCell(row.label, 28))}) Tj ET`,
      );

      let vy = rowBottom + rowH - 14;
      for (const vLine of wrappedVal) {
        cmds.push(
          `BT /F1 9 Tf 0.12 0.16 0.23 rg ${(marginX + labelColW + 10).toFixed(2)} ${vy.toFixed(2)} Td (${encodePdfWinAnsi(vLine)}) Tj ET`,
        );
        vy -= 13;
      }

      y = rowBottom - 2;
    });

    // Linha destacada de Total
    for (const tot of totalRows) {
      const rowH = 28;
      ensureSpace(rowH + 6);
      const rowBottom = y - rowH + 2;
      cmds.push(
        `${palette.totalBg} rg ${palette.primary} RG 0.9 w ${marginX} ${rowBottom.toFixed(2)} ${contentWidth.toFixed(2)} ${rowH.toFixed(2)} re B`,
      );
      cmds.push(
        `BT /F2 10.5 Tf ${palette.primary} rg ${(marginX + 10).toFixed(2)} ${(rowBottom + 10).toFixed(2)} Td (${encodePdfWinAnsi(tot.label.toUpperCase())}) Tj ET`,
      );
      const valW = estimateTextWidth(tot.value, 12);
      const valX = pageWidth - marginX - 12 - valW;
      cmds.push(
        `BT /F2 12 Tf ${palette.primary} rg ${valX.toFixed(2)} ${(rowBottom + 9.5).toFixed(2)} Td (${encodePdfWinAnsi(tot.value)}) Tj ET`,
      );
      y = rowBottom - 16;
    }

    if (totalRows.length === 0) {
      y -= 12;
    }
  }

  // Tabelas de dados (Relatórios / Folhas Salariais)
  doc.tables.forEach((table, tableIdx) => {
    if (tableIdx > 0 && doc.titles[tableIdx]) {
      ensureSpace(26);
      cmds.push(
        `BT /F2 10.5 Tf ${palette.primary} rg ${marginX} ${y.toFixed(2)} Td (${encodePdfWinAnsi(fitCell(doc.titles[tableIdx], 80))}) Tj ET`,
      );
      y -= 16;
    }

    const colCount = Math.max(table.headers.length, table.rows[0]?.length ?? 1);
    const colWidth = contentWidth / colCount;
    const maxCharsPerCell = Math.max(Math.floor(colWidth / 5.1) - 1, 8);

    const drawTableHeader = (): void => {
      if (table.headers.length === 0) return;
      ensureSpace(24);
      cmds.push(
        `${palette.headerBg} rg ${palette.border} RG 0.7 w ${marginX} ${(y - 18).toFixed(2)} ${contentWidth.toFixed(2)} 20 re B`,
      );

      table.headers.forEach((header, cIdx) => {
        const label = fitCell(header.toUpperCase(), maxCharsPerCell);
        let cellX = marginX + cIdx * colWidth + 6;
        if (table.rightCols[cIdx]) {
          const est = estimateTextWidth(label, 8);
          cellX = Math.max(marginX + (cIdx + 1) * colWidth - est - 6, marginX + cIdx * colWidth + 3);
        }
        cmds.push(
          `BT /F2 8 Tf ${palette.primary} rg ${cellX.toFixed(2)} ${(y - 11).toFixed(2)} Td (${encodePdfWinAnsi(label)}) Tj ET`,
        );
      });
      y -= 20;
    };

    drawTableHeader();

    table.rows.forEach((row, rIdx) => {
      const rowH = 19;
      if (y - rowH < 62) {
        startNewPage();
        drawTableHeader();
      }

      const rowBottom = y - rowH + 2;
      const zebra = rIdx % 2 === 0 ? '1 1 1' : '0.980 0.988 0.996';
      cmds.push(
        `${zebra} rg ${palette.border} RG 0.45 w ${marginX} ${rowBottom.toFixed(2)} ${contentWidth.toFixed(2)} ${rowH.toFixed(2)} re B`,
      );

      row.forEach((cell, cIdx) => {
        const text = fitCell(cell, maxCharsPerCell);
        let cellX = marginX + cIdx * colWidth + 6;
        if (table.rightCols[cIdx]) {
          const est = estimateTextWidth(text, 8.5);
          cellX = Math.max(marginX + (cIdx + 1) * colWidth - est - 6, marginX + cIdx * colWidth + 3);
        }
        cmds.push(
          `BT /F1 8.5 Tf 0.14 0.18 0.25 rg ${cellX.toFixed(2)} ${(rowBottom + 6).toFixed(2)} Td (${encodePdfWinAnsi(text)}) Tj ET`,
        );
      });

      y = rowBottom - 2;
    });

    y -= 14;
  });

  // Bloco de Assinaturas e Autenticação (Recibos / Facturas)
  if (isReceiptOrInvoice) {
    ensureSpace(78);
    y -= 14;
    const sigW = 190;
    const leftSigX = marginX + 24;
    const rightSigX = pageWidth - marginX - 24 - sigW;

    cmds.push(`0.65 0.71 0.78 RG 0.7 w ${leftSigX.toFixed(2)} ${y.toFixed(2)} m ${(leftSigX + sigW).toFixed(2)} ${y.toFixed(2)} l S`);
    cmds.push(`0.65 0.71 0.78 RG 0.7 w ${rightSigX.toFixed(2)} ${y.toFixed(2)} m ${(rightSigX + sigW).toFixed(2)} ${y.toFixed(2)} l S`);

    cmds.push(
      `BT /F2 8.5 Tf 0.30 0.36 0.45 rg ${(leftSigX + 35).toFixed(2)} ${(y - 13).toFixed(2)} Td (${encodePdfWinAnsi('A Direcção / Tesouraria')}) Tj ET`,
    );
    cmds.push(
      `BT /F2 8.5 Tf 0.30 0.36 0.45 rg ${(rightSigX + 42).toFixed(2)} ${(y - 13).toFixed(2)} Td (${encodePdfWinAnsi('O Utente / Responsável')}) Tj ET`,
    );
    cmds.push(
      `BT /F1 7.5 Tf 0.48 0.55 0.64 rg ${marginX} ${(y - 34).toFixed(2)} Td (${encodePdfWinAnsi('Documento processado electronicamente pela plataforma institucional — válido sem rasuras.')}) Tj ET`,
    );
  }

  if (cmds.length > 0) {
    pages.push(cmds);
  }

  // Rodapé em todas as páginas
  pages.forEach((pageCmds, idx) => {
    const leftFooter = `${palette.institutionName} • Documento Oficial (PT-MZ)`;
    const rightFooter = `Página ${idx + 1} de ${pages.length}`;
    const rightW = estimateTextWidth(rightFooter, 8);

    pageCmds.push(
      `${palette.border} RG 0.6 w ${marginX} 40 m ${(pageWidth - marginX).toFixed(2)} 40 l S`,
    );
    pageCmds.push(
      `BT /F1 8 Tf 0.45 0.52 0.61 rg ${marginX} 27 Td (${encodePdfWinAnsi(leftFooter)}) Tj ET`,
    );
    pageCmds.push(
      `BT /F1 8 Tf 0.45 0.52 0.61 rg ${(pageWidth - marginX - rightW).toFixed(2)} 27 Td (${encodePdfWinAnsi(rightFooter)}) Tj ET`,
    );
  });

  // Montar objectos PDF 1.4 (com imagem XObject JPEG binária se disponível)
  const rawObjects: Buffer[] = [];
  // Obj 1: Catalog, Obj 2: Pages, Obj 3: Helvetica, Obj 4: Helvetica-Bold, Obj 5 (opcional): Logo JPEG
  const hasLogo = Boolean(logo);
  const firstPageObj = hasLogo ? 6 : 5;

  const pageObjNumbers: number[] = [];
  let nextObjNum = firstPageObj;
  const pageBuffers: Buffer[] = [];

  for (const pageCmds of pages) {
    const contentStream = pageCmds.join('\n');
    const contentBuf = Buffer.from(contentStream, 'latin1');
    const pageObjNum = nextObjNum;
    const contentObjNum = nextObjNum + 1;
    nextObjNum += 2;

    pageObjNumbers.push(pageObjNum);
    const xObjectRef = hasLogo ? ' /XObject << /Im1 5 0 R >>' : '';
    pageBuffers.push(
      Buffer.from(
        `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xObjectRef} >> /Contents ${contentObjNum} 0 R >>\nendobj\n`,
        'latin1',
      ),
    );
    pageBuffers.push(
      Buffer.concat([
        Buffer.from(`${contentObjNum} 0 obj\n<< /Length ${contentBuf.length} >>\nstream\n`, 'latin1'),
        contentBuf,
        Buffer.from('\nendstream\nendobj\n', 'latin1'),
      ]),
    );
  }

  rawObjects.push(Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', 'latin1'));
  rawObjects.push(
    Buffer.from(
      `2 0 obj\n<< /Type /Pages /Kids [${pageObjNumbers.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNumbers.length} >>\nendobj\n`,
      'latin1',
    ),
  );
  rawObjects.push(
    Buffer.from(
      '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
      'latin1',
    ),
  );
  rawObjects.push(
    Buffer.from(
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
      'latin1',
    ),
  );

  if (logo) {
    rawObjects.push(
      Buffer.concat([
        Buffer.from(
          `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logo.bytes.length} >>\nstream\n`,
          'latin1',
        ),
        logo.bytes,
        Buffer.from('\nendstream\nendobj\n', 'latin1'),
      ]),
    );
  }

  rawObjects.push(...pageBuffers);

  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')];
  let currentOffset = chunks[0].length;
  const offsets: number[] = [0];

  for (const objBuf of rawObjects) {
    offsets.push(currentOffset);
    chunks.push(objBuf);
    currentOffset += objBuf.length;
  }

  const xrefOffset = currentOffset;
  let xrefStr = `xref\n0 ${rawObjects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xrefStr += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xrefStr += `trailer\n<< /Size ${rawObjects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(Buffer.from(xrefStr, 'latin1'));

  return Buffer.concat(chunks);
}
