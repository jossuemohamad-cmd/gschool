import { OrganizationCode, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  // 1. Instituições da Holding
  const wamir = await prisma.organization.upsert({
    where: { code: OrganizationCode.WAMIR },
    update: { logoUrl: '/logos/wamir-school.png' },
    create: {
      code: OrganizationCode.WAMIR,
      name: 'Wamir International School',
      nuit: '400100201',
      logoUrl: '/logos/wamir-school.png',
    },
  });

  const rei = await prisma.organization.upsert({
    where: { code: OrganizationCode.REI_SEGURANCA },
    update: { logoUrl: '/logos/rei-seguranca.png' },
    create: {
      code: OrganizationCode.REI_SEGURANCA,
      name: 'Rei Segurança Privada, Lda',
      nuit: '400100202',
      logoUrl: '/logos/rei-seguranca.png',
    },
  });

  // 2. Super Admin Único Holding
  await prisma.user.updateMany({
    where: {
      isHoldingAdmin: true,
      email: { not: 'jossuemohamad@gmail.com' },
    },
    data: { isHoldingAdmin: false },
  });

  const superAdminPasswordHash = await bcrypt.hash('Joswil@8464', 12);
  const superAdmin = await prisma.user.upsert({
    where: { email: 'jossuemohamad@gmail.com' },
    update: {
      name: 'Administrador Holding',
      passwordHash: superAdminPasswordHash,
      isHoldingAdmin: true,
      active: true,
    },
    create: {
      name: 'Administrador Holding',
      email: 'jossuemohamad@gmail.com',
      passwordHash: superAdminPasswordHash,
      isHoldingAdmin: true,
      twoFactorEnabled: false,
      active: true,
    },
  });

  for (const org of [wamir, rei]) {
    await prisma.userOrganizationRole.upsert({
      where: {
        userId_organizationId_roleCode: {
          userId: superAdmin.id,
          organizationId: org.id,
          roleCode: 'DIRECTOR_EXECUTIVO',
        },
      },
      update: {},
      create: {
        userId: superAdmin.id,
        organizationId: org.id,
        roleCode: 'DIRECTOR_EXECUTIVO',
      },
    });
  }

  // 3. Utilizador Principal — Wamir International School
  const wamirPasswordHash = await bcrypt.hash('Wamir@2026!', 12);
  const wamirAdmin = await prisma.user.upsert({
    where: { email: 'admin@wamir.mz' },
    update: {
      isHoldingAdmin: false,
      active: true,
    },
    create: {
      name: 'Administração Wamir',
      email: 'admin@wamir.mz',
      passwordHash: wamirPasswordHash,
      isHoldingAdmin: false,
      twoFactorEnabled: false,
      active: true,
    },
  });

  await prisma.userOrganizationRole.upsert({
    where: {
      userId_organizationId_roleCode: {
        userId: wamirAdmin.id,
        organizationId: wamir.id,
        roleCode: 'ADMIN_ESCOLA',
      },
    },
    update: {},
    create: {
      userId: wamirAdmin.id,
      organizationId: wamir.id,
      roleCode: 'ADMIN_ESCOLA',
    },
  });

  // 4. Utilizador Principal — Rei Segurança Privada, Lda
  const reiPasswordHash = await bcrypt.hash('Rei@2026!', 12);
  const reiAdmin = await prisma.user.upsert({
    where: { email: 'admin@reiseguranca.mz' },
    update: {
      isHoldingAdmin: false,
      active: true,
    },
    create: {
      name: 'Direcção Rei Segurança',
      email: 'admin@reiseguranca.mz',
      passwordHash: reiPasswordHash,
      isHoldingAdmin: false,
      twoFactorEnabled: false,
      active: true,
    },
  });

  await prisma.userOrganizationRole.upsert({
    where: {
      userId_organizationId_roleCode: {
        userId: reiAdmin.id,
        organizationId: rei.id,
        roleCode: 'DIRECTOR_EXECUTIVO',
      },
    },
    update: {},
    create: {
      userId: reiAdmin.id,
      organizationId: rei.id,
      roleCode: 'DIRECTOR_EXECUTIVO',
    },
  });

  console.log('Seed limpo concluído:', {
    organizations: [wamir.code, rei.code],
    accounts: [superAdmin.email, wamirAdmin.email, reiAdmin.email],
  });
}

main()
  .catch((error) => {
    console.error('Erro no seed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
