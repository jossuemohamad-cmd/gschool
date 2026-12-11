import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export interface AuthenticatedUserPayload {
  sub: string;
  email: string;
  name: string;
  isHoldingAdmin: boolean;
  organizationIds: string[];
  activeOrgId?: string;
}

export interface RequestWithAuth extends Request {
  user?: AuthenticatedUserPayload;
  organizationId?: string;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUserPayload => {
    const request = ctx.switchToHttp().getRequest<RequestWithAuth>();
    return request.user!;
  },
);
