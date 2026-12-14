import {
  AlertType,
  OrganizationCode,
  Prisma,
  PrismaClient,
  ReiAssetCategory,
  ReiAssetCondition,
  ReiAttendanceStatus,
  ReiContractStatus,
  ReiEmployeeRoleHierarchy,
  ReiEmployeeStatus,
  ReiFinanceStatus,
  ReiFinanceType,
  ReiIncidentSeverity,
  ReiPayrollStatus,
  ReiPostOperationalStatus,
  ReiSecurityType,
  ReiShift,
  ReiTenderPlatform,
  ReiTenderStatus,
  WamirCashRegisterStatus,
  WamirDocumentType,
  WamirStudentStatus,
  WamirTransactionCategory,
  WamirTransactionType,
  WamirTuitionStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

export async function seedDemoData(prisma: PrismaClient): Promise<void> {
  const wamir = await prisma.organization.findUnique({
    where: { code: OrganizationCode.WAMIR },
  });
  const rei = await prisma.organization.findUnique({
    where: { code: OrganizationCode.REI_SEGURANCA },
  });

  if (!wamir || !rei) {
    return;
  }

  await seedWamirDemo(prisma, wamir.id);
  await seedReiDemo(prisma, rei.id);
}

async function seedWamirDemo(prisma: PrismaClient, orgId: string): Promise<void> {
  // Utilizadores adicionais da Wamir
  const wamirPass = await bcrypt.hash('Wamir@2026!', 10);
  const extraUsers = [
    { name: 'Carla Mabunda (Tesouraria)', email: 'tesouraria@wamir.mz', roleCode: 'TESOURARIA' },
    { name: 'Prof. Ernesto Zita (Director)', email: 'director@wamir.mz', roleCode: 'DIRECTOR_ESCOLA' },
  ];
  for (const u of extraUsers) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { passwordHash: wamirPass, active: true },
      create: {
        name: u.name,
        email: u.email,
        passwordHash: wamirPass,
        isHoldingAdmin: false,
        twoFactorEnabled: false,
        active: true,
      },
    });
    await prisma.userOrganizationRole.upsert({
      where: {
        userId_organizationId_roleCode: {
          userId: user.id,
          organizationId: orgId,
          roleCode: u.roleCode,
        },
      },
      update: {},
      create: { userId: user.id, organizationId: orgId, roleCode: u.roleCode },
    });
  }

  // Verificar se já existem dados demo suficientes na Wamir
  const existingStudents = await prisma.wamirStudent.count({ where: { organizationId: orgId } });
  if (existingStudents >= 10) {
    return;
  }

  const courses = await prisma.wamirCourse.findMany({
    where: { organizationId: orgId },
    orderBy: { name: 'asc' },
  });
  if (courses.length === 0) return;

  // Garantir Turma B (Tarde) nos primeiros 4 cursos para demonstrar múltiplas turmas por curso
  for (const course of courses.slice(0, 4)) {
    const turmaB = await prisma.wamirClass.findFirst({
      where: { organizationId: orgId, courseId: course.id, name: 'Turma B', academicYear: 2026 },
    });
    if (!turmaB) {
      await prisma.wamirClass.create({
        data: {
          organizationId: orgId,
          courseId: course.id,
          name: 'Turma B',
          shift: 'Tarde',
          academicYear: 2026,
          monthlyTuitionFee: course.monthlyTuitionFee,
        },
      });
    }
  }

  const classes = await prisma.wamirClass.findMany({
    where: { organizationId: orgId },
    include: { course: true },
    orderBy: [{ course: { name: 'asc' } }, { name: 'asc' }],
  });
  if (classes.length === 0) return;

  const adminUser = await prisma.user.findUnique({ where: { email: 'admin@wamir.mz' } });
  const operatorId = adminUser?.id ?? 'system';

  // Criar 2 caixas fechados para histórico + garantir 1 caixa aberto
  const existingRegisters = await prisma.wamirCashRegister.count({ where: { organizationId: orgId } });
  if (existingRegisters < 2) {
    await prisma.wamirCashRegister.createMany({
      data: [
        {
          organizationId: orgId,
          openedBy: operatorId,
          closedBy: operatorId,
          openedAt: new Date('2026-11-28T07:30:00.000Z'),
          closedAt: new Date('2026-11-28T16:45:00.000Z'),
          openingBalance: new Prisma.Decimal('3000.00'),
          closingBalance: new Prisma.Decimal('14850.00'),
          status: WamirCashRegisterStatus.CLOSED,
        },
        {
          organizationId: orgId,
          openedBy: operatorId,
          closedBy: operatorId,
          openedAt: new Date('2026-12-05T07:30:00.000Z'),
          closedAt: new Date('2026-12-05T16:30:00.000Z'),
          openingBalance: new Prisma.Decimal('4000.00'),
          closingBalance: new Prisma.Decimal('18200.00'),
          status: WamirCashRegisterStatus.CLOSED,
        },
      ],
    });
  }

  let openRegister = await prisma.wamirCashRegister.findFirst({
    where: { organizationId: orgId, status: WamirCashRegisterStatus.OPEN },
  });
  if (!openRegister) {
    openRegister = await prisma.wamirCashRegister.create({
      data: {
        organizationId: orgId,
        openedBy: operatorId,
        openingBalance: new Prisma.Decimal('5000.00'),
        status: WamirCashRegisterStatus.OPEN,
      },
    });
  }

  const demoStudents = [
    { code: 'WAM-0001', name: 'Ana Mucavel', dob: '2006-05-10', docType: WamirDocumentType.BI, docNum: '110100112233A', guardian: 'Carlos Mucavel', phone: '84 111 2233', email: 'carlos.mucavel@email.mz', paidEnroll: true },
    { code: 'WAM-0002', name: 'Paulo Sitoe', dob: '2005-08-22', docType: WamirDocumentType.BI, docNum: '110100445566B', guardian: 'Maria Sitoe', phone: '84 444 5566', email: 'maria.sitoe@email.mz', paidEnroll: true },
    { code: 'WAM-0003', name: 'Dércio Macuácua', dob: '2004-03-14', docType: WamirDocumentType.BI, docNum: '080100998877C', guardian: 'Carlos Mucavel', phone: '84 111 2233', email: 'carlos.mucavel@email.mz', paidEnroll: true },
    { code: 'WAM-0004', name: 'Fátima Cossa', dob: '2007-11-02', docType: WamirDocumentType.CEDULA, docNum: 'CED-2026-004', guardian: 'Alberto Cossa', phone: '82 330 4411', email: 'alberto.cossa@email.mz', paidEnroll: true },
    { code: 'WAM-0005', name: 'Hélder Nhantumbo', dob: '2003-07-19', docType: WamirDocumentType.BI, docNum: '080200334455D', guardian: 'Rosa Nhantumbo', phone: '84 778 9900', email: null, paidEnroll: true },
    { code: 'WAM-0006', name: 'Beatriz Mabjaia', dob: '2006-01-25', docType: WamirDocumentType.BI, docNum: '080100556677E', guardian: 'Joaquim Mabjaia', phone: '87 600 1234', email: 'jmabjaia@email.mz', paidEnroll: true },
    { code: 'WAM-0007', name: 'Stélio Chissano', dob: '2004-09-30', docType: WamirDocumentType.BI, docNum: '110200778899F', guardian: 'Helena Chissano', phone: '84 512 3490', email: null, paidEnroll: true },
    { code: 'WAM-0008', name: 'Nélia Matsinhe', dob: '2005-12-08', docType: WamirDocumentType.BI, docNum: '080100221144G', guardian: 'Alberto Cossa', phone: '82 330 4411', email: 'alberto.cossa@email.mz', paidEnroll: true },
    { code: 'WAM-0009', name: 'Ivandro Mondlane', dob: '2003-04-17', docType: WamirDocumentType.BI, docNum: '080300665544H', guardian: 'Sérgio Mondlane', phone: '84 901 2233', email: 'sergio.m@email.mz', paidEnroll: true },
    { code: 'WAM-0010', name: 'Célia Zandamela', dob: '2006-06-11', docType: WamirDocumentType.CEDULA, docNum: 'CED-2026-010', guardian: 'Amélia Zandamela', phone: '86 445 6677', email: null, paidEnroll: true },
    { code: 'WAM-0011', name: 'Kélvio Guibunda', dob: '2004-10-05', docType: WamirDocumentType.BI, docNum: '080100889900J', guardian: 'Domingos Guibunda', phone: '84 332 1199', email: null, paidEnroll: false },
    { code: 'WAM-0012', name: 'Lurdes Manhiça', dob: '2005-02-28', docType: WamirDocumentType.BI, docNum: '110100667788K', guardian: 'Teresa Manhiça', phone: '84 889 0011', email: 'teresa.m@email.mz', paidEnroll: true },
  ];

  const methods = ['Numerário', 'M-Pesa', 'e-Mola', 'Transferência Bancária', 'POS / Cartão'];
  let txCounter = await prisma.wamirTransaction.count({ where: { organizationId: orgId } });
  const nextReceipt = (): string => {
    txCounter += 1;
    return `REC-WAM-${String(txCounter).padStart(5, '0')}`;
  };

  for (let i = 0; i < demoStudents.length; i++) {
    const s = demoStudents[i];
    const cls = classes[i % classes.length];

    const student = await prisma.wamirStudent.upsert({
      where: { organizationId_studentCode: { organizationId: orgId, studentCode: s.code } },
      update: {},
      create: {
        organizationId: orgId,
        studentCode: s.code,
        fullName: s.name,
        birthDate: new Date(s.dob),
        idDocumentType: s.docType,
        idDocumentNumber: s.docNum,
        idDocumentUrl: '/logos/wamir-school.png',
        photoUrl: '/logos/wamir-school.png',
        guardianName: s.guardian,
        guardianPhone: s.phone,
        guardianEmail: s.email,
        classId: cls.id,
        enrollmentFeePaid: s.paidEnroll,
        status: WamirStudentStatus.ACTIVE,
      },
    });

    // Transacção de inscrição se ainda não existir
    if (s.paidEnroll) {
      const hasEnrollTx = await prisma.wamirTransaction.findFirst({
        where: { organizationId: orgId, studentId: student.id, category: WamirTransactionCategory.INSCRICAO },
      });
      if (!hasEnrollTx) {
        await prisma.wamirTransaction.create({
          data: {
            organizationId: orgId,
            cashRegisterId: openRegister.id,
            studentId: student.id,
            type: WamirTransactionType.INCOME,
            category: WamirTransactionCategory.INSCRICAO,
            amount: new Prisma.Decimal('250.00'),
            paymentMethod: methods[i % methods.length],
            description: `Taxa de inscrição — ${student.fullName} (${student.studentCode})`,
            receiptNumber: nextReceipt(),
          },
        });
      }
    }

    // Gerar propinas de 2026-10, 2026-11 e 2026-12 com variedade realista de estados
    const months = [
      { month: '2026-10', due: '2026-10-10', status: WamirTuitionStatus.PAID },
      {
        month: '2026-11',
        due: '2026-11-10',
        status: i >= 9 ? WamirTuitionStatus.OVERDUE : WamirTuitionStatus.PAID,
      },
      {
        month: '2026-12',
        due: '2026-12-10',
        status:
          i < 6
            ? WamirTuitionStatus.PAID
            : i < 9
              ? WamirTuitionStatus.PENDING
              : i === 9
                ? WamirTuitionStatus.EXEMPT
                : WamirTuitionStatus.OVERDUE,
      },
    ];

    for (const m of months) {
      const existingTuition = await prisma.wamirTuition.findUnique({
        where: {
          organizationId_studentId_referenceMonth: {
            organizationId: orgId,
            studentId: student.id,
            referenceMonth: m.month,
          },
        },
      });
      if (existingTuition) continue;

      let invoiceId: string | null = null;
      if (m.status === WamirTuitionStatus.PAID) {
        const tx = await prisma.wamirTransaction.create({
          data: {
            organizationId: orgId,
            cashRegisterId: openRegister.id,
            studentId: student.id,
            type: WamirTransactionType.INCOME,
            category: WamirTransactionCategory.PROPINA,
            amount: cls.monthlyTuitionFee,
            paymentMethod: methods[(i + 1) % methods.length],
            description: `Propina ${m.month} — ${student.fullName} (${student.studentCode})`,
            receiptNumber: nextReceipt(),
          },
        });
        invoiceId = tx.id;
      }

      const createdTuition = await prisma.wamirTuition.create({
        data: {
          organizationId: orgId,
          studentId: student.id,
          referenceMonth: m.month,
          amount: cls.monthlyTuitionFee,
          dueDate: new Date(m.due),
          paidDate: m.status === WamirTuitionStatus.PAID ? new Date(m.due) : null,
          status: m.status,
          invoiceId,
        },
      });

      if (m.status === WamirTuitionStatus.OVERDUE) {
        const existingAlert = await prisma.alert.findFirst({
          where: { organizationId: orgId, type: AlertType.TUITION_OVERDUE, referenceId: createdTuition.id },
        });
        if (!existingAlert) {
          await prisma.alert.create({
            data: {
              organizationId: orgId,
              type: AlertType.TUITION_OVERDUE,
              referenceId: createdTuition.id,
              message: `Propina em atraso (${m.month}): ${student.fullName} (${student.studentCode})`,
              dueDate: new Date(m.due),
            },
          });
        }
      }
    }
  }

  // Despesas escolares variadas
  const demoExpenses = [
    { category: WamirTransactionCategory.MATERIAL, amount: '1250.00', method: 'Numerário', desc: 'Compra de resmas de papel A4, tinteiros e marcadores' },
    { category: WamirTransactionCategory.OUTROS, amount: '3400.00', method: 'Transferência Bancária', desc: 'Pagamento de energia eléctrica (EDM) e água — Dezembro' },
    { category: WamirTransactionCategory.MATERIAL, amount: '2100.00', method: 'M-Pesa', desc: 'Manutenção dos computadores da sala de Informática' },
    { category: WamirTransactionCategory.OUTROS, amount: '1800.00', method: 'Transferência Bancária', desc: 'Serviço de internet fibra óptica institucional' },
  ];
  for (const exp of demoExpenses) {
    const exists = await prisma.wamirTransaction.findFirst({
      where: { organizationId: orgId, description: exp.desc },
    });
    if (!exists) {
      await prisma.wamirTransaction.create({
        data: {
          organizationId: orgId,
          cashRegisterId: openRegister.id,
          type: WamirTransactionType.EXPENSE,
          category: exp.category,
          amount: new Prisma.Decimal(exp.amount),
          paymentMethod: exp.method,
          description: exp.desc,
          receiptNumber: nextReceipt(),
        },
      });
    }
  }
}

