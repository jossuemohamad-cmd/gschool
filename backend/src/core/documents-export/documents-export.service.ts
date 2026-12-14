import { Injectable, Logger } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import * as fs from 'node:fs';
import * as puppeteer from 'puppeteer';
import { renderCorporateFallbackPdf } from './pdf-fallback';

export interface ExcelColumnDef {
  header: string;
  key: string;
  width?: number;
}

@Injectable()
export class DocumentsExportService {
  private readonly logger = new Logger(DocumentsExportService.name);

  async generatePdfFromHtml(html: string): Promise<Buffer> {
    const executablePath = this.resolveBrowserExecutablePath();
    if (!executablePath) {
      return renderCorporateFallbackPdf(html);
    }

    try {
      const browser = await puppeteer.launch({
        executablePath,
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });

      try {
        const page = await browser.newPage();
        await page.setContent(html, { waitUntil: 'networkidle0' });
        const pdfBytes = await page.pdf({
          format: 'A4',
          printBackground: true,
          margin: { top: '16mm', right: '14mm', bottom: '16mm', left: '14mm' },
        });
        return Buffer.from(pdfBytes);
      } finally {
        await browser.close();
      }
    } catch (error) {
      this.logger.warn(
        `Puppeteer indisponível (${error instanceof Error ? error.message : String(error)}). A usar gerador PDF nativo.`,
      );
      return renderCorporateFallbackPdf(html);
    }
  }

  async generateExcelBuffer(
    sheetName: string,
    columns: ExcelColumnDef[],
    rows: Array<Record<string, string | number>>,
  ): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(sheetName);

    sheet.columns = columns.map((col) => ({
      header: col.header,
      key: col.key,
      width: col.width ?? 22,
    }));

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F172A' },
    };

    for (const row of rows) {
      sheet.addRow(row);
    }

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  }

  wrapCorporateHtml(institutionName: string, title: string, bodyHtml: string): string {
    const today = new Date();
    const dateStr = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
    const isWamir = institutionName.toLowerCase().includes('wamir');
    const primaryColor = isWamir ? '#1A2942' : '#1580C7';
    const accentColor = isWamir ? '#B59449' : '#0B5E7D';
    return `<!doctype html>
<html lang="pt-MZ">
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: Arial, sans-serif; color: #1e293b; font-size: 12px; margin: 0; }
    .header { border-bottom: 3px solid ${primaryColor}; padding-bottom: 10px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
    .brand { font-size: 16px; font-weight: bold; color: ${primaryColor}; }
    .subtitle { font-size: 11px; color: #64748b; margin-top: 2px; }
    .title { font-size: 14px; font-weight: bold; color: ${accentColor}; margin: 12px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th { background: #f1f5f9; color: #334155; text-align: left; font-size: 11px; padding: 8px; border-bottom: 1px solid #cbd5e1; }
    td { padding: 7px 8px; border-bottom: 1px solid #e2e8f0; font-size: 11px; }
    .right { text-align: right; font-variant-numeric: tabular-nums; }
    .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; margin-top: 12px; }
    .footer { margin-top: 24px; font-size: 10px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 8px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">${institutionName}</div>
      <div class="subtitle">Grupo Holding — Documento Oficial</div>
    </div>
    <div class="subtitle">Emitido em ${dateStr}</div>
  </div>
  <div class="title">${title}</div>
  ${bodyHtml}
  <div class="footer">Documento gerado electronicamente pela Plataforma Holding (PT-MZ).</div>
</body>
</html>`;
  }

  formatCurrencyMT(value: string | number): string {
    const num = typeof value === 'string' ? Number.parseFloat(value) : value;
    const safe = Number.isFinite(num) ? num : 0;
    const [intPart, decPart] = safe.toFixed(2).split('.');
    return `${intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${decPart} MT`;
  }

  formatDateMZ(date: Date | string): string {
    const d = date instanceof Date ? date : new Date(date);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  private resolveBrowserExecutablePath(): string | undefined {
    const fromEnv = process.env.PUPPETEER_EXECUTABLE_PATH;
    if (fromEnv && fs.existsSync(fromEnv)) {
      return fromEnv;
    }

    const candidates = [
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/google-chrome',
    ];

    return candidates.find((candidate) => fs.existsSync(candidate));
  }
}
