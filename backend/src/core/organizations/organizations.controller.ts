import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  type AuthenticatedUserPayload,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';

@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async listAvailable(@CurrentUser() user: AuthenticatedUserPayload) {
    if (user.isHoldingAdmin) {
      return this.prisma.organization.findMany({
        orderBy: { code: 'asc' },
        select: { id: true, code: true, name: true, nuit: true },
      });
    }

    return this.prisma.organization.findMany({
      where: { id: { in: user.organizationIds } },
      orderBy: { code: 'asc' },
      select: { id: true, code: true, name: true, nuit: true },
    });
  }
}
