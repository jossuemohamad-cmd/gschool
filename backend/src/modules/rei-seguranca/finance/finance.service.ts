import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ReiFinanceStatus, ReiFinanceType } from '@prisma/client';
import { DocumentsExportService } from '../../../core/documents-export/documents-export.service';
import { PrismaService } from '../../../prisma/prisma.service';
import type { CreateReiInvoiceDto } from './finance.dto';

@Injectable()
export class ReiFinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exportService: DocumentsExportService,
  ) {}

  async findAllInvoices(
    organizationId: string,
    filters: {
      type?: ReiFinanceType;
      status?: ReiFinanceStatus;
      branchId?: string;
      contractId?: string;
    },
  ) {
    const where: Prisma.ReiInvoiceFinanceWhereInput = { organizationId };
    if (filters.type) where.type = filters.type;
    if (filters.status) where.status = filters.status;
    if (filters.branchId) where.branchId = filters.branchId;
    if (filters.contractId) where.contractId = filters.contractId;

    return this.prisma.reiInvoiceFinance.findMany({
      where,
      orderBy: { dueDate: 'desc' },
      include: {
        contract: { include: { client: true } },
        branch: true,
      },
    });
  }

  async createInvoice(organizationId: string, dto: CreateReiInvoiceDto) {
    if (dto.contractId) {
      const contract = await this.prisma.reiContract.findFirst({
        where: { id: dto.contractId, organizationId },
      });
      if (!contract) throw new NotFoundException('Contrato não encontrado nesta instituição.');
    }
    if (dto.branchId) {
      const branch = await this.prisma.reiBranch.findFirst({
        where: { id: dto.branchId, organizationId },
      });
      if (!branch) throw new NotFoundException('Delegação não encontrada nesta instituição.');
    }

    const amount = new Prisma.Decimal(dto.amount);
    const vatRate = new Prisma.Decimal(dto.vatRatePercent ?? '16');
    const vatAmount =
      dto.type === ReiFinanceType.REVENUE
        ? amount.mul(vatRate).div(100)
        : new Prisma.Decimal(0);

    const count = await this.prisma.reiInvoiceFinance.count({
      where: { organizationId },
    });
    const prefix = dto.type === ReiFinanceType.REVENUE ? 'FAC-RS' : 'DES-RS';
    const invoiceNumber = `${prefix}-${String(count + 1).padStart(5, '0')}`;

    return this.prisma.reiInvoiceFinance.create({
      data: {
        organizationId,
        contractId: dto.contractId || null,
        branchId: dto.branchId || null,
        type: dto.type,
        category: dto.category.trim(),
        description: dto.description?.trim() || null,
        amount,
        vatAmount,
        dueDate: new Date(dto.dueDate),
        status: dto.status ?? ReiFinanceStatus.PENDING,
        paidDate: dto.status === ReiFinanceStatus.PAID ? new Date() : null,
        invoiceNumber,
      },
      include: {
        contract: { include: { client: true } },
        branch: true,
      },
    });
  }

  async markAsPaid(organizationId: string, id: string) {
    const invoice = await this.prisma.reiInvoiceFinance.findFirst({
      where: { id, organizationId },
    });
    if (!invoice) throw new NotFoundException('Lançamento financeiro não encontrado.');
    if (invoice.status === ReiFinanceStatus.PAID) {
      throw new BadRequestException('Este lançamento já está liquidado.');
    }

    return this.prisma.reiInvoiceFinance.update({
      where: { id: invoice.id },
      data: {
        status: ReiFinanceStatus.PAID,
        paidDate: new Date(),
      },
    });
  }

  async getContractProfitability(organizationId: string, contractId: string) {
    const contract = await this.prisma.reiContract.findFirst({
      where: { id: contractId, organizationId },
      include: {
        client: true,
        securityPosts: true,
      },
    });
    if (!contract) throw new NotFoundException('Contrato não encontrado.');

    const billedInvoices = await this.prisma.reiInvoiceFinance.findMany({
      where: {
        organizationId,
        contractId: contract.id,
        type: ReiFinanceType.REVENUE,
      },
    });

    const postIds = contract.securityPosts.map((p) => p.id);
    const attendances = await this.prisma.reiScheduleAttendance.findMany({
      where: { organizationId, postId: { in: postIds } },
      distinct: ['employeeId'],
      include: { employee: true },
    });

    let totalBilled = new Prisma.Decimal(0);
    for (const inv of billedInvoices) {
      totalBilled = totalBilled.add(inv.amount);
    }

    let directPayrollCost = new Prisma.Decimal(0);
    for (const att of attendances) {
      directPayrollCost = directPayrollCost.add(att.employee.baseSalary);
    }

    const profit = totalBilled.sub(directPayrollCost);

    return {
      contractId: contract.id,
      referenceCode: contract.referenceCode,
      clientName: contract.client.name,
      totalBilled: totalBilled.toFixed(2),
      directPayrollCost: directPayrollCost.toFixed(2),
      allocatedEmployeesCount: attendances.length,
      netProfit: profit.toFixed(2),
    };
  }

  async exportReport(
    organizationId: string,
    reportType:
      | 'cashflow'
      | 'debts'
      | 'payroll'
      | 'profitability'
      | 'employees'
      | 'incidents',
    format: 'pdf' | 'xlsx',
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    if (reportType === 'employees') {
      const employees = await this.prisma.reiEmployee.findMany({
        where: { organizationId },
        orderBy: [{ branch: { province: 'asc' } }, { employeeCode: 'asc' }],
        include: { branch: true },
      });

      if (format === 'xlsx') {
        const buffer = await this.exportService.generateExcelBuffer(
          'Efectivos_Provincia',
          [
            { header: 'Código', key: 'codigo', width: 14 },
            { header: 'Nome', key: 'nome', width: 28 },
            { header: 'Função', key: 'funcao', width: 16 },
            { header: 'Província', key: 'provincia', width: 18 },
            { header: 'Delegação', key: 'delegacao', width: 22 },
            { header: 'BI', key: 'bi', width: 16 },
            { header: 'Salário Base (MT)', key: 'salario', width: 16 },
            { header: 'Estado', key: 'estado', width: 12 },
          ],
          employees.map((e) => ({
            codigo: e.employeeCode,
            nome: e.fullName,
            funcao: e.roleHierarchy,
            provincia: e.branch.province,
            delegacao: e.branch.name,
            bi: e.biNumber,
            salario: Number(e.baseSalary),
            estado: e.status,
          })),
        );
        return {
          buffer,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          filename: 'rei-efectivos-provincia.xlsx',
        };
      }

      const rowsHtml = employees
        .map(
          (e) => `
          <tr>
            <td>${e.employeeCode}</td>
            <td>${e.fullName}</td>
            <td>${e.roleHierarchy}</td>
            <td>${e.branch.province} (${e.branch.name})</td>
            <td class="right">${this.exportService.formatCurrencyMT(e.baseSalary.toString())}</td>
            <td>${e.status}</td>
          </tr>`,
        )
        .join('');

      const pdf = await this.exportService.generatePdfFromHtml(
        this.exportService.wrapCorporateHtml(
          'Rei Segurança',
          'Relatório de Efectivos por Província',
          `<table><thead><tr><th>Código</th><th>Nome</th><th>Função</th><th>Província / Delegação</th><th class="right">Salário Base</th><th>Estado</th></tr></thead><tbody>${rowsHtml}</tbody></table>`,
        ),
      );
      return { buffer: pdf, mimeType: 'application/pdf', filename: 'rei-efectivos-provincia.pdf' };
    }

    if (reportType === 'incidents') {
      const incidents = await this.prisma.reiIncident.findMany({
        where: { organizationId },
        orderBy: { occurredAt: 'desc' },
        include: { post: { include: { contract: { include: { client: true } } } } },
      });

      if (format === 'xlsx') {
        const buffer = await this.exportService.generateExcelBuffer(
          'Ocorrencias',
          [
            { header: 'Data', key: 'data', width: 14 },
            { header: 'Posto', key: 'posto', width: 24 },
            { header: 'Cliente', key: 'cliente', width: 24 },
            { header: 'Gravidade', key: 'gravidade', width: 12 },
            { header: 'Descrição', key: 'descricao', width: 36 },
            { header: 'Medidas Correctivas', key: 'medidas', width: 32 },
          ],
          incidents.map((i) => ({
            data: this.exportService.formatDateMZ(i.occurredAt),
            posto: i.post.name,
            cliente: i.post.contract.client.name,
            gravidade: i.severity,
            descricao: i.description,
            medidas: i.correctiveActions,
          })),
        );
        return {
          buffer,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          filename: 'rei-ocorrencias.xlsx',
        };
      }

      const rowsHtml = incidents
        .map(
          (i) => `
          <tr>
            <td>${this.exportService.formatDateMZ(i.occurredAt)}</td>
            <td>${i.post.name}</td>
            <td>${i.severity}</td>
            <td>${i.description}</td>
            <td>${i.correctiveActions}</td>
          </tr>`,
        )
        .join('');

      const pdf = await this.exportService.generatePdfFromHtml(
        this.exportService.wrapCorporateHtml(
          'Rei Segurança',
          'Relatório de Ocorrências',
          `<table><thead><tr><th>Data</th><th>Posto</th><th>Gravidade</th><th>Descrição</th><th>Medidas Correctivas</th></tr></thead><tbody>${rowsHtml}</tbody></table>`,
        ),
      );
      return { buffer: pdf, mimeType: 'application/pdf', filename: 'rei-ocorrencias.pdf' };
    }

    if (reportType === 'profitability') {
      const contracts = await this.prisma.reiContract.findMany({
        where: { organizationId },
        orderBy: { referenceCode: 'asc' },
        select: { id: true },
      });
      const summaries = await Promise.all(
        contracts.map((c) => this.getContractProfitability(organizationId, c.id)),
      );

      if (format === 'xlsx') {
        const buffer = await this.exportService.generateExcelBuffer(
          'Rentabilidade_Contratos',
          [
            { header: 'Contrato', key: 'contrato', width: 18 },
            { header: 'Cliente', key: 'cliente', width: 28 },
            { header: 'Total Facturado (MT)', key: 'facturado', width: 20 },
            { header: 'Custo Directo Salários (MT)', key: 'custo', width: 22 },
            { header: 'Efectivos', key: 'efectivos', width: 12 },
            { header: 'Lucro Líquido (MT)', key: 'lucro', width: 18 },
          ],
          summaries.map((s) => ({
            contrato: s.referenceCode,
            cliente: s.clientName,
            facturado: Number(s.totalBilled),
            custo: Number(s.directPayrollCost),
            efectivos: s.allocatedEmployeesCount,
            lucro: Number(s.netProfit),
          })),
        );
        return {
          buffer,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          filename: 'rei-rentabilidade-contratos.xlsx',
        };
      }

      const rowsHtml = summaries
        .map(
          (s) => `
          <tr>
            <td>${s.referenceCode}</td>
            <td>${s.clientName}</td>
            <td class="right">${this.exportService.formatCurrencyMT(s.totalBilled)}</td>
            <td class="right">${this.exportService.formatCurrencyMT(s.directPayrollCost)}</td>
            <td class="right">${s.allocatedEmployeesCount}</td>
            <td class="right"><strong>${this.exportService.formatCurrencyMT(s.netProfit)}</strong></td>
          </tr>`,
        )
        .join('');

      const pdf = await this.exportService.generatePdfFromHtml(
        this.exportService.wrapCorporateHtml(
          'Rei Segurança',
          'Rentabilidade por Contrato',
          `<table><thead><tr><th>Contrato</th><th>Cliente</th><th class="right">Facturado</th><th class="right">Custo Salários</th><th class="right">Efectivos</th><th class="right">Lucro Líquido</th></tr></thead><tbody>${rowsHtml}</tbody></table>`,
        ),
      );
      return { buffer: pdf, mimeType: 'application/pdf', filename: 'rei-rentabilidade-contratos.pdf' };
    }

    if (reportType === 'payroll') {
      const payrolls = await this.prisma.reiPayroll.findMany({
        where: { organizationId },
        orderBy: { referenceMonth: 'desc' },
        include: { employee: { include: { branch: true } } },
      });

      if (format === 'xlsx') {
        const buffer = await this.exportService.generateExcelBuffer(
          'Mapa_Salarial',
          [
            { header: 'Mês', key: 'mes', width: 12 },
            { header: 'Código', key: 'codigo', width: 14 },
            { header: 'Funcionário', key: 'nome', width: 28 },
            { header: 'Delegação', key: 'delegacao', width: 18 },
            { header: 'Salário Base', key: 'base', width: 16 },
            { header: 'Descontos', key: 'descontos', width: 14 },
            { header: 'Líquido (MT)', key: 'liquido', width: 16 },
            { header: 'Estado', key: 'estado', width: 12 },
          ],
          payrolls.map((p) => ({
            mes: p.referenceMonth,
            codigo: p.employee.employeeCode,
            nome: p.employee.fullName,
            delegacao: p.employee.branch.province,
            base: Number(p.baseSalary),
            descontos: Number(p.deductions),
            liquido: Number(p.netSalary),
            estado: p.status,
          })),
        );
        return {
          buffer,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          filename: 'rei-mapa-salarial.xlsx',
        };
      }

      const rowsHtml = payrolls
        .map(
          (p) => `
          <tr>
            <td>${p.referenceMonth}</td>
            <td>${p.employee.employeeCode} — ${p.employee.fullName}</td>
            <td class="right">${this.exportService.formatCurrencyMT(p.baseSalary.toString())}</td>
            <td class="right">${this.exportService.formatCurrencyMT(p.deductions.toString())}</td>
            <td class="right">${this.exportService.formatCurrencyMT(p.netSalary.toString())}</td>
            <td>${p.status}</td>
          </tr>`,
        )
        .join('');

      const pdf = await this.exportService.generatePdfFromHtml(
        this.exportService.wrapCorporateHtml(
          'Rei Segurança',
          'Mapa Salarial Mensal',
          `<table><thead><tr><th>Mês</th><th>Funcionário</th><th class="right">Base</th><th class="right">Descontos</th><th class="right">Líquido</th><th>Estado</th></tr></thead><tbody>${rowsHtml}</tbody></table>`,
        ),
      );
      return { buffer: pdf, mimeType: 'application/pdf', filename: 'rei-mapa-salarial.pdf' };
    }

    const invoices = await this.prisma.reiInvoiceFinance.findMany({
      where: {
        organizationId,
        type: reportType === 'debts' ? ReiFinanceType.REVENUE : undefined,
        status: reportType === 'debts' ? { not: ReiFinanceStatus.PAID } : undefined,
      },
      orderBy: { dueDate: 'desc' },
      include: { contract: { include: { client: true } }, branch: true },
    });

    const title =
      reportType === 'debts'
        ? 'Relatório de Dívidas de Clientes'
        : 'Relatório de Fluxo de Caixa — Rei Segurança';

    if (format === 'xlsx') {
      const buffer = await this.exportService.generateExcelBuffer(
        'Financeiro_Rei',
        [
          { header: 'Documento', key: 'doc', width: 16 },
          { header: 'Tipo', key: 'tipo', width: 12 },
          { header: 'Categoria', key: 'cat', width: 22 },
          { header: 'Vencimento', key: 'venc', width: 14 },
          { header: 'Valor (MT)', key: 'valor', width: 16 },
          { header: 'IVA (MT)', key: 'iva', width: 14 },
          { header: 'Estado', key: 'estado', width: 12 },
        ],
        invoices.map((i) => ({
          doc: i.invoiceNumber,
          tipo: i.type === 'REVENUE' ? 'Receita' : 'Despesa',
          cat: i.category,
          venc: this.exportService.formatDateMZ(i.dueDate),
          valor: Number(i.amount),
          iva: Number(i.vatAmount),
          estado: i.status,
        })),
      );
      return {
        buffer,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `rei-${reportType}.xlsx`,
      };
    }

    const rowsHtml = invoices
      .map(
        (i) => `
      <tr>
        <td>${i.invoiceNumber}</td>
        <td>${i.type === 'REVENUE' ? 'Receita' : 'Despesa'}</td>
        <td>${i.category}</td>
        <td>${this.exportService.formatDateMZ(i.dueDate)}</td>
        <td class="right">${this.exportService.formatCurrencyMT(i.amount.toString())}</td>
        <td class="right">${this.exportService.formatCurrencyMT(i.vatAmount.toString())}</td>
        <td>${i.status}</td>
      </tr>`,
      )
      .join('');

    const pdf = await this.exportService.generatePdfFromHtml(
      this.exportService.wrapCorporateHtml(
        'Rei Segurança',
        title,
        `<table><thead><tr><th>Documento</th><th>Tipo</th><th>Categoria</th><th>Vencimento</th><th class="right">Valor</th><th class="right">IVA</th><th>Estado</th></tr></thead><tbody>${rowsHtml}</tbody></table>`,
      ),
    );
    return {
      buffer: pdf,
      mimeType: 'application/pdf',
      filename: `rei-${reportType}.pdf`,
    };
  }
}
