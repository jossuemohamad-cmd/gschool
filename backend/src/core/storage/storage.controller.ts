import {
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { CurrentOrg } from '../organizations/decorators/current-org.decorator';
import { StorageService, type UploadedFileResult } from './storage.service';

@Controller('storage')
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @CurrentOrg() organizationId: string,
    @Query('folder') folder: string = 'geral',
    @UploadedFile() file: Express.Multer.File,
  ): Promise<UploadedFileResult> {
    return this.storageService.uploadFile(organizationId, folder, file);
  }

  @Get('files/*')
  async download(
    @CurrentOrg() organizationId: string,
    @Param('0') fileKey: string,
    @Res() res: Response,
  ): Promise<void> {
    const { buffer, mimeType } = await this.storageService.getFileBuffer(
      organizationId,
      fileKey,
    );
    res.setHeader('Content-Type', mimeType);
    res.send(buffer);
  }
}
