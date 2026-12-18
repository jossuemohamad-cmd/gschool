import type { OrganizationCode, UserSession } from '../types/common';

export interface PermissionOption {
  code: string;
  label: string;
  description: string;
}

export const WAMIR_PERMISSION_OPTIONS: PermissionOption[] = [
  { code: 'wamir:students', label: 'Alunos & Inscrições', description: 'Matricular, editar e emitir documentos' },
  { code: 'wamir:courses', label: 'Cursos & Turmas', description: 'Criar e editar cursos e turmas' },
  { code: 'wamir:tuition', label: 'Cobrar Propinas', description: 'Gerar propinas, multas e liquidar' },
  { code: 'wamir:exempt_tuition', label: 'Isentar Propinas', description: 'Autorizar isenções de propina' },
  { code: 'wamir:treasury', label: 'Operar Caixa Diário', description: 'Abrir/fechar caixa e registar movimentos' },
  { code: 'wamir:attendance', label: 'Assiduidade / Chamadas', description: 'Marcar presenças e faltas por turma' },
  { code: 'wamir:trainers', label: 'Formadores & Honorários', description: 'Gerir docentes e pagar honorários' },
  { code: 'wamir:inventory', label: 'Material & Stock', description: 'Gerir e vender manuais e uniformes' },
];

export const REI_PERMISSION_OPTIONS: PermissionOption[] = [
  { code: 'rei:financial_dashboard', label: 'Indicadores Financeiros', description: 'Ver receitas e lucros no dashboard' },
  { code: 'rei:contracts', label: 'Clientes & Contratos', description: 'Gerir carteira e rentabilidade' },
  { code: 'rei:tenders', label: 'Concursos (UFSA)', description: 'Gerir processos de concursos' },
  { code: 'rei:operations', label: 'Postos & Escalas', description: 'Gerir postos e registo de presenças' },
  { code: 'rei:supervision', label: 'Supervisão & Ocorrências', description: 'Visitas em campo e incidentes' },
  { code: 'rei:assets', label: 'Património', description: 'Viaturas, rádios e uniformes' },
  { code: 'rei:hr', label: 'Recursos Humanos', description: 'Cadastro de efectivos e delegações' },
  { code: 'rei:training', label: 'Formação & Documentos', description: 'Certificados e arquivo documental' },
  { code: 'rei:finance', label: 'Financeiro & IVA', description: 'Facturação, despesas e fluxo de caixa' },
  { code: 'rei:payroll', label: 'Salários', description: 'Processamento e pagamento salarial' },
];

export function getDefaultPermissionsForRole(
  orgCode: OrganizationCode,
  roleCode: string,
): string[] {
  if (orgCode === 'WAMIR') {
    if (roleCode === 'ADMIN_ESCOLA' || roleCode === 'DIRECTOR_EXECUTIVO') {
      return WAMIR_PERMISSION_OPTIONS.map((p) => p.code);
    }
    if (roleCode === 'DIRECTOR_ESCOLA') {
      return [
        'wamir:students',
        'wamir:courses',
        'wamir:exempt_tuition',
        'wamir:attendance',
        'wamir:trainers',
        'wamir:inventory',
      ];
    }
    // TESOURARIA
    return [
      'wamir:students',
      'wamir:tuition',
      'wamir:treasury',
      'wamir:trainers',
      'wamir:inventory',
    ];
  }

  // REI_SEGURANCA
  if (roleCode === 'DIRECTOR_EXECUTIVO') {
    return REI_PERMISSION_OPTIONS.map((p) => p.code);
  }
  if (roleCode === 'DIR_FINANCEIRA') {
    return ['rei:financial_dashboard', 'rei:contracts', 'rei:finance', 'rei:payroll'];
  }
  if (roleCode === 'DIR_OPERACIONAL') {
    return ['rei:hr', 'rei:operations', 'rei:supervision', 'rei:assets', 'rei:training'];
  }
  if (roleCode === 'DIR_ADMINISTRATIVA') {
    return ['rei:hr', 'rei:assets', 'rei:training'];
  }
  if (roleCode === 'DIR_COMERCIAL') {
    return ['rei:financial_dashboard', 'rei:contracts', 'rei:tenders'];
  }
  if (roleCode === 'DELEGACAO') {
    return ['rei:hr', 'rei:operations', 'rei:supervision', 'rei:assets'];
  }
  // SUPERVISOR
  return ['rei:operations', 'rei:supervision'];
}

export interface UserPermissions {
  roleCodes: Set<string>;
  roleLabel: string;
  isExecutive: boolean;
  allowedNavIds: Set<string>;
  lockedBranchId: string | null;
  canViewFinancials: boolean;
  canManageCash: boolean;
  canExemptTuition: boolean;
  canManageCourses: boolean;
  canManageAttendance: boolean;
  canManageTrainers: boolean;
  canManageInventory: boolean;
}

const ROLE_LABELS_PT: Record<string, string> = {
  DIRECTOR_EXECUTIVO: 'Director Executivo',
  ADMIN_ESCOLA: 'Administrador (Escola)',
  DIRECTOR_ESCOLA: 'Director (Escola)',
  TESOURARIA: 'Tesouraria',
  DIR_ADMINISTRATIVA: 'Direcção Administrativa',
  DIR_FINANCEIRA: 'Direcção Financeira',
  DIR_OPERACIONAL: 'Direcção Operacional',
  DIR_COMERCIAL: 'Direcção Comercial',
  DELEGACAO: 'Delegação Provincial',
  SUPERVISOR: 'Supervisor de Campo',
};

