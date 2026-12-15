import { OrganizationCode, Prisma, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { seedDemoData } from './seed-demo';

const prisma = new PrismaClient();

async function main(): Promise<void> {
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
      name: 'Rei Segurança',
      nuit: '400100202',
      logoUrl: '/logos/rei-seguranca.png',
    },
  });

  // Garante que apenas jossuemohamad@gmail.com seja o Super Admin Único Holding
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

  await prisma.userOrganizationRole.upsert({
    where: {
      userId_organizationId_roleCode: {
        userId: superAdmin.id,
        organizationId: wamir.id,
        roleCode: 'DIRECTOR_EXECUTIVO',
      },
    },
    update: {},
    create: {
      userId: superAdmin.id,
      organizationId: wamir.id,
      roleCode: 'DIRECTOR_EXECUTIVO',
    },
  });

  await prisma.userOrganizationRole.upsert({
    where: {
      userId_organizationId_roleCode: {
        userId: superAdmin.id,
        organizationId: rei.id,
        roleCode: 'DIRECTOR_EXECUTIVO',
      },
    },
    update: {},
    create: {
      userId: superAdmin.id,
      organizationId: rei.id,
      roleCode: 'DIRECTOR_EXECUTIVO',
    },
  });

  const passwordHash = await bcrypt.hash('Holding@2026!', 12);

  const director = await prisma.user.upsert({
    where: { email: 'director@holding.mz' },
    update: { isHoldingAdmin: false },
    create: {
      name: 'Director Executivo',
      email: 'director@holding.mz',
      passwordHash,
      isHoldingAdmin: false,
      twoFactorEnabled: false,
      active: true,
    },
  });

  await prisma.userOrganizationRole.upsert({
    where: {
      userId_organizationId_roleCode: {
        userId: director.id,
        organizationId: wamir.id,
        roleCode: 'DIRECTOR_EXECUTIVO',
      },
    },
    update: {},
    create: {
      userId: director.id,
      organizationId: wamir.id,
      roleCode: 'DIRECTOR_EXECUTIVO',
    },
  });

  await prisma.userOrganizationRole.upsert({
    where: {
      userId_organizationId_roleCode: {
        userId: director.id,
        organizationId: rei.id,
        roleCode: 'DIRECTOR_EXECUTIVO',
      },
    },
    update: {},
    create: {
      userId: director.id,
      organizationId: rei.id,
      roleCode: 'DIRECTOR_EXECUTIVO',
    },
  });

  const wamirPasswordHash = await bcrypt.hash('Wamir@2026!', 12);
  const wamirAdmin = await prisma.user.upsert({
    where: { email: 'admin@wamir.mz' },
    update: {},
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

  const reiPasswordHash = await bcrypt.hash('Rei@2026!', 12);
  const reiAdmin = await prisma.user.upsert({
    where: { email: 'admin@reiseguranca.mz' },
    update: {},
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

  const wamirCourses = [
    { name: 'Inglês', monthlyTuitionFee: '1550.00' },
    { name: 'Informática', monthlyTuitionFee: '1550.00' },
    { name: 'Contabilidade Básica com Recursos Humanos', monthlyTuitionFee: '1550.00' },
    { name: 'Higiene, Segurança e Meio Ambiente no Trabalho (HSMAT)', monthlyTuitionFee: '1550.00' },
    { name: 'Recepção, Mesa e Bar', monthlyTuitionFee: '1550.00' },
    { name: 'Eletricidade Instaladora', monthlyTuitionFee: '2000.00' },
    { name: 'Refrigeração e Climatização', monthlyTuitionFee: '2500.00' },
    { name: 'Culinária Geral', monthlyTuitionFee: '2500.00' },
  ];

  for (const course of wamirCourses) {
    const savedCourse = await prisma.wamirCourse.upsert({
      where: {
        organizationId_name: {
          organizationId: wamir.id,
          name: course.name,
        },
      },
      update: {},
      create: {
        organizationId: wamir.id,
        name: course.name,
        monthlyTuitionFee: new Prisma.Decimal(course.monthlyTuitionFee),
      },
    });

    const classExists = await prisma.wamirClass.findFirst({
      where: {
        organizationId: wamir.id,
        courseId: savedCourse.id,
        academicYear: 2026,
      },
    });

    if (!classExists) {
      await prisma.wamirClass.create({
        data: {
          organizationId: wamir.id,
          courseId: savedCourse.id,
          name: 'Turma A',
          shift: 'Manhã',
          academicYear: 2026,
          monthlyTuitionFee: savedCourse.monthlyTuitionFee,
        },
      });
    }
  }

  await seedDemoData(prisma);

  console.log('Seed concluído:', {
    wamir: wamir.code,
    rei: rei.code,
    superAdmin: superAdmin.email,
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
