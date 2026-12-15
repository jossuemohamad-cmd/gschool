import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { AuditInterceptor } from './core/audit/audit.interceptor';
import { AuditModule } from './core/audit/audit.module';
import { AuthModule } from './core/auth/auth.module';
import { Public } from './core/auth/decorators/public.decorator';
import { JwtAuthGuard } from './core/auth/guards/jwt-auth.guard';
import { DocumentsExportModule } from './core/documents-export/documents-export.module';
import { NotificationsModule } from './core/notifications/notifications.module';
import { OrganizationGuard } from './core/organizations/guards/organization.guard';
import { RolesGuard } from './core/organizations/guards/roles.guard';
import { OrganizationsModule } from './core/organizations/organizations.module';
import { StorageModule } from './core/storage/storage.module';
import { GlobalExceptionFilter } from './core/system-health/global-exception.filter';
import { SystemHealthModule } from './core/system-health/system-health.controller';
import { UsersRbacModule } from './core/users-rbac/users-rbac.controller';
import { ReiSegurancaModule } from './modules/rei-seguranca/rei-seguranca.module';
import { WamirModule } from './modules/wamir/wamir.module';
import { PrismaModule } from './prisma/prisma.module';

@Controller('health')
class HealthController {
  @Public()
  @Get()
  check(): { status: string; timestamp: string } {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    OrganizationsModule,
    AuditModule,
    StorageModule,
    DocumentsExportModule,
    NotificationsModule,
    UsersRbacModule,
    SystemHealthModule,
    WamirModule,
    ReiSegurancaModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: OrganizationGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}
