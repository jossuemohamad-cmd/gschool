import { Body, Controller, Get, Injectable, Post, Query } from '@nestjs/common';
import { IsDateString, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { Auditable } from '../../../core/audit/audit.interceptor';
import { CurrentOrg } from '../../../core/organizations/decorators/current-org.decorator';
import { Roles } from '../../../core/organizations/guards/roles.guard';
import { PrismaService } from '../../../prisma/prisma.service';

export class CreateReiDocumentDto {
  @IsString({ message: 'O título do documento é obrigatório.' })
  @IsNotEmpty({ message: 'O título do documento é obrigatório.' })
  title!: string;

  @IsString({ message: 'A categoria é obrigatória.' })
  @IsNotEmpty({ message: 'A categoria é obrigatória.' })
  category!: string;

  @IsString({ message: 'O ficheiro do documento é obrigatório.' })
  @IsNotEmpty({ message: 'O ficheiro do documento é obrigatório.' })
  fileUrl!: string;

  @IsOptional()
  @IsDateString({}, { message: 'Data de validade inválida.' })
  expiryDate?: string;
}

@Injectable()
export class ReiArchiveService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(organizationId: string, category?: string) {
    return this.prisma.reiCompanyDocument.findMany({
      where: { organizationId, category: category ?? undefined },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(organizationId: string, dto: CreateReiDocumentDto) {
    return this.prisma.reiCompanyDocument.create({
      data: {
        organizationId,
        title: dto.title.trim(),
        category: dto.category.trim(),
        fileUrl: dto.fileUrl.trim(),
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
      },
    });
  }
}

@Controller('rei/archive')
export class ReiArchiveController {
  constructor(private readonly archiveService: ReiArchiveService) {}

  @Get()
  findAll(
    @CurrentOrg() organizationId: string,
    @Query('category') category?: string,
  ) {
    return this.archiveService.findAll(organizationId, category);
  }

  @Post()
  @Roles('DIR_ADMINISTRATIVA')
  @Auditable('ReiCompanyDocument')
  create(@CurrentOrg() organizationId: string, @Body() dto: CreateReiDocumentDto) {
    return this.archiveService.create(organizationId, dto);
  }
}
