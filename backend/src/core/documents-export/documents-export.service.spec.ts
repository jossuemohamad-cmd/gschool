import { DocumentsExportService } from './documents-export.service';
import { renderCorporateFallbackPdf } from './pdf-fallback';

describe('DocumentsExportService — Geração PDF Nativa (Serverless)', () => {
  const service = new DocumentsExportService();

  it('deve gerar PDF 1.4 válido para recibos e tabelas em Português (PT-MZ)', () => {
    const html = service.wrapCorporateHtml(
      'Wamir International School',
      'Recibo Oficial N.º REC-WAM-00001',
      `
        <div class="box">
          <p><strong>Aluno:</strong> Ana Mucavel (WAM-0001) — Curso: Informática</p>
          <p><strong>Valor Total:</strong> 1.550,00 MT</p>
        </div>
        <table>
          <thead>
            <tr>
              <th>Descrição</th>
              <th class="right">Valor</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Propina 2026-12 — Inscrição e Mensalidade</td>
              <td class="right">1.550,00 MT</td>
            </tr>
          </tbody>
        </table>
      `,
    );

    const pdf = renderCorporateFallbackPdf(html);
    const asText = pdf.toString('latin1');

    expect(Buffer.isBuffer(pdf)).toBe(true);
    expect(pdf.length).toBeGreaterThan(500);
    expect(asText.startsWith('%PDF-1.4')).toBe(true);
    expect(asText).toContain('xref');
    expect(asText).toContain('%%EOF');
    expect(asText).toContain('Wamir International School');
    expect(asText).toContain('1.550,00 MT');
  });
});
