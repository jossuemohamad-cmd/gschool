import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import { CreateWamirCourseDto, UpdateWamirCourseDto } from './courses.dto';
import { WamirCoursesService } from './courses.service';

@Controller('wamir/courses')
export class WamirCoursesController {
  constructor(private readonly coursesService: WamirCoursesService) {}

  @Get()
  findAll(@CurrentOrg() organizationId: string) {
    return this.coursesService.findAll(organizationId);
  }

  @Post()
  @Roles('ADMIN_ESCOLA')
  @Auditable('WamirCourse')
  create(@CurrentOrg() organizationId: string, @Body() dto: CreateWamirCourseDto) {
    return this.coursesService.create(organizationId, dto);
  }

  @Patch(':id')
  @Roles('ADMIN_ESCOLA')
  @Auditable('WamirCourse')
  update(
    @CurrentOrg() organizationId: string,
    @Param('id') id: string,
    @Body() dto: UpdateWamirCourseDto,
  ) {
    return this.coursesService.update(organizationId, id, dto);
  }
}
