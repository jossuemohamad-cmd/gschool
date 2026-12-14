import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import { CreateWamirClassDto, UpdateWamirClassDto } from './classes.dto';
import { WamirClassesService } from './classes.service';

@Controller('wamir/classes')
export class WamirClassesController {
  constructor(private readonly classesService: WamirClassesService) {}

  @Get()
  findAll(
    @CurrentOrg() organizationId: string,
    @Query('courseId') courseId?: string,
  ) {
    return this.classesService.findAll(organizationId, courseId);
  }

  @Post()
  @Roles('ADMIN_ESCOLA')
  @Auditable('WamirClass')
  create(@CurrentOrg() organizationId: string, @Body() dto: CreateWamirClassDto) {
    return this.classesService.create(organizationId, dto);
  }

  @Patch(':id')
  @Roles('ADMIN_ESCOLA')
  @Auditable('WamirClass')
  update(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: UpdateWamirClassDto,
  ) {
    return this.classesService.update(organizationId, id, dto);
  }
}
