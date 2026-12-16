import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  OrganizationCode,
  ReiContractStatus,
  ReiEmployeeStatus,
  WamirCashRegisterStatus,
  WamirStudentStatus,
} from '@prisma/client';
import { IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CurrentUser,
  type AuthenticatedUserPayload,
} from '../auth/decorators/current-user.decorator';
import { HoldingAdminGuard } from '../organizations/guards/holding-admin.guard';
import { GlobalExceptionFilter } from './global-exception.filter';

export class ReportFrontendErrorDto {
  @IsString({ message: 'A mensagem do erro é obrigatória.' })
  @IsNotEmpty({ message: 'A mensagem do erro é obrigatória.' })
  message!: string;

  @IsOptional()
  @IsString()
  stackTrace?: string;

  @IsOptional()
  @IsString()
  path?: string;

  @IsOptional()
  @IsInt()
  statusCode?: number;

  @IsOptional()
  @IsString()
  organizationCode?: string;
}

@Injectable()
export class SystemHealthService {
  constructor(private readonly prisma: PrismaService) {}

  async getGlobalHealth(auditOrgCode?: OrganizationCode) {
    const startedAt = Date.now();
    let dbStatus: 'ONLINE' | 'DEGRADED' = 'ONLINE';
    let dbLatencyMs = 0;

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbLatencyMs = Date.now() - startedAt;
    } catch {
      dbStatus = 'DEGRADED';
      dbLatencyMs = Date.now() - startedAt;
    }

    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      activeUsers,
      suspendedUsers,
      users2FA,
      openErrorsCount,
      errorsLast24h,
      wamirUsers,
      wamirStudents,
      wamirOpenCash,
      wamirTransactions,
      reiUsers,
      reiEmployees,
      reiActiveContracts,
      reiActivePosts,
      reiBranches,
      recentAuditLogs,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { active: true } }),
      this.prisma.user.count({ where: { active: false } }),
      this.prisma.user.count({ where: { twoFactorEnabled: true } }),
      this.prisma.systemErrorLog.count({ where: { resolved: false } }),
      this.prisma.systemErrorLog.count({ where: { createdAt: { gte: last24h } } }),
      this.prisma.userOrganizationRole.count({
        where: { organization: { code: OrganizationCode.WAMIR } },
      }),
      this.prisma.wamirStudent.count({ where: { status: WamirStudentStatus.ACTIVE } }),
      this.prisma.wamirCashRegister.count({ where: { status: WamirCashRegisterStatus.OPEN } }),
      this.prisma.wamirTransaction.count(),
      this.prisma.userOrganizationRole.count({
        where: { organization: { code: OrganizationCode.REI_SEGURANCA } },
      }),
      this.prisma.reiEmployee.count({ where: { status: ReiEmployeeStatus.ACTIVO } }),
      this.prisma.reiContract.count({ where: { status: ReiContractStatus.ACTIVO } }),
      this.prisma.reiSecurityPost.count({ where: { operationalStatus: 'ACTIVO' } }),
      this.prisma.reiBranch.count(),
      this.prisma.auditLog.findMany({
        where: auditOrgCode ? { organization: { code: auditOrgCode } } : undefined,
        include: {
          user: { select: { name: true, email: true } },
          organization: { select: { code: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
    ]);

    const mem = process.memoryUsage();

    return {
      checkedAt: new Date().toISOString(),
      apiStatus: 'ONLINE',
      dbStatus,
      dbLatencyMs,
      uptimeSeconds: Math.round(process.uptime()),
      memoryUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
      memoryTotalMb: Math.round(mem.heapTotal / 1024 / 1024),
      users: {
        total: totalUsers,
        active: activeUsers,
        suspended: suspendedUsers,
        with2FA: users2FA,
      },
      errors: {
        openCount: openErrorsCount,
        last24h: errorsLast24h,
      },
      wamir: {
        usersCount: wamirUsers,
        activeStudents: wamirStudents,
        openCashRegisters: wamirOpenCash,
        totalTransactions: wamirTransactions,
      },
      rei: {
        usersCount: reiUsers,
        activeEmployees: reiEmployees,
        activeContracts: reiActiveContracts,
        activePosts: reiActivePosts,
        branches: reiBranches,
      },
      recentAuditLogs: recentAuditLogs.map((l) => ({
        id: l.id,
        action: l.action,
        entityType: l.entityName,
        entityId: l.entityId,
        createdAt: l.createdAt.toISOString(),
        userName: l.user.name,
        userEmail: l.user.email,
        organizationCode: l.organization.code,
        organizationName: l.organization.name,
      })),
    };
  }

  async reportFrontendError(
    user: AuthenticatedUserPayload,
    dto: ReportFrontendErrorDto,
  ) {
    const orgCode: OrganizationCode | null =
      dto.organizationCode === 'WAMIR'
        ? OrganizationCode.WAMIR
        : dto.organizationCode === 'REI_SEGURANCA'
          ? OrganizationCode.REI_SEGURANCA
          : null;

    return this.prisma.systemErrorLog.create({
      data: {
        source: 'FRONTEND',
        organizationCode: orgCode,
        userEmail: user.email,
        method: 'UI',
        path: dto.path?.slice(0, 300) ?? '/',
        statusCode: dto.statusCode ?? 0,
        message: dto.message.slice(0, 1000),
        stackTrace: dto.stackTrace?.slice(0, 4000) ?? null,
      },
    });
  }

  async listErrors(filters: {
    resolved?: boolean;
    organizationCode?: OrganizationCode;
  }) {
    return this.prisma.systemErrorLog.findMany({
      where: {
        resolved: filters.resolved,
        organizationCode: filters.organizationCode,
      },
      orderBy: { createdAt: 'desc' },
      take: 60,
    });
  }

  async resolveError(id: string) {
    return this.prisma.systemErrorLog.update({
      where: { id },
      data: { resolved: true },
    });
  }

  async clearResolvedErrors() {
    const res = await this.prisma.systemErrorLog.deleteMany({
      where: { resolved: true },
    });
    return { deleted: res.count };
  }

  async factoryResetDatabase() {
    const keepEmails = [
      'jossuemohamad@gmail.com',
      'admin@wamir.mz',
      'admin@reiseguranca.mz',
    ];

    await this.prisma.wamirAttendance.deleteMany();
    await this.prisma.wamirTransaction.deleteMany();
    await this.prisma.wamirTuition.deleteMany();
    await this.prisma.wamirCashRegister.deleteMany();
    await this.prisma.wamirStudent.deleteMany();
    await this.prisma.wamirClass.deleteMany();
    await this.prisma.wamirCourse.deleteMany();
    await this.prisma.wamirTrainer.deleteMany();
    await this.prisma.wamirInventoryItem.deleteMany();

    await this.prisma.reiScheduleAttendance.deleteMany();
    await this.prisma.reiSupervisionVisit.deleteMany();
    await this.prisma.reiIncident.deleteMany();
    await this.prisma.reiAsset.deleteMany();
    await this.prisma.reiPayroll.deleteMany();
    await this.prisma.reiTraining.deleteMany();
    await this.prisma.reiInvoiceFinance.deleteMany();
    await this.prisma.reiSecurityPost.deleteMany();
    await this.prisma.reiContract.deleteMany();
    await this.prisma.reiClient.deleteMany();
    await this.prisma.reiEmployee.deleteMany();
    await this.prisma.reiBranch.deleteMany();
    await this.prisma.reiTender.deleteMany();
    await this.prisma.reiCompanyDocument.deleteMany();

    await this.prisma.alert.deleteMany();
    await this.prisma.auditLog.deleteMany();
    await this.prisma.systemErrorLog.deleteMany();
    await this.prisma.storedFile.deleteMany();

    await this.prisma.user.deleteMany({
      where: { email: { notIn: keepEmails } },
    });

    return {
      ok: true,
      remainingUsers: await this.prisma.user.count(),
    };
  }

  async exportBackup(organizationCode?: OrganizationCode) {
    const orgs = await this.prisma.organization.findMany({
      where: organizationCode ? { code: organizationCode } : undefined,
      orderBy: { code: 'asc' },
    });

    const orgIds = orgs.map((o) => o.id);
    const hasWamir = orgs.some((o) => o.code === OrganizationCode.WAMIR);
    const hasRei = orgs.some((o) => o.code === OrganizationCode.REI_SEGURANCA);

    const wamirOrg = orgs.find((o) => o.code === OrganizationCode.WAMIR);
    const reiOrg = orgs.find((o) => o.code === OrganizationCode.REI_SEGURANCA);

    const [
      users,
      alerts,
      auditLogs,
      wamirCourses,
      wamirClasses,
      wamirStudents,
      wamirTuitions,
      wamirCashRegisters,
      wamirTransactions,
      wamirAttendances,
      wamirTrainers,
      wamirInventoryItems,
      reiBranches,
      reiEmployees,
      reiClients,
      reiContracts,
      reiSecurityPosts,
      reiSchedulesAttendance,
      reiSupervisionVisits,
      reiInvoicesFinance,
      reiPayrolls,
      reiTenders,
      reiAssets,
      reiIncidents,
      reiTrainings,
      reiCompanyDocuments,
    ] = await Promise.all([
      this.prisma.userOrganizationRole.findMany({
        where: { organizationId: { in: orgIds } },
        select: {
          roleCode: true,
          branchId: true,
          permissions: true,
          organization: { select: { code: true, name: true } },
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              isHoldingAdmin: true,
              twoFactorEnabled: true,
              active: true,
              createdAt: true,
            },
          },
        },
      }),
      this.prisma.alert.findMany({ where: { organizationId: { in: orgIds } } }),
      this.prisma.auditLog.findMany({
        where: { organizationId: { in: orgIds } },
        orderBy: { createdAt: 'desc' },
        take: 500,
      }),
      hasWamir && wamirOrg
        ? this.prisma.wamirCourse.findMany({ where: { organizationId: wamirOrg.id } })
        : Promise.resolve([]),
      hasWamir && wamirOrg
        ? this.prisma.wamirClass.findMany({ where: { organizationId: wamirOrg.id } })
        : Promise.resolve([]),
      hasWamir && wamirOrg
        ? this.prisma.wamirStudent.findMany({ where: { organizationId: wamirOrg.id } })
        : Promise.resolve([]),
      hasWamir && wamirOrg
        ? this.prisma.wamirTuition.findMany({ where: { organizationId: wamirOrg.id } })
        : Promise.resolve([]),
      hasWamir && wamirOrg
        ? this.prisma.wamirCashRegister.findMany({ where: { organizationId: wamirOrg.id } })
        : Promise.resolve([]),
      hasWamir && wamirOrg
        ? this.prisma.wamirTransaction.findMany({ where: { organizationId: wamirOrg.id } })
        : Promise.resolve([]),
      hasWamir && wamirOrg
        ? this.prisma.wamirAttendance.findMany({ where: { organizationId: wamirOrg.id } })
        : Promise.resolve([]),
      hasWamir && wamirOrg
        ? this.prisma.wamirTrainer.findMany({ where: { organizationId: wamirOrg.id } })
        : Promise.resolve([]),
      hasWamir && wamirOrg
        ? this.prisma.wamirInventoryItem.findMany({ where: { organizationId: wamirOrg.id } })
        : Promise.resolve([]),
      hasRei && reiOrg
        ? this.prisma.reiBranch.findMany({ where: { organizationId: reiOrg.id } })
        : Promise.resolve([]),
      hasRei && reiOrg
        ? this.prisma.reiEmployee.findMany({ where: { organizationId: reiOrg.id } })
        : Promise.resolve([]),
      hasRei && reiOrg
        ? this.prisma.reiClient.findMany({ where: { organizationId: reiOrg.id } })
        : Promise.resolve([]),
      hasRei && reiOrg
        ? this.prisma.reiContract.findMany({ where: { organizationId: reiOrg.id } })
        : Promise.resolve([]),
      hasRei && reiOrg
        ? this.prisma.reiSecurityPost.findMany({ where: { organizationId: reiOrg.id } })
        : Promise.resolve([]),
      hasRei && reiOrg
        ? this.prisma.reiScheduleAttendance.findMany({ where: { organizationId: reiOrg.id } })
        : Promise.resolve([]),
      hasRei && reiOrg
        ? this.prisma.reiSupervisionVisit.findMany({ where: { organizationId: reiOrg.id } })
        : Promise.resolve([]),
      hasRei && reiOrg
        ? this.prisma.reiInvoiceFinance.findMany({ where: { organizationId: reiOrg.id } })
        : Promise.resolve([]),
      hasRei && reiOrg
        ? this.prisma.reiPayroll.findMany({ where: { organizationId: reiOrg.id } })
        : Promise.resolve([]),
      hasRei && reiOrg
        ? this.prisma.reiTender.findMany({ where: { organizationId: reiOrg.id } })
        : Promise.resolve([]),
      hasRei && reiOrg
        ? this.prisma.reiAsset.findMany({ where: { organizationId: reiOrg.id } })
        : Promise.resolve([]),
      hasRei && reiOrg
        ? this.prisma.reiIncident.findMany({ where: { organizationId: reiOrg.id } })
        : Promise.resolve([]),
      hasRei && reiOrg
        ? this.prisma.reiTraining.findMany({ where: { organizationId: reiOrg.id } })
        : Promise.resolve([]),
      hasRei && reiOrg
        ? this.prisma.reiCompanyDocument.findMany({ where: { organizationId: reiOrg.id } })
        : Promise.resolve([]),
    ]);

    return {
      metadata: {
        exportedAt: new Date().toISOString(),
        scope: organizationCode ?? 'HOLDING_COMPLETO',
        organizations: orgs.map((o) => ({ id: o.id, code: o.code, name: o.name, nuit: o.nuit })),
      },
      users,
      alerts,
      auditLogs,
      ...(hasWamir
        ? {
            wamir: {
              courses: wamirCourses,
              classes: wamirClasses,
              students: wamirStudents,
              tuitions: wamirTuitions,
              cashRegisters: wamirCashRegisters,
              transactions: wamirTransactions,
              attendances: wamirAttendances,
              trainers: wamirTrainers,
              inventoryItems: wamirInventoryItems,
            },
          }
        : {}),
      ...(hasRei
        ? {
            reiSeguranca: {
              branches: reiBranches,
              employees: reiEmployees,
              clients: reiClients,
              contracts: reiContracts,
              securityPosts: reiSecurityPosts,
              schedulesAttendance: reiSchedulesAttendance,
              supervisionVisits: reiSupervisionVisits,
              invoicesFinance: reiInvoicesFinance,
              payrolls: reiPayrolls,
              tenders: reiTenders,
              assets: reiAssets,
              incidents: reiIncidents,
              trainings: reiTrainings,
              companyDocuments: reiCompanyDocuments,
            },
          }
        : {}),
    };
  }
}

