import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ReiEmployeeRoleHierarchy, ReiEmployeeStatus } from '@prisma/client';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import { CreateReiEmployeeDto, UpdateReiEmployeeDto } from './hr.dto';
import { ReiHrService } from './hr.service';

@Controller('rei/hr/employees')
export class ReiHrController {
  constructor(private readonly hrService: ReiHrService) {}

  @Get()
  findAll(
    @CurrentOrg() organizationId: string,
    @Query('search') search?: string,
    @Query('branchId') branchId?: string,
    @Query('roleHierarchy') roleHierarchy?: ReiEmployeeRoleHierarchy,
    @Query('status') status?: ReiEmployeeStatus,
  ) {
    return this.hrService.findAll(organizationId, {
      search,
      branchId,
      roleHierarchy,
      status,
    });
  }

  @Get(':id')
  findOne(@CurrentOrg() organizationId: string, @Param('id') id: string) {
    return this.hrService.findOne(organizationId, id);
  }

  @Post()
  @Roles('DIR_ADMINISTRATIVA', 'DIR_OPERACIONAL')
  @Auditable('ReiEmployee')
  create(@CurrentOrg() organizationId: string, @Body() dto: CreateReiEmployeeDto) {
    return this.hrService.create(organizationId, dto);
  }

  @Patch(':id')
  @Roles('DIR_ADMINISTRATIVA', 'DIR_OPERACIONAL')
  @Auditable('ReiEmployee')
  update(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: UpdateReiEmployeeDto,
  ) {
    return this.hrService.update(organizationId, id, dto);
  }
}
