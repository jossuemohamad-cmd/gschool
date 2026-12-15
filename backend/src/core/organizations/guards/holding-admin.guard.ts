import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { RequestWithAuth } from '../../auth/decorators/current-user.decorator';

@Injectable()
export class HoldingAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    if (!request.user?.isHoldingAdmin) {
      throw new ForbiddenException(
        'Acesso restrito exclusivamente ao Administrador Único Holding.',
      );
    }
    return true;
  }
}
