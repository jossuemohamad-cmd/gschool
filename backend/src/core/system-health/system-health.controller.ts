import { Controller, Get, Injectable, Module, Query, UseGuards } from '@nestjs/common';
import {
  OrganizationCode,
  ReiContractStatus,
  ReiEmployeeStatus,
  WamirCashRegisterStatus,
  WamirStudentStatus,
  WamirTuitionStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { HoldingAdminGuard } from '../organizations/guards/holding-admin.guard';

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

    const [
      orgs,
      totalUsers,
      activeUsers,
      suspendedUsers,
      users2FA,
      wamirStudents,
      wamirOverdueTuitions,
      wamirOpenCash,
      wamirTransactions,
      reiEmployees,
      reiActiveContracts,
      reiActivePosts,
      reiBranches,
      unresolvedAlerts,
      recentAuditLogs,
    ] = await Promise.all([
      this.prisma.organization.findMany({
        select: { id: true, code: true, name: true },
      }),
      this.prisma.user.count(),
      this.prisma.user.count({ where: { active: true } }),
      this.prisma.user.count({ where: { active: false } }),
      this.prisma.user.count({ where: { twoFactorEnabled: true } }),
      this.prisma.wamirStudent.count({ where: { status: WamirStudentStatus.ACTIVE } }),
      this.prisma.wamirTuition.count({ where: { status: WamirTuitionStatus.OVERDUE } }),
      this.prisma.wamirCashRegister.count({ where: { status: WamirCashRegisterStatus.OPEN } }),
      this.prisma.wamirTransaction.count(),
      this.prisma.reiEmployee.count({ where: { status: ReiEmployeeStatus.ACTIVO } }),
      this.prisma.reiContract.count({ where: { status: ReiContractStatus.ACTIVO } }),
      this.prisma.reiSecurityPost.count({ where: { operationalStatus: 'ACTIVO' } }),
      this.prisma.reiBranch.count(),
      this.prisma.alert.findMany({
        where: { isResolved: false },
        include: { organization: { select: { code: true, name: true } } },
        orderBy: { dueDate: 'asc' },
        take: 12,
      }),
      this.prisma.auditLog.findMany({
        where: auditOrgCode ? { organization: { code: auditOrgCode } } : undefined,
        include: {
          user: { select: { name: true, email: true } },
          organization: { select: { code: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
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
      organizations: orgs,
      users: {
        total: totalUsers,
        active: activeUsers,
        suspended: suspendedUsers,
        with2FA: users2FA,
      },
      wamir: {
        activeStudents: wamirStudents,
        overdueTuitions: wamirOverdueTuitions,
        openCashRegisters: wamirOpenCash,
        totalTransactions: wamirTransactions,
      },
      rei: {
        activeEmployees: reiEmployees,
        activeContracts: reiActiveContracts,
        activePosts: reiActivePosts,
        branches: reiBranches,
      },
      unresolvedAlerts: unresolvedAlerts.map((a) => ({
        id: a.id,
        type: a.type,
        message: a.message,
        dueDate: a.dueDate.toISOString(),
        organizationCode: a.organization.code,
        organizationName: a.organization.name,
      })),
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
}

@Controller('system')
@UseGuards(HoldingAdminGuard)
export class SystemHealthController {
  constructor(private readonly healthService: SystemHealthService) {}

  @Get('health')
  getHealth(@Query('auditOrg') auditOrg?: OrganizationCode) {
    return this.healthService.getGlobalHealth(auditOrg);
  }
}

@Module({
  controllers: [SystemHealthController],
  providers: [SystemHealthService, HoldingAdminGuard],
})
export class SystemHealthModule {}
