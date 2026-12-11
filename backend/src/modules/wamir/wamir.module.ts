import { Module } from '@nestjs/common';
import { WamirClassesController } from './classes/classes.controller';
import { WamirClassesService } from './classes/classes.service';
import { WamirStudentsController } from './students/students.controller';
import { WamirStudentsService } from './students/students.service';
import { WamirTreasuryController } from './treasury/treasury.controller';
import { WamirTreasuryService } from './treasury/treasury.service';
import { WamirTuitionController } from './tuition/tuition.controller';
import { WamirTuitionService } from './tuition/tuition.service';

@Module({
  controllers: [
    WamirClassesController,
    WamirStudentsController,
    WamirTuitionController,
    WamirTreasuryController,
  ],
  providers: [
    WamirClassesService,
    WamirStudentsService,
    WamirTuitionService,
    WamirTreasuryService,
  ],
})
export class WamirModule {}
