export type OrganizationCode = 'WAMIR' | 'REI_SEGURANCA';

export interface OrganizationSummary {
  id: string;
  code: OrganizationCode;
  name: string;
  nuit: string | null;
}

export interface UserSession {
  id: string;
  name: string;
  email: string;
  isHoldingAdmin: boolean;
  twoFactorEnabled: boolean;
  activeOrganization: OrganizationSummary;
  availableOrganizations: OrganizationSummary[];
  roles: Array<{
    organizationId: string;
    roleCode: string;
    branchId: string | null;
    permissions?: string[] | null;
  }>;
}

export interface AlertItem {
  id: string;
  type: 'CONTRACT_EXPIRY' | 'BI_EXPIRY' | 'TUITION_OVERDUE' | 'DOC_EXPIRY';
  referenceId: string;
  message: string;
  dueDate: string;
  isResolved: boolean;
}

export type BadgeVariant = 'success' | 'warning' | 'error' | 'neutral';
