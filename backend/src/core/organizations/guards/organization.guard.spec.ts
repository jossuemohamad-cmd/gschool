import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { OrganizationGuard } from './organization.guard';
import type { PrismaService } from '../../../prisma/prisma.service';
import type { RequestWithAuth } from '../../auth/decorators/current-user.decorator';

function createMockContext(req: Partial<RequestWithAuth>): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as unknown as ExecutionContext;
}

describe('OrganizationGuard (Isolamento Multi-Tenant)', () => {
  const reflector = {
    getAllAndOverride: jest.fn().mockReturnValue(false),
  } as unknown as Reflector;

  const prisma = {
    organization: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
  } as unknown as PrismaService;

  const guard = new OrganizationGuard(reflector, prisma);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('deve fixar organizationId do utilizador não-Holding mesmo sem header', async () => {
    const req: Partial<RequestWithAuth> = {
      user: {
        sub: 'user-1',
        email: 'tesouraria@wamir.mz',
        name: 'Tesouraria',
        isHoldingAdmin: false,
        organizationIds: ['org-wamir-id'],
      },
      headers: {},
    };

    const allowed = await guard.canActivate(createMockContext(req));
    expect(allowed).toBe(true);
    expect(req.organizationId).toBe('org-wamir-id');
  });

  it('deve bloquear (403) utilizador da Wamir que tente enviar X-Organization-ID da Rei Segurança', async () => {
    (prisma.organization.findUnique as jest.Mock).mockResolvedValue({
      id: 'org-rei-id',
    });

    const req: Partial<RequestWithAuth> = {
      user: {
        sub: 'user-1',
        email: 'tesouraria@wamir.mz',
        name: 'Tesouraria',
        isHoldingAdmin: false,
        organizationIds: ['org-wamir-id'],
      },
      headers: {
        'x-organization-id': 'REI_SEGURANCA',
      },
    };

    await expect(guard.canActivate(createMockContext(req))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('deve permitir ao Director Executivo (isHoldingAdmin) alternar para REI_SEGURANCA', async () => {
    (prisma.organization.findUnique as jest.Mock).mockResolvedValue({
      id: 'org-rei-id',
    });

    const req: Partial<RequestWithAuth> = {
      user: {
        sub: 'director-1',
        email: 'director@holding.mz',
        name: 'Director Executivo',
        isHoldingAdmin: true,
        organizationIds: ['org-wamir-id', 'org-rei-id'],
      },
      headers: {
        'x-organization-id': 'REI_SEGURANCA',
      },
    };

    const allowed = await guard.canActivate(createMockContext(req));
    expect(allowed).toBe(true);
    expect(req.organizationId).toBe('org-rei-id');
  });

  it('deve bloquear (403) sessão da Rei Segurança que tente aceder a rotas da Wamir', async () => {
    (prisma.organization.findUnique as jest.Mock).mockResolvedValue({
      id: 'org-rei-id',
      code: 'REI_SEGURANCA',
    });

    const req = {
      url: '/api/wamir/students',
      user: {
        sub: 'director-1',
        email: 'director@holding.mz',
        name: 'Director Executivo',
        isHoldingAdmin: true,
        organizationIds: ['org-wamir-id', 'org-rei-id'],
        activeOrgId: 'org-rei-id',
      },
      headers: {},
    } as Partial<RequestWithAuth>;

    await expect(guard.canActivate(createMockContext(req))).rejects.toThrow(
      ForbiddenException,
    );
  });
});
