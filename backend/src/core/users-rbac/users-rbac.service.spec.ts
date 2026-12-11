import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import { UsersRbacService } from './users-rbac.controller';

describe('UsersRbacService (Isolamento e Gestão de Perfis)', () => {
  const prisma = {
    userOrganizationRole: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    reiBranch: {
      findFirst: jest.fn(),
    },
  } as unknown as PrismaService;

  const service = new UsersRbacService(prisma);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('deve impedir utilizador sem perfil administrativo (ex.: TESOURARIA) de criar utilizadores', async () => {
    (prisma.userOrganizationRole.findFirst as jest.Mock).mockResolvedValue(null);

    await expect(
      service.createForOrganization(
        'org-wamir',
        {
          sub: 'user-tesouraria',
          email: 'tesouraria@wamir.mz',
          name: 'Tesouraria',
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

  it('deve impedir alterar estado de utilizador pertencente a outra instituição', async () => {
    (prisma.userOrganizationRole.findFirst as jest.Mock).mockResolvedValue(null);

    await expect(
      service.setUserStatus(
        'org-wamir',
        {
          sub: 'director-1',
          email: 'director@holding.mz',
          name: 'Director',
          isHoldingAdmin: true,
          organizationIds: ['org-wamir', 'org-rei'],
        },
        'user-da-rei',
        false,
      ),
    ).rejects.toThrow(NotFoundException);
  });
});
