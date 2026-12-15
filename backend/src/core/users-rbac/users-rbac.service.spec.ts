import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import { UsersRbacService } from './users-rbac.controller';

describe('UsersRbacService (Apenas Super Admin Único Holding)', () => {
  const prisma = {
    organization: {
      findUnique: jest.fn(),
    },
    userOrganizationRole: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    reiBranch: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
  } as unknown as PrismaService;

  const service = new UsersRbacService(prisma);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('deve impedir qualquer utilizador não-HoldingAdmin (ex.: ADMIN_ESCOLA ou TESOURARIA) de criar utilizadores', async () => {
    await expect(
      service.createForOrganization(
        'org-wamir',
        {
          sub: 'user-admin-escola',
          email: 'admin@wamir.mz',
          name: 'Admin Escola',
          isHoldingAdmin: false,
          organizationIds: ['org-wamir'],
        },
        {
          name: 'Novo Utilizador',
          email: 'novo@wamir.mz',
          password: 'Password123',
          roleCode: 'TESOURARIA',
        },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('deve impedir Super Admin de suspender a própria conta', async () => {
    await expect(
      service.setUserStatus(
        'org-wamir',
        {
          sub: 'director-1',
          email: 'director@holding.mz',
          name: 'Super Admin',
          isHoldingAdmin: true,
          organizationIds: ['org-wamir', 'org-rei'],
        },
        'director-1',
        false,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('deve lançar NotFoundException ao alterar estado de utilizador inexistente', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);

    await expect(
      service.setUserStatus(
        'org-wamir',
        {
          sub: 'director-1',
          email: 'director@holding.mz',
          name: 'Super Admin',
          isHoldingAdmin: true,
          organizationIds: ['org-wamir', 'org-rei'],
        },
        'user-inexistente',
        false,
      ),
    ).rejects.toThrow(NotFoundException);
  });
});