async function seedReiDemo(prisma: PrismaClient, orgId: string): Promise<void> {
  // Utilizadores adicionais da Rei Segurança
  const reiPass = await bcrypt.hash('Rei@2026!', 10);
  const extraUsers = [
    { name: 'Armando Chongo (Operações)', email: 'operacoes@reiseguranca.mz', roleCode: 'DIR_OPERACIONAL' },
    { name: 'Sónia Langa (Financeiro)', email: 'financeiro@reiseguranca.mz', roleCode: 'DIR_FINANCEIRA' },
  ];
  for (const u of extraUsers) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { passwordHash: reiPass, active: true },
      create: {
        name: u.name,
        email: u.email,
        passwordHash: reiPass,
        isHoldingAdmin: false,
        twoFactorEnabled: false,
        active: true,
      },
    });
    await prisma.userOrganizationRole.upsert({
      where: {
        userId_organizationId_roleCode: {
          userId: user.id,
          organizationId: orgId,
          roleCode: u.roleCode,
        },
      },
      update: {},
      create: { userId: user.id, organizationId: orgId, roleCode: u.roleCode },
    });
  }

  const existingBranches = await prisma.reiBranch.count({ where: { organizationId: orgId } });
  if (existingBranches >= 3) {
    return;
  }

  // 4 Delegações Provinciais
  const branchDefs = [
    { name: 'Delegação Maputo Sede', province: 'Maputo', address: 'Av. 24 de Julho, n.º 120', phone: '84 100 2000' },
    { name: 'Delegação Vilankulo', province: 'Inhambane', address: 'Av. Eduardo Mondlane, Vilankulo', phone: '84 200 3000' },
    { name: 'Delegação Beira', province: 'Sofala', address: 'Rua Major Serpa Pinto, Beira', phone: '84 300 4000' },
    { name: 'Delegação Nampula', province: 'Nampula', address: 'Av. do Trabalho, Nampula', phone: '84 400 5000' },
  ];
  const branches = [];
  for (const b of branchDefs) {
    let existing = await prisma.reiBranch.findFirst({ where: { organizationId: orgId, name: b.name } });
    if (!existing) {
      existing = await prisma.reiBranch.create({ data: { organizationId: orgId, ...b } });
    }
    branches.push(existing);
  }

  // 10 Funcionários (RS-0001 .. RS-0010)
  const empDefs = [
    { code: 'RS-0001', name: 'Carlos Tembe', role: ReiEmployeeRoleHierarchy.SUPERVISOR, bi: '110100654321B', biExp: '2028-10-15', nuit: '100200301', phone: '84 555 6677', addr: 'Polana, Maputo', salary: '22000.00', bIdx: 0, start: '2024-06-01', end: null, status: ReiEmployeeStatus.ACTIVO },
    { code: 'RS-0002', name: 'Mateus Bila', role: ReiEmployeeRoleHierarchy.SUPERVISOR, bi: '080100778899C', biExp: '2027-08-20', nuit: '100200302', phone: '84 610 2233', addr: 'Bairro Central, Vilankulo', salary: '20000.00', bIdx: 1, start: '2025-01-15', end: null, status: ReiEmployeeStatus.ACTIVO },
    { code: 'RS-0003', name: 'João Sitoe', role: ReiEmployeeRoleHierarchy.CHEFE_POSTO, bi: '110100123456A', biExp: '2027-01-05', nuit: '100200303', phone: '84 222 3344', addr: 'Bairro Central, Maputo', salary: '14500.00', bIdx: 0, start: '2025-02-10', end: '2027-01-08', status: ReiEmployeeStatus.ACTIVO },
    { code: 'RS-0004', name: 'Elias Macamo', role: ReiEmployeeRoleHierarchy.VIGILANTE, bi: '110100998811D', biExp: '2028-05-12', nuit: '100200304', phone: '84 311 4455', addr: 'Matola Rio, Maputo', salary: '10500.00', bIdx: 0, start: '2025-03-01', end: null, status: ReiEmployeeStatus.ACTIVO },
    { code: 'RS-0005', name: 'Sérgio Machava', role: ReiEmployeeRoleHierarchy.VIGILANTE, bi: '110100443322E', biExp: '2028-11-30', nuit: '100200305', phone: '82 400 5566', addr: 'Zimpeto, Maputo', salary: '10500.00', bIdx: 0, start: '2025-04-01', end: null, status: ReiEmployeeStatus.ACTIVO },
    { code: 'RS-0006', name: 'Fernando Guambe', role: ReiEmployeeRoleHierarchy.VIGILANTE, bi: '080200554433F', biExp: '2027-09-10', nuit: '100200306', phone: '84 712 8899', addr: 'Vilankulo Sede', salary: '10000.00', bIdx: 1, start: '2025-05-01', end: null, status: ReiEmployeeStatus.ACTIVO },
    { code: 'RS-0007', name: 'Manuel Nhamussua', role: ReiEmployeeRoleHierarchy.CHEFE_POSTO, bi: '070100332211G', biExp: '2028-03-18', nuit: '100200307', phone: '84 820 1122', addr: 'Ponta Gêa, Beira', salary: '14000.00', bIdx: 2, start: '2025-01-20', end: null, status: ReiEmployeeStatus.ACTIVO },
    { code: 'RS-0008', name: 'António Muando', role: ReiEmployeeRoleHierarchy.VIGILANTE, bi: '070100990011H', biExp: '2026-12-28', nuit: '100200308', phone: '84 933 2211', addr: 'Manga, Beira', salary: '10000.00', bIdx: 2, start: '2025-06-15', end: null, status: ReiEmployeeStatus.ACTIVO },
    { code: 'RS-0009', name: 'Isidro Nacuaia', role: ReiEmployeeRoleHierarchy.VIGILANTE, bi: '030100112299J', biExp: '2029-01-10', nuit: '100200309', phone: '84 744 3322', addr: 'Muatala, Nampula', salary: '9800.00', bIdx: 3, start: '2025-08-01', end: null, status: ReiEmployeeStatus.FERIAS },
    { code: 'RS-0010', name: 'Gilda Massingue', role: ReiEmployeeRoleHierarchy.ADMIN, bi: '110100556611K', biExp: '2028-07-22', nuit: '100200310', phone: '84 501 9988', addr: 'Alto Maé, Maputo', salary: '26000.00', bIdx: 0, start: '2024-02-01', end: null, status: ReiEmployeeStatus.ACTIVO },
  ];

  const employees = [];
  for (const e of empDefs) {
    const emp = await prisma.reiEmployee.upsert({
      where: { employeeCode: e.code },
      update: {},
      create: {
        organizationId: orgId,
        employeeCode: e.code,
        fullName: e.name,
        photoUrl: '/logos/rei-seguranca.png',
        biNumber: e.bi,
        biExpiryDate: new Date(e.biExp),
        nuit: e.nuit,
        phone: e.phone,
        address: e.addr,
        roleHierarchy: e.role,
        baseSalary: new Prisma.Decimal(e.salary),
        branchId: branches[e.bIdx].id,
        contractStart: new Date(e.start),
        contractEnd: e.end ? new Date(e.end) : null,
        status: e.status,
      },
    });
    employees.push(emp);
  }

  // 4 Clientes
  const clientDefs = [
    { name: 'Banco Comercial de Moçambique (BCM)', nuit: '400555666', contact: 'Dr. António Mondlane', phone: '84 300 4000', email: 'seguranca@bcm.co.mz', addr: 'Av. Samora Machel, Maputo' },
    { name: 'Hotel Baía de Vilankulo Resort', nuit: '400777888', contact: 'Sra. Isabel Ferreira', phone: '84 510 7788', email: 'direccao@baiavilankulo.co.mz', addr: 'Marginal de Vilankulo, Inhambane' },
    { name: 'Terminal Logístico da Beira, S.A.', nuit: '400999111', contact: 'Eng. Rui Nogueira', phone: '84 620 9900', email: 'operacoes@tlbeira.co.mz', addr: 'Zona Portuária, Beira' },
    { name: 'Supermercados Kanimambo, Lda', nuit: '400222333', contact: 'Sr. Jafar Sulemane', phone: '82 700 1122', email: 'admin@kanimambo.co.mz', addr: 'Av. Julius Nyerere, Maputo' },
  ];
  const clients = [];
  for (const c of clientDefs) {
    let cl = await prisma.reiClient.findFirst({ where: { organizationId: orgId, nuit: c.nuit } });
    if (!cl) {
      cl = await prisma.reiClient.create({
        data: {
          organizationId: orgId,
          name: c.name,
          nuit: c.nuit,
          contactPerson: c.contact,
          phone: c.phone,
          email: c.email,
          address: c.addr,
        },
      });
    }
    clients.push(cl);
  }

  // 4 Contratos
  const contractDefs = [
    { ref: 'CTR-2026-001', cIdx: 0, monthly: '145000.00', global: '1740000.00', posts: 2, guards: 8, type: ReiSecurityType.ARMADA, start: '2026-01-01', end: '2027-01-05', status: ReiContractStatus.ACTIVO },
    { ref: 'CTR-2026-002', cIdx: 1, monthly: '78000.00', global: '936000.00', posts: 1, guards: 4, type: ReiSecurityType.NAO_ARMADA, start: '2026-03-01', end: '2027-02-28', status: ReiContractStatus.ACTIVO },
    { ref: 'CTR-2026-003', cIdx: 2, monthly: '185000.00', global: '2220000.00', posts: 2, guards: 10, type: ReiSecurityType.MISTA, start: '2026-02-01', end: '2027-01-31', status: ReiContractStatus.ACTIVO },
    { ref: 'CTR-2026-004', cIdx: 3, monthly: '62000.00', global: '744000.00', posts: 1, guards: 4, type: ReiSecurityType.NAO_ARMADA, start: '2026-01-15', end: '2026-12-30', status: ReiContractStatus.EM_RENOVACAO },
  ];
  const contracts = [];
  for (const ct of contractDefs) {
    const saved = await prisma.reiContract.upsert({
      where: { organizationId_referenceCode: { organizationId: orgId, referenceCode: ct.ref } },
      update: {},
      create: {
        organizationId: orgId,
        clientId: clients[ct.cIdx].id,
        referenceCode: ct.ref,
        monthlyValue: new Prisma.Decimal(ct.monthly),
        globalValue: new Prisma.Decimal(ct.global),
        postsCount: ct.posts,
        guardsCount: ct.guards,
        securityType: ct.type,
        startDate: new Date(ct.start),
        endDate: new Date(ct.end),
        status: ct.status,
      },
    });
    contracts.push(saved);
  }

  // 5 Postos de Segurança
  const postDefs = [
    { name: 'Agência Central BCM Maputo', ctIdx: 0, bIdx: 0, supIdx: 0, prov: 'Maputo', dist: 'KaMpfumo', addr: 'Av. Samora Machel, 45', guards: 4, armed: true },
    { name: 'Cofre & Tesouraria BCM', ctIdx: 0, bIdx: 0, supIdx: 0, prov: 'Maputo', dist: 'KaMpfumo', addr: 'Rua da Imprensa, 18', guards: 4, armed: true },
    { name: 'Portaria Principal Hotel Baía', ctIdx: 1, bIdx: 1, supIdx: 1, prov: 'Inhambane', dist: 'Vilankulo', addr: 'Marginal de Vilankulo', guards: 4, armed: false },
    { name: 'Portão Sul Terminal Beira', ctIdx: 2, bIdx: 2, supIdx: 0, prov: 'Sofala', dist: 'Beira', addr: 'Porto da Beira — Cais 4', guards: 6, armed: true },
    { name: 'Loja Kanimambo Polana', ctIdx: 3, bIdx: 0, supIdx: 0, prov: 'Maputo', dist: 'KaMpfumo', addr: 'Av. Julius Nyerere, 310', guards: 4, armed: false },
  ];
  const posts = [];
  for (const p of postDefs) {
    let existing = await prisma.reiSecurityPost.findFirst({ where: { organizationId: orgId, name: p.name } });
    if (!existing) {
      existing = await prisma.reiSecurityPost.create({
        data: {
          organizationId: orgId,
          contractId: contracts[p.ctIdx].id,
          branchId: branches[p.bIdx].id,
          name: p.name,
          locationAddress: p.addr,
          province: p.prov,
          district: p.dist,
          requiredGuards: p.guards,
          shiftsConfig: { diurno: true, nocturno: true },
          isArmed: p.armed,
          supervisorId: employees[p.supIdx].id,
          operationalStatus: ReiPostOperationalStatus.ACTIVO,
        },
      });
    }
    posts.push(existing);
  }

  // Presenças e Substituições
  const attendanceData = [
    { pIdx: 0, eIdx: 2, date: '2026-12-12', shift: ReiShift.DIURNO, status: ReiAttendanceStatus.PRESENT, subIdx: null },
    { pIdx: 0, eIdx: 3, date: '2026-12-12', shift: ReiShift.NOCTURNO, status: ReiAttendanceStatus.PRESENT, subIdx: null },
    { pIdx: 1, eIdx: 4, date: '2026-12-12', shift: ReiShift.DIURNO, status: ReiAttendanceStatus.SUBSTITUTED, subIdx: 3 },
    { pIdx: 2, eIdx: 5, date: '2026-12-13', shift: ReiShift.DIURNO, status: ReiAttendanceStatus.PRESENT, subIdx: null },
    { pIdx: 3, eIdx: 6, date: '2026-12-13', shift: ReiShift.DIURNO, status: ReiAttendanceStatus.PRESENT, subIdx: null },
    { pIdx: 3, eIdx: 7, date: '2026-12-13', shift: ReiShift.NOCTURNO, status: ReiAttendanceStatus.ABSENT, subIdx: null },
  ];
  for (const a of attendanceData) {
    await prisma.reiScheduleAttendance.create({
      data: {
        organizationId: orgId,
        postId: posts[a.pIdx].id,
        employeeId: employees[a.eIdx].id,
        date: new Date(a.date),
        shift: a.shift,
        status: a.status,
        substituteEmployeeId: a.subIdx !== null ? employees[a.subIdx].id : null,
      },
    });
  }

  // Visitas de Supervisão
  await prisma.reiSupervisionVisit.createMany({
    data: [
      {
        organizationId: orgId,
        postId: posts[0].id,
        supervisorId: employees[0].id,
        visitDate: new Date('2026-12-10T09:30:00.000Z'),
        notes: 'Posto em total conformidade. Vigilantes fardados, livro de ocorrências actualizado e rádios operacionais.',
        photosUrls: ['/logos/rei-seguranca.png'],
      },
      {
        organizationId: orgId,
        postId: posts[2].id,
        supervisorId: employees[1].id,
        visitDate: new Date('2026-12-11T14:15:00.000Z'),
        notes: 'Inspecção diurna em Vilankulo. Recomendado reforço de iluminação na guarita traseira.',
        photosUrls: ['/logos/rei-seguranca.png'],
      },
      {
        organizationId: orgId,
        postId: posts[3].id,
        supervisorId: employees[0].id,
        visitDate: new Date('2026-12-12T21:00:00.000Z'),
        notes: 'Ronda nocturna no Portão Sul. Conferência de armamento e controlo de viaturas pesadas sem anomalias.',
        photosUrls: ['/logos/rei-seguranca.png'],
      },
    ],
  });

  // Ocorrências
  await prisma.reiIncident.createMany({
    data: [
      {
        organizationId: orgId,
        postId: posts[3].id,
        occurredAt: new Date('2026-12-08T23:40:00.000Z'),
        description: 'Tentativa de entrada não autorizada pelo muro lateral durante o turno nocturno.',
        severity: ReiIncidentSeverity.ALTA,
        correctiveActions: 'Indivíduo interceptado e entregue à PRM. Reforçada patrulha perimetral a cada 30 minutos.',
        reportedBy: 'Manuel Nhamussua (RS-0007)',
      },
      {
        organizationId: orgId,
        postId: posts[4].id,
        occurredAt: new Date('2026-12-11T16:20:00.000Z'),
        description: 'Avaria na cancela electrónica do parque de estacionamento de clientes.',
        severity: ReiIncidentSeverity.MEDIA,
        correctiveActions: 'Controlo manual activado pelos vigilantes e técnico do cliente accionado.',
        reportedBy: 'Elias Macamo (RS-0004)',
      },
    ],
  });

  // Património (Viaturas, Equipamentos, Uniformes)
  const assetDefs = [
    { code: 'VIA-001', cat: ReiAssetCategory.VIATURA, desc: 'Toyota Hilux 4x4 Patrulha — Matrícula AIE-412-MP', bIdx: 0, eIdx: 0, pIdx: null, cond: ReiAssetCondition.BOM },
    { code: 'VIA-002', cat: ReiAssetCategory.VIATURA, desc: 'Nissan NP300 Supervisão — Matrícula AIB-890-IB', bIdx: 1, eIdx: 1, pIdx: null, cond: ReiAssetCondition.BOM },
    { code: 'EQP-001', cat: ReiAssetCategory.EQUIPAMENTO, desc: 'Conjunto 4 Rádios Motorola VHF', bIdx: 0, eIdx: null, pIdx: 0, cond: ReiAssetCondition.BOM },
    { code: 'EQP-002', cat: ReiAssetCategory.EQUIPAMENTO, desc: 'Espingarda Caçadeira Calibre 12 (Licenciada)', bIdx: 0, eIdx: 2, pIdx: 1, cond: ReiAssetCondition.BOM },
    { code: 'UNI-001', cat: ReiAssetCategory.UNIFORME, desc: 'Kit Fardamento Completo + Botas Tácticas', bIdx: 0, eIdx: 3, pIdx: 0, cond: ReiAssetCondition.BOM },
    { code: 'UNI-002', cat: ReiAssetCategory.UNIFORME, desc: 'Kit Fardamento Completo + Colete Reflector', bIdx: 2, eIdx: 6, pIdx: 3, cond: ReiAssetCondition.RAZOAVEL },
  ];
  for (const a of assetDefs) {
    await prisma.reiAsset.upsert({
      where: { organizationId_code: { organizationId: orgId, code: a.code } },
      update: {},
      create: {
        organizationId: orgId,
        category: a.cat,
        code: a.code,
        description: a.desc,
        branchId: branches[a.bIdx].id,
        assignedEmployeeId: a.eIdx !== null ? employees[a.eIdx].id : null,
        assignedPostId: a.pIdx !== null ? posts[a.pIdx].id : null,
        condition: a.cond,
      },
    });
  }

  // Concursos (UFSA e Fora UFSA)
  await prisma.reiTender.createMany({
    data: [
      {
        organizationId: orgId,
        title: 'Prestação de Serviços de Segurança — Ministério das Finanças',
        entityName: 'Ministério das Finanças',
        platform: ReiTenderPlatform.UFSA,
        submissionDeadline: new Date('2027-01-25'),
        estimatedValue: new Prisma.Decimal('3600000.00'),
        status: ReiTenderStatus.EM_PREPARACAO,
      },
      {
        organizationId: orgId,
        title: 'Segurança Física e Electrónica — Campus Universitário',
        entityName: 'Universidade Eduardo Mondlane',
        platform: ReiTenderPlatform.UFSA,
        submissionDeadline: new Date('2027-01-10'),
        estimatedValue: new Prisma.Decimal('2450000.00'),
        status: ReiTenderStatus.SUBMETIDO,
      },
      {
        organizationId: orgId,
        title: 'Vigilância Armada — Condomínio Costa do Sol',
        entityName: 'Associação de Moradores Costa do Sol',
        platform: ReiTenderPlatform.FORA_UFSA,
        submissionDeadline: new Date('2026-12-28'),
        estimatedValue: new Prisma.Decimal('1380000.00'),
        status: ReiTenderStatus.EM_AVALIACAO,
      },
      {
        organizationId: orgId,
        title: 'Segurança Portuária e Controlo de Acessos 2026',
        entityName: 'Terminal Logístico da Beira, S.A.',
        platform: ReiTenderPlatform.FORA_UFSA,
        submissionDeadline: new Date('2026-01-20'),
        estimatedValue: new Prisma.Decimal('2220000.00'),
        status: ReiTenderStatus.GANHO,
      },
    ],
  });

  // Financeiro & IVA (Receitas Pagas, Pendentes, Em Atraso + Despesas)
  const invoiceDefs = [
    { num: 'FAC-RS-00001', ctIdx: 0, bIdx: 0, type: ReiFinanceType.REVENUE, cat: 'Mensalidade Segurança', desc: 'Factura Dezembro 2026 — BCM', amount: '145000.00', vat: '23200.00', due: '2026-12-10', paid: '2026-12-08', status: ReiFinanceStatus.PAID },
    { num: 'FAC-RS-00002', ctIdx: 1, bIdx: 1, type: ReiFinanceType.REVENUE, cat: 'Mensalidade Segurança', desc: 'Factura Dezembro 2026 — Hotel Baía Vilankulo', amount: '78000.00', vat: '12480.00', due: '2026-12-12', paid: '2026-12-11', status: ReiFinanceStatus.PAID },
    { num: 'FAC-RS-00003', ctIdx: 2, bIdx: 2, type: ReiFinanceType.REVENUE, cat: 'Mensalidade Segurança', desc: 'Factura Dezembro 2026 — Terminal Beira', amount: '185000.00', vat: '29600.00', due: '2026-12-20', paid: null, status: ReiFinanceStatus.PENDING },
    { num: 'FAC-RS-00004', ctIdx: 3, bIdx: 0, type: ReiFinanceType.REVENUE, cat: 'Mensalidade Segurança', desc: 'Factura Novembro 2026 — Kanimambo (Em atraso)', amount: '62000.00', vat: '9920.00', due: '2026-11-25', paid: null, status: ReiFinanceStatus.OVERDUE },
    { num: 'DES-RS-00005', ctIdx: null, bIdx: 0, type: ReiFinanceType.EXPENSE, cat: 'Combustível e Frota', desc: 'Abastecimento viaturas de patrulha — Dezembro', amount: '28500.00', vat: '0.00', due: '2026-12-10', paid: '2026-12-10', status: ReiFinanceStatus.PAID },
    { num: 'DES-RS-00006', ctIdx: null, bIdx: 1, type: ReiFinanceType.EXPENSE, cat: 'Fardamento e Equipamento', desc: 'Aquisição de coletes e lanternas tácticas', amount: '19200.00', vat: '0.00', due: '2026-12-12', paid: '2026-12-12', status: ReiFinanceStatus.PAID },
    { num: 'DES-RS-00007', ctIdx: null, bIdx: 2, type: ReiFinanceType.EXPENSE, cat: 'Manutenção Viaturas', desc: 'Revisão periódica da frota operacional', amount: '16400.00', vat: '0.00', due: '2026-12-15', paid: null, status: ReiFinanceStatus.PENDING },
  ];
  for (const inv of invoiceDefs) {
    await prisma.reiInvoiceFinance.upsert({
      where: { organizationId_invoiceNumber: { organizationId: orgId, invoiceNumber: inv.num } },
      update: {},
      create: {
        organizationId: orgId,
        contractId: inv.ctIdx !== null ? contracts[inv.ctIdx].id : null,
        branchId: branches[inv.bIdx].id,
        type: inv.type,
        category: inv.cat,
        description: inv.desc,
        amount: new Prisma.Decimal(inv.amount),
        vatAmount: new Prisma.Decimal(inv.vat),
        dueDate: new Date(inv.due),
        paidDate: inv.paid ? new Date(inv.paid) : null,
        status: inv.status,
        invoiceNumber: inv.num,
      },
    });
  }

  // Salários (2026-11 Pagos e 2026-12 Pendentes com bónus/descontos)
  for (let i = 0; i < employees.length; i++) {
    const emp = employees[i];
    const base = new Prisma.Decimal(emp.baseSalary);
    const bonusNov = i < 3 ? new Prisma.Decimal('1500.00') : new Prisma.Decimal('0.00');
    await prisma.reiPayroll.upsert({
      where: {
        organizationId_employeeId_referenceMonth: {
          organizationId: orgId,
          employeeId: emp.id,
          referenceMonth: '2026-11',
        },
      },
      update: {},
      create: {
        organizationId: orgId,
        employeeId: emp.id,
        referenceMonth: '2026-11',
        baseSalary: base,
        deductions: new Prisma.Decimal('0.00'),
        bonuses: bonusNov,
        netSalary: base.add(bonusNov),
        status: ReiPayrollStatus.PAID,
        paidAt: new Date('2026-11-30T15:00:00.000Z'),
      },
    });

    const dedDec = i === 7 ? base.div(30).toDecimalPlaces(2) : new Prisma.Decimal('0.00');
    const bonusDec = i === 0 || i === 2 ? new Prisma.Decimal('2000.00') : new Prisma.Decimal('0.00');
    await prisma.reiPayroll.upsert({
      where: {
        organizationId_employeeId_referenceMonth: {
          organizationId: orgId,
          employeeId: emp.id,
          referenceMonth: '2026-12',
        },
      },
      update: {},
      create: {
        organizationId: orgId,
        employeeId: emp.id,
        referenceMonth: '2026-12',
        baseSalary: base,
        deductions: dedDec,
        bonuses: bonusDec,
        netSalary: base.sub(dedDec).add(bonusDec),
        status: ReiPayrollStatus.PENDING,
      },
    });
  }

  // Formações
  await prisma.reiTraining.createMany({
    data: [
      { organizationId: orgId, employeeId: employees[0].id, courseName: 'Gestão Operacional e Supervisão de Postos', completionDate: new Date('2026-06-15'), grade: '19 valores (Distinção)', certificateUrl: '/logos/rei-seguranca.png' },
      { organizationId: orgId, employeeId: employees[2].id, courseName: 'Segurança Bancária e Manuseamento de Armamento', completionDate: new Date('2026-08-20'), grade: '18 valores (Aprovado)', certificateUrl: '/logos/rei-seguranca.png' },
      { organizationId: orgId, employeeId: employees[3].id, courseName: 'Primeiros Socorros e Combate a Incêndios', completionDate: new Date('2026-09-10'), grade: '16 valores (Aprovado)', certificateUrl: '/logos/rei-seguranca.png' },
      { organizationId: orgId, employeeId: employees[6].id, courseName: 'Controlo de Acessos Portuários (ISPS Code)', completionDate: new Date('2026-10-05'), grade: '17 valores (Aprovado)', certificateUrl: '/logos/rei-seguranca.png' },
    ],
  });

  // Documentos Institucionais
  await prisma.reiCompanyDocument.createMany({
    data: [
      { organizationId: orgId, title: 'Alvará de Empresa de Segurança Privada — MINT', category: 'Alvará', fileUrl: '/logos/rei-seguranca.png', expiryDate: new Date('2027-06-30') },
      { organizationId: orgId, title: 'Certidão de Quitação Fiscal (Autoridade Tributária)', category: 'Certidão', fileUrl: '/logos/rei-seguranca.png', expiryDate: new Date('2027-01-05') },
      { organizationId: orgId, title: 'Licença Colectiva de Uso e Porte de Arma', category: 'Licença', fileUrl: '/logos/rei-seguranca.png', expiryDate: new Date('2027-03-31') },
      { organizationId: orgId, title: 'Apólice de Seguro de Responsabilidade Civil', category: 'Seguro', fileUrl: '/logos/rei-seguranca.png', expiryDate: new Date('2027-08-15') },
    ],
  });

  // Alertas de demonstração da Rei Segurança
  await prisma.alert.createMany({
    data: [
      {
        organizationId: orgId,
        type: AlertType.CONTRACT_EXPIRY,
        referenceId: `${contracts[0].id}:30d`,
        message: 'Contrato CTR-2026-001 (Banco Comercial de Moçambique) vence em breve [aviso 30d].',
        dueDate: new Date('2027-01-05'),
      },
      {
        organizationId: orgId,
        type: AlertType.BI_EXPIRY,
        referenceId: employees[7].id,
        message: 'BI próximo do vencimento: RS-0008 — António Muando',
        dueDate: new Date('2026-12-28'),
      },
      {
        organizationId: orgId,
        type: AlertType.DOC_EXPIRY,
        referenceId: 'doc-certidao-at',
        message: 'Documento institucional a vencer: Certidão de Quitação Fiscal (Autoridade Tributária)',
        dueDate: new Date('2027-01-05'),
      },
    ],
  });
}
