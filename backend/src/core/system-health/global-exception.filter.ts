import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { OrganizationCode } from '@prisma/client';
import type { Response } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import type { RequestWithAuth } from '../auth/decorators/current-user.decorator';

@Catch()
@Injectable()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(private readonly prisma: PrismaService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithAuth>();

    const isHttp = exception instanceof HttpException;
    const status = isHttp
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse = isHttp ? exception.getResponse() : null;
    const message =
      typeof exceptionResponse === 'string'
        ? exceptionResponse
        : typeof exceptionResponse === 'object' &&
            exceptionResponse !== null &&
            'message' in exceptionResponse
          ? Array.isArray((exceptionResponse as { message: unknown }).message)
            ? ((exceptionResponse as { message: string[] }).message).join(', ')
            : String((exceptionResponse as { message: unknown }).message)
          : exception instanceof Error
            ? exception.message
            : 'Erro interno no servidor.';

    // Regista erros 5xx ou erros críticos inesperados (400/403/404 esperados não poluem o log)
    if (status >= 500 || !isHttp) {
      const orgHeader = String(request.headers['x-organization-id'] ?? '').toUpperCase();
      const orgCode: OrganizationCode | null =
        orgHeader === 'WAMIR' || request.path.includes('/wamir')
          ? OrganizationCode.WAMIR
          : orgHeader === 'REI_SEGURANCA' || request.path.includes('/rei')
            ? OrganizationCode.REI_SEGURANCA
            : null;

      const stackTrace =
        exception instanceof Error
          ? exception.stack?.slice(0, 4000) ?? null
          : JSON.stringify(exception).slice(0, 4000);

      void this.prisma.systemErrorLog
        .create({
          data: {
            source: 'BACKEND',
            organizationCode: orgCode,
            userEmail: request.user?.email ?? null,
            method: request.method,
            path: request.originalUrl || request.url,
            statusCode: status,
            message: message.slice(0, 1000),
            stackTrace,
          },
        })
        .catch(() => {
          // Nunca deixar falha de logging derrubar a resposta HTTP
        });
    }

    if (isHttp && typeof exceptionResponse === 'object' && exceptionResponse !== null) {
      response.status(status).json(exceptionResponse);
      return;
    }

    response.status(status).json({
      statusCode: status,
      message,
      timestamp: new Date().toISOString(),
      path: request.originalUrl || request.url,
    });
  }
}
