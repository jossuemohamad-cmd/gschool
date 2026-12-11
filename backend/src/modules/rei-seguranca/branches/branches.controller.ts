import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import { CreateReiBranchDto, UpdateReiBranchDto } from './branches.dto';
import { ReiBranchesService } from './branches.service';

@Controller('rei/branches')
export class ReiBranchesController {
  constructor(private readonly branchesService: ReiBranchesService) {}

  @Get()
  findAll(@CurrentOrg() organizationId: string) {
    return this.branchesService.findAll(organizationId);
  }

  @Post()
  @Roles('DIR_ADMINISTRATIVA')
  @Auditable('ReiBranch')
  create(@CurrentOrg() organizationId: string, @Body() dto: CreateReiBranchDto) {
    return this.branchesService.create(organizationId, dto);
  }

  @Patch(':id')
  @Roles('DIR_ADMINISTRATIVA')
  @Auditable('ReiBranch')
  update(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: UpdateReiBranchDto,
  ) {
    return this.branchesService.update(organizationId, id, dto);
  }
}
