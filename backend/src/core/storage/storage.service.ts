import { PutObjectCommand, GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { Readable } from 'node:stream';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface UploadedFileResult {
  key: string;
  url: string;
  mimeType: string;
  size: number;
}

@Injectable()
export class StorageService {
  private readonly driver: 'local' | 's3';
  private readonly localDir: string;
  private readonly s3Client: S3Client | null;
  private readonly s3Bucket: string;

  constructor(private readonly configService: ConfigService) {
    const configuredDriver = this.configService.get<string>('STORAGE_DRIVER') ?? 'local';
    this.driver = configuredDriver === 's3' ? 's3' : 'local';
    const defaultLocalDir = process.env.VERCEL ? '/tmp/uploads' : './uploads';
    this.localDir = path.resolve(
      this.configService.get<string>('LOCAL_UPLOAD_DIR') ?? defaultLocalDir,
    );
    this.s3Bucket =
      this.configService.get<string>('S3_BUCKET') ??
      this.configService.get<string>('S3_BUCKET_NAME') ??
      '';

    if (this.driver === 's3') {
      this.s3Client = new S3Client({
        region: this.configService.get<string>('S3_REGION') ?? 'auto',
        endpoint: this.configService.get<string>('S3_ENDPOINT') || undefined,
        credentials: {
          accessKeyId: this.configService.get<string>('S3_ACCESS_KEY_ID') ?? '',
          secretAccessKey: this.configService.get<string>('S3_SECRET_ACCESS_KEY') ?? '',
        },
      });
    } else {
      this.s3Client = null;
    }
  }

  async uploadFile(
    organizationId: string,
    folder: string,
    file: Express.Multer.File,
  ): Promise<UploadedFileResult> {
    if (!file) {
      throw new BadRequestException('Nenhum ficheiro foi enviado.');
    }
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(
        'Formato de ficheiro não permitido. Utilize apenas JPEG, PNG, WEBP ou PDF.',
      );
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException('O ficheiro excede o limite máximo de 5 MB.');
    }

    const sanitizedFolder = folder.replace(/[^a-zA-Z0-9_-]/g, '');
    const ext = path.extname(file.originalname).toLowerCase() || '.bin';
    const key = `${organizationId}/${sanitizedFolder}/${randomUUID()}${ext}`;

    if (this.driver === 's3' && this.s3Client) {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.s3Bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype,
        }),
      );
    } else {
      const targetPath = path.join(this.localDir, key);
      await fs.mkdir(path.dirname(targetPath), { recursive: true });
      await fs.writeFile(targetPath, file.buffer);
    }

    return {
      key,
      url: `/api/storage/files/${key}`,
      mimeType: file.mimetype,
      size: file.size,
    };
  }

  async getFileBuffer(organizationId: string, key: string): Promise<{ buffer: Buffer; mimeType: string }> {
    const normalized = key.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalized.startsWith(`${organizationId}/`) || normalized.includes('..')) {
      throw new NotFoundException('Ficheiro não encontrado ou acesso não autorizado.');
    }

    const mimeType = this.guessMimeType(normalized);

    if (this.driver === 's3' && this.s3Client) {
      const response = await this.s3Client.send(
        new GetObjectCommand({
          Bucket: this.s3Bucket,
          Key: normalized,
        }),
      );
      const stream = response.Body as Readable;
      const chunks: Buffer[] = [];
      for await (const chunk of stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
      }
      return { buffer: Buffer.concat(chunks), mimeType };
    }

    const fullPath = path.join(this.localDir, normalized);
    try {
      const buffer = await fs.readFile(fullPath);
      return { buffer, mimeType };
    } catch {
      throw new NotFoundException('Ficheiro não encontrado.');
    }
  }

  private guessMimeType(filePath: string): string {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.pdf') return 'application/pdf';
    if (ext === '.png') return 'image/png';
    if (ext === '.webp') return 'image/webp';
    return 'image/jpeg';
  }
}
