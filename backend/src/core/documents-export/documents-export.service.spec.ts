import { DocumentsExportService } from './documents-export.service';
import { renderCorporateFallbackPdf } from './pdf-fallback';

describe('DocumentsExportService — Geração PDF Nativa (Serverless)', () => {
  const service = new DocumentsExportService();

  it('deve gerar PDF 1.4 A4 com logo embutido e tabela para Wamir International School', () => {
    const html = service.wrapCorporateHtml(
      'Wamir International School — Vilankulo (Em frente ao campo polivalente)',
      'Recibo Oficial N.º REC-WAM-00038',
      `
        <div class="box">
          <p><strong>Recibo N.º:</strong> REC-WAM-00038</p>
          <p><strong>Aluno:</strong> Lurdes Manhiça (WAM-0012) — Curso: Refrigeração e Climatização | Turma: Turma A</p>
          <p><strong>Valor Total:</strong> 2.500,00 MT</p>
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
              <td>Propina 2026-10 — Mensalidade</td>
              <td class="right">2.500,00 MT</td>
            </tr>
          </tbody>
        </table>
      `,
    );

    const pdf = renderCorporateFallbackPdf(html);
    const asText = pdf.toString('latin1');

    expect(Buffer.isBuffer(pdf)).toBe(true);
    expect(pdf.length).toBeGreaterThan(20_000);
    expect(asText.startsWith('%PDF-1.4')).toBe(true);
    expect(asText).toContain('/Subtype /Image');
    expect(asText).toContain('/Filter /DCTDecode');
    expect(asText).toContain('xref');
    expect(asText).toContain('%%EOF');
    expect(asText).toContain('Wamir International School');
    expect(asText).toContain('2.500,00 MT');
  });

  it('deve gerar PDF 1.4 A4 com logo embutido, cards KPI e tabela para Rei Segurança', () => {
    const html = service.wrapCorporateHtml(
      'Rei Segurança Privada, Lda — Maputo',
      'Relatório de Rentabilidade por Contrato',
      `
        <div class="box">
          <strong>Receita Total:</strong> 450.000,00 MT |
          <strong>Custo Pessoal:</strong> 210.000,00 MT |
          <strong>Margem Bruta:</strong> 240.000,00 MT
        </div>
        <table>
          <thead>
            <tr>
              <th>Contrato</th>
              <th>Cliente</th>
              <th class="right">Receita</th>
              <th class="right">Margem</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>CT-2026-001</td>
              <td>Banco Comercial de Moçambique</td>
              <td class="right">450.000,00 MT</td>
              <td class="right">240.000,00 MT</td>
            </tr>
          </tbody>
        </table>
      `,
    );

    const pdf = renderCorporateFallbackPdf(html);
    const asText = pdf.toString('latin1');

    expect(Buffer.isBuffer(pdf)).toBe(true);
    expect(pdf.length).toBeGreaterThan(30_000);
    expect(asText.startsWith('%PDF-1.4')).toBe(true);
    expect(asText).toContain('/Subtype /Image');
    expect(asText).toContain('/Filter /DCTDecode');
    expect(asText).toContain('Rei Seguran');
    expect(asText).toContain('450.000,00 MT');
  });
});
