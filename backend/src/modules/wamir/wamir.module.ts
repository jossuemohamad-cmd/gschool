import { Module } from '@nestjs/common';
import { WamirClassesController } from './classes/classes.controller';
import { WamirClassesService } from './classes/classes.service';
import { WamirCoursesController } from './courses/courses.controller';
import { WamirCoursesService } from './courses/courses.service';
import {
  WamirDashboardController,
  WamirDashboardService,
} from './dashboard/wamir-dashboard.controller';
import { WamirSchoolOpsController } from './school-ops/school-ops.controller';
import { WamirSchoolOpsService } from './school-ops/school-ops.service';
import { WamirStudentsController } from './students/students.controller';
import { WamirStudentsService } from './students/students.service';
import { WamirTreasuryController } from './treasury/treasury.controller';
import { WamirTreasuryService } from './treasury/treasury.service';
import { WamirTuitionController } from './tuition/tuition.controller';
import { WamirTuitionService } from './tuition/tuition.service';

@Module({
  controllers: [
    WamirCoursesController,
    WamirClassesController,
    WamirStudentsController,
    WamirTuitionController,
    WamirTreasuryController,
    WamirSchoolOpsController,
    WamirDashboardController,
  ],
  providers: [
    WamirCoursesService,
    WamirClassesService,
    WamirStudentsService,
    WamirTuitionService,
    WamirTreasuryService,
    WamirSchoolOpsService,
    WamirDashboardService,
  ],
})
export class WamirModule {}
