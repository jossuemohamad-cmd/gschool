import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  Prisma,
  WamirCashRegisterStatus,
  WamirTransactionCategory,
  WamirTransactionType,
} from '@prisma/client';
import { DocumentsExportService } from '../../../core/documents-export/documents-export.service';
import { buildDocumentFilename } from '../../../common/utils/filename.util';
import { PrismaService } from '../../../prisma/prisma.service';
import type { CreateWamirTransactionDto, OpenCashRegisterDto } from './treasury.dto';

export interface RecordTransactionInput {
  organizationId: string;
  studentId?: string | null;
  type: WamirTransactionType;
  category: WamirTransactionCategory;
  amount: Prisma.Decimal;
  paymentMethod: string;
  paymentReference?: string | null;
  proofUrl?: string | null;
  description: string;
}

@Injectable()
export class WamirTreasuryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exportService: DocumentsExportService,
  ) {}

  async getCurrentCashRegister(organizationId: string) {
    const openRegister = await this.prisma.wamirCashRegister.findFirst({
      where: { organizationId, status: WamirCashRegisterStatus.OPEN },
      include: {
        transactions: { orderBy: { createdAt: 'desc' } },
      },
    });

    const recentRegisters = await this.prisma.wamirCashRegister.findMany({
      where: { organizationId },
      orderBy: { openedAt: 'desc' },
      take: 10,
    });

    let currentWithBalance: (typeof openRegister & { currentBalance: string }) | null = null;
    if (openRegister) {
      let bal = new Prisma.Decimal(openRegister.openingBalance);
      for (const tx of openRegister.transactions) {
        if (tx.type === WamirTransactionType.INCOME) {
          bal = bal.add(tx.amount);
        } else {
          bal = bal.sub(tx.amount);
        }
      }
      currentWithBalance = {
        ...openRegister,
        currentBalance: bal.toFixed(2),
      };
    }

    return {
      current: currentWithBalance,
      history: recentRegisters,
    };
  }

  async requireOpenCashRegister(organizationId: string) {
    const openRegister = await this.prisma.wamirCashRegister.findFirst({
      where: { organizationId, status: WamirCashRegisterStatus.OPEN },
    });

    if (!openRegister) {
      throw new BadRequestException(
        'Não existe nenhum Caixa Diário aberto. Abra o caixa antes de registar movimentos financeiros.',
      );
    }

    return openRegister;
  }

  async openCashRegister(
    organizationId: string,
    userId: string,
    dto: OpenCashRegisterDto,
  ) {
    const existingOpen = await this.prisma.wamirCashRegister.findFirst({
      where: { organizationId, status: WamirCashRegisterStatus.OPEN },
    });

    if (existingOpen) {
      throw new BadRequestException(
        'Já existe um Caixa Diário aberto. Feche o caixa actual antes de abrir um novo.',
      );
    }

    return this.prisma.wamirCashRegister.create({
      data: {
        organizationId,
        openedBy: userId,
        openingBalance: new Prisma.Decimal(dto.openingBalance),
        status: WamirCashRegisterStatus.OPEN,
      },
    });
  }

  async closeCashRegister(organizationId: string, userId: string) {
    const openRegister = await this.requireOpenCashRegister(organizationId);
    const transactions = await this.prisma.wamirTransaction.findMany({
      where: { organizationId, cashRegisterId: openRegister.id },
    });

    let balance = new Prisma.Decimal(openRegister.openingBalance);
    for (const tx of transactions) {
      if (tx.type === WamirTransactionType.INCOME) {
        balance = balance.add(tx.amount);
      } else {
        balance = balance.sub(tx.amount);
      }
    }

    return this.prisma.wamirCashRegister.update({
      where: { id: openRegister.id },
      data: {
        closedBy: userId,
        closedAt: new Date(),
        closingBalance: balance,
        status: WamirCashRegisterStatus.CLOSED,
      },
    });
  }

  async recordTransaction(input: RecordTransactionInput) {
    const openRegister = await this.requireOpenCashRegister(input.organizationId);
    const count = await this.prisma.wamirTransaction.count({
      where: { organizationId: input.organizationId },
    });
    const receiptNumber = `REC-WAM-${String(count + 1).padStart(5, '0')}`;

    return this.prisma.wamirTransaction.create({
      data: {
        organizationId: input.organizationId,
        cashRegisterId: openRegister.id,
        studentId: input.studentId ?? undefined,
        type: input.type,
        category: input.category,
        amount: input.amount,
        paymentMethod: input.paymentMethod.trim(),
        paymentReference: input.paymentReference?.trim() || undefined,
        proofUrl: input.proofUrl?.trim() || undefined,
        description: input.description.trim(),
        receiptNumber,
      },
    });
  }

  async createManualTransaction(
    organizationId: string,
    dto: CreateWamirTransactionDto,
  ) {
    return this.recordTransaction({
      organizationId,
      studentId: dto.studentId ?? null,
      type: dto.type,
      category: dto.category,
      amount: new Prisma.Decimal(dto.amount),
      paymentMethod: dto.paymentMethod,
      description: dto.description,
    });
  }

  async listTransactions(
    organizationId: string,
    filters: {
      type?: WamirTransactionType;
      category?: WamirTransactionCategory;
      from?: string;
      to?: string;
    },
  ) {
    const where: Prisma.WamirTransactionWhereInput = { organizationId };
    if (filters.type) where.type = filters.type;
    if (filters.category) where.category = filters.category;
    if (filters.from || filters.to) {
      where.createdAt = {
        gte: filters.from ? new Date(filters.from) : undefined,
        lte: filters.to ? new Date(`${filters.to}T23:59:59.999Z`) : undefined,
      };
    }

    return this.prisma.wamirTransaction.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        student: { select: { id: true, studentCode: true, fullName: true } },
      },
    });
  }

  async generateReceiptPdf(
    organizationId: string,
    transactionId: string,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const tx = await this.prisma.wamirTransaction.findFirst({
      where: { id: transactionId, organizationId },
      include: {
        student: {
          include: { schoolClass: { include: { course: true } } },
        },
      },
    });

    if (!tx) {
      throw new NotFoundException('Movimento financeiro não encontrado.');
    }

    const html = this.exportService.wrapCorporateHtml(
      'Wamir International School — Vilankulo (Em frente ao campo polivalente)',
      `Recibo Oficial N.º ${tx.receiptNumber}`,
      `
        <div class="box">
          <p><strong>Recibo N.º:</strong> ${tx.receiptNumber}</p>
          <p><strong>Data:</strong> ${this.exportService.formatDateMZ(tx.createdAt)}</p>
          <p><strong>Tipo:</strong> ${tx.type === 'INCOME' ? 'Entrada (Receita)' : 'Saída (Despesa)'}</p>
          <p><strong>Categoria:</strong> ${tx.category}</p>
          ${tx.student ? `<p><strong>Aluno:</strong> ${tx.student.fullName} (${tx.student.studentCode}) — Curso: ${tx.student.schoolClass.course.name} | Turma: ${tx.student.schoolClass.name}</p>` : ''}
          ${tx.student?.guardianName ? `<p><strong>Encarregado de Educação:</strong> ${tx.student.guardianName}</p>` : ''}
          <p><strong>Descrição:</strong> ${tx.description}</p>
          <p><strong>Método de Pagamento:</strong> ${tx.paymentMethod}</p>
          <p style="font-size:15px; margin-top:12px;"><strong>Valor Total:</strong> ${this.exportService.formatCurrencyMT(tx.amount.toString())}</p>
        </div>
      `,
    );

    const buffer = await this.exportService.generatePdfFromHtml(html);
    const filename = buildDocumentFilename(
      [
        'Recibo',
        tx.receiptNumber,
        tx.student?.fullName ?? tx.category,
        tx.student?.studentCode ?? null,
      ],
      'pdf',
    );
    return { buffer, filename };
  }

  async exportReport(
    organizationId: string,
    reportType: 'daily' | 'monthly' | 'annual' | 'by-category' | 'by-class',
    format: 'pdf' | 'xlsx',
    params: { date?: string; month?: string; year?: string },
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    const allowedTypes = ['daily', 'monthly', 'annual', 'by-category', 'by-class'];
    if (!allowedTypes.includes(reportType)) {
      throw new BadRequestException('Tipo de relatório inválido.');
    }

    const now = new Date();
    let start: Date;
    let end: Date;
    let title = 'Relatório Financeiro — Wamir International School';
    const targetMonth = params.month ?? now.toISOString().slice(0, 7);
    const targetYear = Number.parseInt(params.year ?? String(now.getFullYear()), 10);

    if (reportType === 'daily') {
      const target = params.date ?? now.toISOString().slice(0, 10);
      start = new Date(`${target}T00:00:00.000Z`);
      end = new Date(`${target}T23:59:59.999Z`);
      title = `Relatório Diário de Caixa (${this.exportService.formatDateMZ(start)})`;
    } else if (reportType === 'monthly') {
      start = new Date(`${targetMonth}-01T00:00:00.000Z`);
      end = new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59, 999);
      title = `Relatório Mensal de Receitas, Despesas e Inadimplência (${targetMonth})`;
    } else if (reportType === 'annual') {
      start = new Date(targetYear, 0, 1, 0, 0, 0, 0);
      end = new Date(targetYear, 11, 31, 23, 59, 59, 999);
      title = `Relatório Anual Consolidado (${targetYear})`;
    } else if (reportType === 'by-category') {
      start = new Date(targetYear, 0, 1, 0, 0, 0, 0);
      end = new Date(targetYear, 11, 31, 23, 59, 59, 999);
      title = `Relatório por Categoria Financeira (${targetYear})`;
    } else {
      start = new Date(targetYear, 0, 1, 0, 0, 0, 0);
      end = new Date(targetYear, 11, 31, 23, 59, 59, 999);
      title = `Relatório Financeiro e de Propinas por Turma (${targetYear})`;
    }

    if (reportType === 'by-class') {
      const classes = await this.prisma.wamirClass.findMany({
        where: { organizationId },
        orderBy: [{ academicYear: 'desc' }, { course: { name: 'asc' } }, { name: 'asc' }],
        include: {
          course: true,
          students: {
            include: {
              tuitions: true,
              transactions: {
                where: {
                  type: WamirTransactionType.INCOME,
                  createdAt: { gte: start, lte: end },
                },
              },
            },
          },
        },
      });

      const classSummaries = classes.map((cls) => {
        let paidCount = 0;
        let overdueOrPendingCount = 0;
        let pendingAmount = new Prisma.Decimal(0);
        let collectedAmount = new Prisma.Decimal(0);

        for (const st of cls.students) {
          for (const t of st.tuitions) {
            if (t.status === 'PAID') {
              paidCount += 1;
            } else if (t.status === 'PENDING' || t.status === 'OVERDUE') {
              overdueOrPendingCount += 1;
              pendingAmount = pendingAmount.add(t.amount);
            }
          }
          for (const tx of st.transactions) {
            collectedAmount = collectedAmount.add(tx.amount);
          }
        }

        return {
          turma: `${cls.course.name} — ${cls.name}${cls.shift ? ` (${cls.shift})` : ''} (${cls.academicYear})`,
          alunos: cls.students.length,
          mensalidade: Number(cls.monthlyTuitionFee),
          mensalidadeFormatted: this.exportService.formatCurrencyMT(cls.monthlyTuitionFee.toString()),
          propinasPagas: paidCount,
          propinasEmAberto: overdueOrPendingCount,
          valorEmAberto: Number(pendingAmount),
          valorEmAbertoFormatted: this.exportService.formatCurrencyMT(pendingAmount.toString()),
          totalArrecadado: Number(collectedAmount),
          totalArrecadadoFormatted: this.exportService.formatCurrencyMT(collectedAmount.toString()),
        };
      });

      if (format === 'xlsx') {
        const buffer = await this.exportService.generateExcelBuffer(
          'Por_Turma_Wamir',
          [
            { header: 'Turma', key: 'turma', width: 32 },
            { header: 'Alunos', key: 'alunos', width: 10 },
            { header: 'Mensalidade (MT)', key: 'mensalidade', width: 18 },
            { header: 'Propinas Pagas', key: 'propinasPagas', width: 16 },
            { header: 'Propinas Pendentes/Atraso', key: 'propinasEmAberto', width: 24 },
            { header: 'Valor em Aberto (MT)', key: 'valorEmAberto', width: 20 },
            { header: 'Total Arrecadado (MT)', key: 'totalArrecadado', width: 22 },
          ],
          classSummaries.map((c) => ({
            turma: c.turma,
            alunos: c.alunos,
            mensalidade: c.mensalidade,
            propinasPagas: c.propinasPagas,
            propinasEmAberto: c.propinasEmAberto,
            valorEmAberto: c.valorEmAberto,
            totalArrecadado: c.totalArrecadado,
          })),
        );
        return {
          buffer,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          filename: `wamir-by-class-${targetYear}.xlsx`,
        };
      }

      const rowsHtml = classSummaries
        .map(
          (c) => `
        <tr>
          <td>${c.turma}</td>
          <td class="right">${c.alunos}</td>
          <td class="right">${c.mensalidadeFormatted}</td>
          <td class="right">${c.propinasPagas}</td>
          <td class="right">${c.propinasEmAberto}</td>
          <td class="right">${c.valorEmAbertoFormatted}</td>
          <td class="right">${c.totalArrecadadoFormatted}</td>
        </tr>`,
        )
        .join('');

      const pdf = await this.exportService.generatePdfFromHtml(
        this.exportService.wrapCorporateHtml(
          'Wamir International School',
          title,
          `<table>
            <thead>
              <tr>
                <th>Turma</th>
                <th class="right">Alunos</th>
                <th class="right">Mensalidade</th>
                <th class="right">Pagas</th>
                <th class="right">Em Aberto</th>
                <th class="right">Valor em Aberto</th>
                <th class="right">Arrecadado</th>
              </tr>
            </thead>
            <tbody>${rowsHtml || '<tr><td colspan="7">Sem turmas registadas.</td></tr>'}</tbody>
          </table>`,
        ),
      );

      return {
        buffer: pdf,
        mimeType: 'application/pdf',
        filename: `wamir-by-class-${targetYear}.pdf`,
      };
    }

    const transactions = await this.prisma.wamirTransaction.findMany({
      where: {
        organizationId,
        createdAt: { gte: start, lte: end },
      },
      orderBy: { createdAt: 'asc' },
      include: {
        student: { select: { fullName: true, studentCode: true } },
      },
    });

    if (reportType === 'by-category') {
      const grouped = new Map<
        string,
        { category: string; type: WamirTransactionType; count: number; total: Prisma.Decimal }
      >();

      for (const tx of transactions) {
        const key = `${tx.category}:${tx.type}`;
        const existing = grouped.get(key) ?? {
          category: tx.category,
          type: tx.type,
          count: 0,
          total: new Prisma.Decimal(0),
        };
        existing.count += 1;
        existing.total = existing.total.add(tx.amount);
        grouped.set(key, existing);
      }

      const categoryRows = Array.from(grouped.values()).sort((a, b) =>
        a.category.localeCompare(b.category),
      );

      if (format === 'xlsx') {
        const buffer = await this.exportService.generateExcelBuffer(
          'Por_Categoria_Wamir',
          [
            { header: 'Categoria', key: 'categoria', width: 20 },
            { header: 'Tipo', key: 'tipo', width: 14 },
            { header: 'Qtd. Movimentos', key: 'quantidade', width: 18 },
            { header: 'Total (MT)', key: 'total', width: 18 },
          ],
          categoryRows.map((r) => ({
            categoria: r.category,
            tipo: r.type === WamirTransactionType.INCOME ? 'Entrada' : 'Saída',
            quantidade: r.count,
            total: Number(r.total),
          })),
        );
        return {
          buffer,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          filename: `wamir-by-category-${targetYear}.xlsx`,
        };
      }

      const catHtml = categoryRows
        .map(
          (r) => `
        <tr>
          <td>${r.category}</td>
          <td>${r.type === WamirTransactionType.INCOME ? 'Entrada' : 'Saída'}</td>
          <td class="right">${r.count}</td>
          <td class="right">${this.exportService.formatCurrencyMT(r.total.toString())}</td>
        </tr>`,
        )
        .join('');

      const pdf = await this.exportService.generatePdfFromHtml(
        this.exportService.wrapCorporateHtml(
          'Wamir International School',
          title,
          `<table>
            <thead>
              <tr>
                <th>Categoria</th>
                <th>Tipo</th>
                <th class="right">Movimentos</th>
                <th class="right">Total</th>
              </tr>
            </thead>
            <tbody>${catHtml || '<tr><td colspan="4">Sem movimentos no período.</td></tr>'}</tbody>
          </table>`,
        ),
      );
      return {
        buffer: pdf,
        mimeType: 'application/pdf',
        filename: `wamir-by-category-${targetYear}.pdf`,
      };
    }

    const delinquencyTuitions =
      reportType === 'monthly'
        ? await this.prisma.wamirTuition.findMany({
            where: {
              organizationId,
              referenceMonth: targetMonth,
              status: { in: ['PENDING', 'OVERDUE'] },
            },
            orderBy: { dueDate: 'asc' },
            include: {
              student: { include: { schoolClass: true } },
            },
          })
        : [];

    if (format === 'xlsx') {
      const rows = transactions.map((tx) => ({
        recibo: tx.receiptNumber,
        data: this.exportService.formatDateMZ(tx.createdAt),
        tipo: tx.type === 'INCOME' ? 'Entrada' : 'Saída',
        categoria: tx.category,
        aluno: tx.student ? `${tx.student.studentCode} - ${tx.student.fullName}` : '—',
        descricao: tx.description,
        metodo: tx.paymentMethod,
        valor: Number(tx.amount),
      }));

      for (const dt of delinquencyTuitions) {
        rows.push({
          recibo: dt.invoiceId ?? 'PENDENTE',
          data: this.exportService.formatDateMZ(dt.dueDate),
          tipo: 'Inadimplência',
          categoria: 'PROPINA',
          aluno: `${dt.student.studentCode} - ${dt.student.fullName} (${dt.student.schoolClass.name})`,
          descricao: `Propina ${dt.referenceMonth} — ${dt.status === 'OVERDUE' ? 'Em Atraso' : 'Pendente'}`,
          metodo: '—',
          valor: Number(dt.amount),
        });
      }

      const buffer = await this.exportService.generateExcelBuffer(
        'Relatorio_Wamir',
        [
          { header: 'Recibo / Ref.', key: 'recibo', width: 18 },
          { header: 'Data', key: 'data', width: 14 },
          { header: 'Tipo', key: 'tipo', width: 14 },
          { header: 'Categoria', key: 'categoria', width: 16 },
          { header: 'Aluno', key: 'aluno', width: 28 },
          { header: 'Descrição', key: 'descricao', width: 32 },
          { header: 'Método', key: 'metodo', width: 16 },
          { header: 'Valor (MT)', key: 'valor', width: 16 },
        ],
        rows,
      );

      return {
        buffer,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `wamir-${reportType}.xlsx`,
      };
    }

    let totalIncome = new Prisma.Decimal(0);
    let totalExpense = new Prisma.Decimal(0);
    for (const tx of transactions) {
      if (tx.type === WamirTransactionType.INCOME) {
        totalIncome = totalIncome.add(tx.amount);
      } else {
        totalExpense = totalExpense.add(tx.amount);
      }
    }

    let totalDelinquency = new Prisma.Decimal(0);
    for (const dt of delinquencyTuitions) {
      totalDelinquency = totalDelinquency.add(dt.amount);
    }

    const rowsHtml = transactions
      .map(
        (tx) => `
      <tr>
        <td>${tx.receiptNumber}</td>
        <td>${this.exportService.formatDateMZ(tx.createdAt)}</td>
        <td>${tx.type === 'INCOME' ? 'Entrada' : 'Saída'}</td>
        <td>${tx.category}</td>
        <td>${tx.description}</td>
        <td class="right">${this.exportService.formatCurrencyMT(tx.amount.toString())}</td>
      </tr>`,
      )
      .join('');

    const delinquencySection =
      reportType === 'monthly'
        ? `
      <div class="title" style="margin-top:20px;">Inadimplência (${targetMonth}) — Total em Aberto: ${this.exportService.formatCurrencyMT(totalDelinquency.toString())}</div>
      <table>
        <thead>
          <tr>
            <th>Aluno</th>
            <th>Turma</th>
            <th>Vencimento</th>
            <th>Estado</th>
            <th class="right">Valor</th>
          </tr>
        </thead>
        <tbody>${
          delinquencyTuitions
            .map(
              (dt) => `
          <tr>
            <td>${dt.student.studentCode} — ${dt.student.fullName}</td>
            <td>${dt.student.schoolClass.name}</td>
            <td>${this.exportService.formatDateMZ(dt.dueDate)}</td>
            <td>${dt.status === 'OVERDUE' ? 'Em Atraso' : 'Pendente'}</td>
            <td class="right">${this.exportService.formatCurrencyMT(dt.amount.toString())}</td>
          </tr>`,
            )
            .join('') || '<tr><td colspan="5">Sem propinas em aberto neste mês.</td></tr>'
        }</tbody>
      </table>`
        : '';

    const bodyHtml = `
      <div class="box">
        <strong>Total Entradas:</strong> ${this.exportService.formatCurrencyMT(totalIncome.toString())} &nbsp;|&nbsp;
        <strong>Total Saídas:</strong> ${this.exportService.formatCurrencyMT(totalExpense.toString())} &nbsp;|&nbsp;
        <strong>Saldo Líquido:</strong> ${this.exportService.formatCurrencyMT(totalIncome.sub(totalExpense).toString())}
        ${reportType === 'monthly' ? ` &nbsp;|&nbsp; <strong>Inadimplência:</strong> ${this.exportService.formatCurrencyMT(totalDelinquency.toString())}` : ''}
      </div>
      <table>
        <thead>
          <tr>
            <th>Recibo</th>
            <th>Data</th>
            <th>Tipo</th>
            <th>Categoria</th>
            <th>Descrição</th>
            <th class="right">Valor</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || '<tr><td colspan="6">Sem movimentos no período.</td></tr>'}</tbody>
      </table>
      ${delinquencySection}
    `;

    const pdf = await this.exportService.generatePdfFromHtml(
      this.exportService.wrapCorporateHtml('Wamir International School', title, bodyHtml),
    );

    const reportSlugMap: Record<'daily' | 'monthly' | 'annual', string[]> = {
      daily: ['Fecho-de-Caixa-Diario', params.date ?? now.toISOString().slice(0, 10)],
      monthly: ['Relatorio-Tesouraria-Mensal', targetMonth],
      annual: ['Relatorio-Tesouraria-Anual', String(targetYear)],
    };

    return {
      buffer: pdf,
      mimeType: 'application/pdf',
      filename: buildDocumentFilename(reportSlugMap[reportType], 'pdf'),
    };
  }
}
