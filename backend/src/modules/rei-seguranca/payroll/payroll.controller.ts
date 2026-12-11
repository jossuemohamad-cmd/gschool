import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  NotFoundException,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  Prisma,
  ReiAttendanceStatus,
  ReiEmployeeStatus,
  ReiPayrollStatus,
} from '@prisma/client';
import { IsOptional, IsString, Matches } from 'class-validator';
import type { Response } from 'express';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { DocumentsExportService } from '../../../core/documents-export/documents-export.service';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import { PrismaService } from '../../../prisma/prisma.service';

export class ProcessPayrollDto {
  @IsString({ message: 'O mês de referência é obrigatório.' })
  @Matches(/^\d{4}-\d{2}$/, { message: 'Formato inválido (utilize AAAA-MM).' })
  referenceMonth!: string;

  @IsOptional()
  @IsString({ message: 'ID de delegação inválido.' })
  branchId?: string;
}

@Injectable()
export class ReiPayrollService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exportService: DocumentsExportService,
  ) {}

  async findAll(organizationId: string, referenceMonth?: string) {
    return this.prisma.reiPayroll.findMany({
      where: { organizationId, referenceMonth: referenceMonth ?? undefined },
      orderBy: [{ referenceMonth: 'desc' }, { createdAt: 'desc' }],
      include: {
        employee: { include: { branch: true } },
      },
    });
  }

  async processMonthly(organizationId: string, dto: ProcessPayrollDto) {
    const start = new Date(`${dto.referenceMonth}-01T00:00:00.000Z`);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59, 999);

    const employees = await this.prisma.reiEmployee.findMany({
      where: {
        organizationId,
        status: ReiEmployeeStatus.ACTIVO,
        branchId: dto.branchId ?? undefined,
      },
    });

    let processedCount = 0;

    for (const emp of employees) {
      const existing = await this.prisma.reiPayroll.findUnique({
        where: {
          organizationId_employeeId_referenceMonth: {
            organizationId,
            employeeId: emp.id,
            referenceMonth: dto.referenceMonth,
          },
        },
      });
      if (existing) continue;

      const absentCount = await this.prisma.reiScheduleAttendance.count({
        where: {
          organizationId,
          employeeId: emp.id,
          status: ReiAttendanceStatus.ABSENT,
          date: { gte: start, lte: end },
        },
      });

      const base = new Prisma.Decimal(emp.baseSalary);
      const deductions = base.div(30).mul(absentCount).toDecimalPlaces(2);
      const bonuses = new Prisma.Decimal(0);
      const netSalary = base.sub(deductions).add(bonuses);

      await this.prisma.reiPayroll.create({
        data: {
          organizationId,
          employeeId: emp.id,
          referenceMonth: dto.referenceMonth,
          baseSalary: base,
          deductions,
          bonuses,
          netSalary,
          status: ReiPayrollStatus.PENDING,
        },
      });
      processedCount += 1;
    }

    return { processedCount };
  }

  async markPaid(organizationId: string, id: string) {
    const payroll = await this.prisma.reiPayroll.findFirst({
      where: { id, organizationId },
    });
    if (!payroll) throw new NotFoundException('Folha salarial não encontrada.');
    if (payroll.status === ReiPayrollStatus.PAID) {
      throw new BadRequestException('Este vencimento já foi pago.');
    }

    return this.prisma.reiPayroll.update({
      where: { id: payroll.id },
      data: {
        status: ReiPayrollStatus.PAID,
        paidAt: new Date(),
      },
    });
  }

  async generatePayslipPdf(organizationId: string, id: string): Promise<Buffer> {
    const payroll = await this.prisma.reiPayroll.findFirst({
      where: { id, organizationId },
      include: { employee: { include: { branch: true } } },
    });
    if (!payroll) throw new NotFoundException('Folha salarial não encontrada.');

    const html = this.exportService.wrapCorporateHtml(
      'Rei Segurança',
      `Recibo de Vencimento — ${payroll.referenceMonth}`,
      `
        <div class="box">
          <p><strong>Código:</strong> ${payroll.employee.employeeCode}</p>
          <p><strong>Funcionário:</strong> ${payroll.employee.fullName}</p>
          <p><strong>Função:</strong> ${payroll.employee.roleHierarchy}</p>
          <p><strong>Delegação:</strong> ${payroll.employee.branch.name} (${payroll.employee.branch.province})</p>
        </div>
        <table>
          <thead>
            <tr><th>Descrição</th><th class="right">Valor</th></tr>
          </thead>
          <tbody>
            <tr><td>Salário Base</td><td class="right">${this.exportService.formatCurrencyMT(payroll.baseSalary.toString())}</td></tr>
            <tr><td>Descontos (Faltas)</td><td class="right">- ${this.exportService.formatCurrencyMT(payroll.deductions.toString())}</td></tr>
            <tr><td>Bónus / Horas Extras</td><td class="right">+ ${this.exportService.formatCurrencyMT(payroll.bonuses.toString())}</td></tr>
            <tr><td><strong>Vencimento Líquido</strong></td><td class="right"><strong>${this.exportService.formatCurrencyMT(payroll.netSalary.toString())}</strong></td></tr>
          </tbody>
        </table>
      `,
    );

    return this.exportService.generatePdfFromHtml(html);
  }
}

@Controller('rei/payroll')
export class ReiPayrollController {
  constructor(private readonly payrollService: ReiPayrollService) {}

  @Get()
  findAll(
    @CurrentOrg() organizationId: string,
    @Query('referenceMonth') referenceMonth?: string,
  ) {
    return this.payrollService.findAll(organizationId, referenceMonth);
  }

  @Post('process')
  @Roles('DIR_FINANCEIRA', 'DIR_ADMINISTRATIVA')
  @Auditable('ReiPayroll')
  process(
    @CurrentOrg() organizationId: string,
    @Body() dto: ProcessPayrollDto,
  ) {
    return this.payrollService.processMonthly(organizationId, dto);
  }

  @Post(':id/pay')
  @Roles('DIR_FINANCEIRA')
  @Auditable('ReiPayroll')
  markPaid(@CurrentOrg() organizationId: string, @Param('id') id: string) {
    return this.payrollService.markPaid(organizationId, id);
  }

  @Get(':id/payslip')
  async downloadPayslip(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    const pdf = await this.payrollService.generatePayslipPdf(organizationId, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="vencimento-${id}.pdf"`);
    res.send(pdf);
  }
}
