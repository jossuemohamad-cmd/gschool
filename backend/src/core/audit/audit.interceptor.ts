import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuditAction, Prisma } from '@prisma/client';
import { Observable, tap } from 'rxjs';
import type { RequestWithAuth } from '../auth/decorators/current-user.decorator';
import { AuditService } from './audit.service';

export const AUDIT_ENTITY_KEY = 'auditEntity';
export const Auditable = (entityName: string): MethodDecorator & ClassDecorator =>
  SetMetadata(AUDIT_ENTITY_KEY, entityName);

const METHOD_TO_ACTION: Record<string, AuditAction> = {
  POST: AuditAction.CREATE,
  PATCH: AuditAction.UPDATE,
  PUT: AuditAction.UPDATE,
  DELETE: AuditAction.DELETE,
};

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const action = METHOD_TO_ACTION[request.method];

    if (!action) {
      return next.handle();
    }

    const entityName = this.reflector.getAllAndOverride<string>(AUDIT_ENTITY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!entityName || !request.user?.sub || !request.organizationId) {
      return next.handle();
    }

    const entityIdFromParams =
      typeof request.params?.id === 'string' ? request.params.id : 'batch';

    return next.handle().pipe(
      tap((responseBody) => {
        const resolvedId =
          responseBody &&
          typeof responseBody === 'object' &&
          'id' in responseBody &&
          typeof (responseBody as { id: unknown }).id === 'string'
            ? (responseBody as { id: string }).id
            : entityIdFromParams;

        const rawBody =
          request.body && typeof request.body === 'object'
            ? { ...(request.body as Record<string, unknown>) }
            : request.body;
        if (rawBody && typeof rawBody === 'object') {
          if ('password' in rawBody) rawBody.password = '[REDACTED]';
          if ('newPassword' in rawBody) rawBody.newPassword = '[REDACTED]';
        }

        void this.auditService.log({
          organizationId: request.organizationId!,
          userId: request.user!.sub,
          entityName,
          entityId: resolvedId,
          action,
          newValues: rawBody as Prisma.InputJsonValue,
          ipAddress: request.ip ?? null,
        });
      }),
    );
  }
}
