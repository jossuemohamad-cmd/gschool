import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { RequestWithAuth } from '../../auth/decorators/current-user.decorator';

export const CurrentOrg = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest<RequestWithAuth>();
    return request.organizationId!;
  },
);