export function getUserPermissions(user: UserSession): UserPermissions {
  const orgCode = user.activeOrganization.code;
  const activeRoles = user.roles.filter(
    (r) => r.organizationId === user.activeOrganization.id,
  );
  const roleCodes = new Set(activeRoles.map((r) => r.roleCode));

  const isExecutive =
    user.isHoldingAdmin ||
    roleCodes.has('DIRECTOR_EXECUTIVO') ||
    (orgCode === 'WAMIR' && roleCodes.has('ADMIN_ESCOLA'));

  const primaryRole = user.isHoldingAdmin
    ? 'Administrador Único Holding'
    : activeRoles[0]
      ? (ROLE_LABELS_PT[activeRoles[0].roleCode] ?? activeRoles[0].roleCode)
      : 'Utilizador';

  // Constrói conjunto efectivo de permissões (personalizado via checkboxes OU padrão do perfil)
  const effectivePerms = new Set<string>();
  if (user.isHoldingAdmin) {
    (orgCode === 'WAMIR' ? WAMIR_PERMISSION_OPTIONS : REI_PERMISSION_OPTIONS).forEach((p) =>
      effectivePerms.add(p.code),
    );
  } else {
    for (const r of activeRoles) {
      const list =
        Array.isArray(r.permissions) && r.permissions.length > 0
          ? r.permissions
          : getDefaultPermissionsForRole(orgCode, r.roleCode);
      list.forEach((p) => effectivePerms.add(p));
    }
  }

  const allowedNavIds = new Set<string>(['dashboard']);

  if (orgCode === 'WAMIR') {
    if (effectivePerms.has('wamir:students')) {
      allowedNavIds.add('enrollments');
      allowedNavIds.add('students');
    }
    if (effectivePerms.has('wamir:courses')) allowedNavIds.add('courses');
    if (effectivePerms.has('wamir:trainers')) allowedNavIds.add('hr');
    if (effectivePerms.has('wamir:inventory')) allowedNavIds.add('inventory');
    if (effectivePerms.has('wamir:tuition') || effectivePerms.has('wamir:exempt_tuition')) {
      allowedNavIds.add('tuition');
    }
    if (effectivePerms.has('wamir:treasury') || roleCodes.has('DIRECTOR_ESCOLA')) {
      allowedNavIds.add('treasury');
    }
    if (
      user.isHoldingAdmin ||
      effectivePerms.has('wamir:treasury') ||
      effectivePerms.has('wamir:tuition') ||
      effectivePerms.has('wamir:students')
    ) {
      allowedNavIds.add('reports');
    }
    if (user.isHoldingAdmin) {
      allowedNavIds.add('users');
      allowedNavIds.add('audit');
    }

    return {
      roleCodes,
      roleLabel: primaryRole,
      isExecutive,
      allowedNavIds,
      lockedBranchId: null,
      canViewFinancials:
        user.isHoldingAdmin ||
        effectivePerms.has('wamir:treasury') ||
        effectivePerms.has('wamir:tuition'),
      canManageCash: user.isHoldingAdmin || effectivePerms.has('wamir:treasury'),
      canExemptTuition: user.isHoldingAdmin || effectivePerms.has('wamir:exempt_tuition'),
      canManageCourses: user.isHoldingAdmin || effectivePerms.has('wamir:courses'),
      canManageAttendance: user.isHoldingAdmin || effectivePerms.has('wamir:attendance'),
      canManageTrainers: user.isHoldingAdmin || effectivePerms.has('wamir:trainers'),
      canManageInventory: user.isHoldingAdmin || effectivePerms.has('wamir:inventory'),
    };
  }

  // REI_SEGURANCA
  const delRole = activeRoles.find((r) => r.roleCode === 'DELEGACAO' && r.branchId);
  const lockedBranchId = !isExecutive && delRole?.branchId ? delRole.branchId : null;

  if (effectivePerms.has('rei:contracts')) allowedNavIds.add('contracts');
  if (effectivePerms.has('rei:tenders')) allowedNavIds.add('tenders');
  if (effectivePerms.has('rei:operations')) allowedNavIds.add('operations');
  if (effectivePerms.has('rei:supervision')) allowedNavIds.add('supervision');
  if (effectivePerms.has('rei:assets')) allowedNavIds.add('assets');
  if (effectivePerms.has('rei:hr')) allowedNavIds.add('hr');
  if (effectivePerms.has('rei:training')) allowedNavIds.add('training');
  if (effectivePerms.has('rei:finance')) allowedNavIds.add('finance');
  if (effectivePerms.has('rei:payroll')) allowedNavIds.add('payroll');
  if (user.isHoldingAdmin) {
    allowedNavIds.add('users');
    allowedNavIds.add('audit');
  }

  return {
    roleCodes,
    roleLabel: primaryRole,
    isExecutive,
    allowedNavIds,
    lockedBranchId,
    canViewFinancials: user.isHoldingAdmin || effectivePerms.has('rei:financial_dashboard'),
    canManageCash: user.isHoldingAdmin || effectivePerms.has('rei:finance'),
    canExemptTuition: false,
    canManageCourses: false,
    canManageAttendance: user.isHoldingAdmin || effectivePerms.has('rei:operations'),
    canManageTrainers: false,
    canManageInventory: user.isHoldingAdmin || effectivePerms.has('rei:assets'),
  };
}
