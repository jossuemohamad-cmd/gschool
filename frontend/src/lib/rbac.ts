import type { UserSession } from '../types/common';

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
    ? 'Director Executivo (Holding)'
    : activeRoles[0]
      ? (ROLE_LABELS_PT[activeRoles[0].roleCode] ?? activeRoles[0].roleCode)
      : 'Utilizador';

  const allowedNavIds = new Set<string>(['dashboard']);

  if (orgCode === 'WAMIR') {
    const isDirector = roleCodes.has('DIRECTOR_ESCOLA');
    const isTreasury = roleCodes.has('TESOURARIA');

    if (isExecutive) {
      ['courses', 'students', 'tuition', 'treasury', 'school-ops'].forEach(
        (id) => allowedNavIds.add(id),
      );
      if (user.isHoldingAdmin) {
        allowedNavIds.add('users');
        allowedNavIds.add('audit');
      }
    } else {
      if (isDirector) {
        ['courses', 'students', 'tuition', 'treasury', 'school-ops'].forEach(
          (id) => allowedNavIds.add(id),
        );
      }
      if (isTreasury) {
        ['students', 'tuition', 'treasury', 'school-ops'].forEach((id) =>
          allowedNavIds.add(id),
        );
      }
    }

    return {
      roleCodes,
      roleLabel: primaryRole,
      isExecutive,
      allowedNavIds,
      lockedBranchId: null,
      canViewFinancials: isExecutive || isDirector || isTreasury,
      canManageCash: isExecutive || isTreasury,
      canExemptTuition: isExecutive || isDirector,
      canManageCourses: isExecutive || isDirector,
      canManageAttendance: isExecutive || isDirector,
      canManageTrainers: isExecutive || isDirector || isTreasury,
      canManageInventory: isExecutive || isDirector || isTreasury,
    };
  }

  // REI SEGURANÇA
  const isFin = roleCodes.has('DIR_FINANCEIRA');
  const isOps = roleCodes.has('DIR_OPERACIONAL');
  const isAdm = roleCodes.has('DIR_ADMINISTRATIVA');
  const isCom = roleCodes.has('DIR_COMERCIAL');
  const isDel = roleCodes.has('DELEGACAO');
  const isSup = roleCodes.has('SUPERVISOR');

  const delRole = activeRoles.find((r) => r.roleCode === 'DELEGACAO' && r.branchId);
  const lockedBranchId = !isExecutive && delRole?.branchId ? delRole.branchId : null;

  if (isExecutive) {
    [
      'hr',
      'operations',
      'contracts',
      'supervision',
      'assets',
      'tenders',
      'finance',
      'payroll',
      'training',
    ].forEach((id) => allowedNavIds.add(id));
    if (user.isHoldingAdmin) {
      allowedNavIds.add('users');
      allowedNavIds.add('audit');
    }
  } else {
    if (isFin) {
      ['contracts', 'finance', 'payroll'].forEach((id) => allowedNavIds.add(id));
    }
    if (isOps) {
      ['hr', 'operations', 'supervision', 'assets', 'training'].forEach((id) =>
        allowedNavIds.add(id),
      );
    }
    if (isAdm) {
      ['hr', 'assets', 'training'].forEach((id) =>
        allowedNavIds.add(id),
      );
    }
    if (isCom) {
      ['contracts', 'tenders'].forEach((id) => allowedNavIds.add(id));
    }
    if (isDel) {
      ['hr', 'operations', 'supervision', 'assets'].forEach((id) =>
        allowedNavIds.add(id),
      );
    }
    if (isSup) {
      ['operations', 'supervision'].forEach((id) => allowedNavIds.add(id));
    }
  }

  return {
    roleCodes,
    roleLabel: primaryRole,
    isExecutive,
    allowedNavIds,
    lockedBranchId,
    canViewFinancials: isExecutive || isFin || isCom,
    canManageCash: isExecutive || isFin,
    canExemptTuition: false,
    canManageCourses: false,
    canManageAttendance: isExecutive || isOps || isDel || isSup,
    canManageTrainers: false,
    canManageInventory: isExecutive || isOps || isAdm || isDel,
  };
}
