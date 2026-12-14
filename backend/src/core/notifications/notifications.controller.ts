import { Controller, Get, Injectable, Logger, Param, Patch, Post } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  AlertType,
  OrganizationCode,
  ReiContractStatus,
  ReiEmployeeStatus,
  ReiFinanceStatus,
  WamirTuitionStatus,
} from '@prisma/client';
import { CurrentOrg } from '../organizations/decorators/current-org.decorator';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron('0 6 * * *', { timeZone: 'Africa/Maputo' })
  async runDailyChecks(): Promise<void> {
    this.logger.log('A executar verificação diária de alertas (06:00 CAT)...');
    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const in60Days = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);

    const wamir = await this.prisma.organization.findUnique({
      where: { code: OrganizationCode.WAMIR },
    });

    if (wamir) {
      const overdueTuitions = await this.prisma.wamirTuition.findMany({
        where: {
          organizationId: wamir.id,
          status: WamirTuitionStatus.PENDING,
          dueDate: { lt: now },
        },
        include: { student: true },
      });

      for (const tuition of overdueTuitions) {
        await this.prisma.wamirTuition.update({
          where: { id: tuition.id },
          data: { status: WamirTuitionStatus.OVERDUE },
        });
        await this.createAlertIfAbsent(
          wamir.id,
          AlertType.TUITION_OVERDUE,
          tuition.id,
          `Propina em atraso (${tuition.referenceMonth}): ${tuition.student.fullName}`,
          tuition.dueDate,
        );
      }
    }

    const rei = await this.prisma.organization.findUnique({
      where: { code: OrganizationCode.REI_SEGURANCA },
    });

    if (rei) {
      const expiringContracts = await this.prisma.reiContract.findMany({
        where: {
          organizationId: rei.id,
          status: ReiContractStatus.ACTIVO,
          endDate: { lte: in60Days },
        },
        include: { client: true },
      });

      const nowMs = now.getTime();
      for (const contract of expiringContracts) {
        const daysLeft = Math.ceil((contract.endDate.getTime() - nowMs) / (24 * 60 * 60 * 1000));
        const milestone = daysLeft <= 15 ? '15d' : daysLeft <= 30 ? '30d' : '60d';
        await this.createAlertIfAbsent(
          rei.id,
          AlertType.CONTRACT_EXPIRY,
          `${contract.id}:${milestone}`,
          `Contrato ${contract.referenceCode} (${contract.client.name}) vence em ${Math.max(daysLeft, 0)} dia(s) [aviso ${milestone}].`,
          contract.endDate,
        );
      }

      const expiringEmpContracts = await this.prisma.reiEmployee.findMany({
        where: {
          organizationId: rei.id,
          status: ReiEmployeeStatus.ACTIVO,
          contractEnd: { lte: in30Days, not: null },
        },
      });

      for (const emp of expiringEmpContracts) {
        await this.createAlertIfAbsent(
          rei.id,
          AlertType.CONTRACT_EXPIRY,
          `emp-contract:${emp.id}`,
          `Contrato de trabalho próximo do término: ${emp.employeeCode} — ${emp.fullName}`,
          emp.contractEnd!,
        );
      }

      await this.prisma.reiInvoiceFinance.updateMany({
        where: {
          organizationId: rei.id,
          status: ReiFinanceStatus.PENDING,
          dueDate: { lt: now },
        },
        data: { status: ReiFinanceStatus.OVERDUE },
      });

      const expiringBIs = await this.prisma.reiEmployee.findMany({
        where: {
          organizationId: rei.id,
          status: ReiEmployeeStatus.ACTIVO,
          biExpiryDate: { lte: in30Days },
        },
      });

      for (const emp of expiringBIs) {
        await this.createAlertIfAbsent(
          rei.id,
          AlertType.BI_EXPIRY,
          emp.id,
          `BI próximo do vencimento: ${emp.employeeCode} — ${emp.fullName}`,
          emp.biExpiryDate,
        );
      }

      const expiringDocs = await this.prisma.reiCompanyDocument.findMany({
        where: {
          organizationId: rei.id,
          expiryDate: { lte: in30Days, not: null },
        },
      });

      for (const doc of expiringDocs) {
        await this.createAlertIfAbsent(
          rei.id,
          AlertType.DOC_EXPIRY,
          doc.id,
          `Documento institucional a vencer: ${doc.title}`,
          doc.expiryDate!,
        );
      }
    }
  }

  async listUnread(organizationId: string) {
    return this.prisma.alert.findMany({
      where: { organizationId, isResolved: false },
      orderBy: { dueDate: 'asc' },
    });
  }

  async resolveAlert(organizationId: string, id: string) {
    return this.prisma.alert.updateMany({
      where: { id, organizationId },
      data: { isResolved: true },
    });
  }

  private async createAlertIfAbsent(
    organizationId: string,
    type: AlertType,
    referenceId: string,
    message: string,
    dueDate: Date,
  ): Promise<void> {
    const existing = await this.prisma.alert.findFirst({
      where: { organizationId, type, referenceId, isResolved: false },
    });
    if (!existing) {
      await this.prisma.alert.create({
        data: { organizationId, type, referenceId, message, dueDate },
      });
    }
  }
}

@Controller('alerts')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  list(@CurrentOrg() organizationId: string) {
    return this.notificationsService.listUnread(organizationId);
  }

  @Patch(':id/resolve')
  resolve(@CurrentOrg() organizationId: string, @Param('id') id: string) {
    return this.notificationsService.resolveAlert(organizationId, id);
  }

  @Post('check')
  async triggerCheck(@CurrentOrg() organizationId: string) {
    await this.notificationsService.runDailyChecks();
    return this.notificationsService.listUnread(organizationId);
  }
}
