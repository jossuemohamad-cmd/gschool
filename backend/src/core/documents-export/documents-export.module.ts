import { Global, Module } from '@nestjs/common';
import { DocumentsExportService } from './documents-export.service';

@Global()
@Module({
  providers: [DocumentsExportService],
  exports: [DocumentsExportService],
})
export class DocumentsExportModule {}
