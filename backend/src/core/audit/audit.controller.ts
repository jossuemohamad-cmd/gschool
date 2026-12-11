import { Controller, Get, Query } from '@nestjs/common';
import { CurrentOrg } from '../organizations/decorators/current-org.decorator';
import { AuditService } from './audit.service';

@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  async list(
    @CurrentOrg() organizationId: string,
    @Query('limit') limitRaw?: string,
  ) {
    const limit = Math.min(Math.max(Number.parseInt(limitRaw ?? '50', 10) || 50, 1), 200);
    return this.auditService.findAllByOrganization(organizationId, limit);
  }
}