@Controller('system')
export class SystemHealthController {
  constructor(private readonly healthService: SystemHealthService) {}

  @Get('health')
  @UseGuards(HoldingAdminGuard)
  getHealth(@Query('auditOrg') auditOrg?: OrganizationCode) {
    return this.healthService.getGlobalHealth(auditOrg);
  }

  @Post('errors/report')
  reportError(
    @CurrentUser() user: AuthenticatedUserPayload,
    @Body() dto: ReportFrontendErrorDto,
  ) {
    return this.healthService.reportFrontendError(user, dto);
  }

  @Get('errors')
  @UseGuards(HoldingAdminGuard)
  listErrors(
    @Query('resolved') resolved?: string,
    @Query('organizationCode') organizationCode?: OrganizationCode,
  ) {
    return this.healthService.listErrors({
      resolved: resolved === 'true' ? true : resolved === 'false' ? false : undefined,
      organizationCode,
    });
  }

  @Patch('errors/:id/resolve')
  @UseGuards(HoldingAdminGuard)
  resolveError(@Param('id') id: string) {
    return this.healthService.resolveError(id);
  }

  @Delete('errors/resolved')
  @UseGuards(HoldingAdminGuard)
  clearResolved() {
    return this.healthService.clearResolvedErrors();
  }

  @Post('factory-reset')
  @UseGuards(HoldingAdminGuard)
  factoryReset() {
    return this.healthService.factoryResetDatabase();
  }

  @Get('backup')
  @UseGuards(HoldingAdminGuard)
  async downloadBackup(
    @Res() res: Response,
    @Query('organizationCode') organizationCode?: OrganizationCode,
  ): Promise<void> {
    const validOrg =
      organizationCode === OrganizationCode.WAMIR ||
      organizationCode === OrganizationCode.REI_SEGURANCA
        ? organizationCode
        : undefined;
    const payload = await this.healthService.exportBackup(validOrg);
    const dateSlug = new Date().toISOString().slice(0, 10);
    const scopeSlug = validOrg ? validOrg.toLowerCase().replace('_', '-') : 'holding-completo';
    const filename = `backup-${scopeSlug}-${dateSlug}.json`;

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(JSON.stringify(payload, null, 2));
  }
}

@Module({
  controllers: [SystemHealthController],
  providers: [SystemHealthService, HoldingAdminGuard, GlobalExceptionFilter],
  exports: [GlobalExceptionFilter],
})
export class SystemHealthModule {}
