export type ReiEmployeeRoleHierarchy =
  | 'VIGILANTE'
  | 'CHEFE_POSTO'
  | 'SUPERVISOR'
  | 'ADMIN'
  | 'DIRECCAO';

export type ReiEmployeeStatus = 'ACTIVO' | 'FERIAS' | 'SUSPENSO' | 'INACTIVO';
export type ReiSecurityType = 'ARMADA' | 'NAO_ARMADA' | 'MISTA';
export type ReiContractStatus = 'ACTIVO' | 'EM_RENOVACAO' | 'ENCERRADO';
export type ReiPostOperationalStatus = 'ACTIVO' | 'INACTIVO' | 'SUSPENSO';
export type ReiShift = 'DIURNO' | 'NOCTURNO';
export type ReiAttendanceStatus = 'PRESENT' | 'ABSENT' | 'SUBSTITUTED';
export type ReiFinanceType = 'REVENUE' | 'EXPENSE';
export type ReiFinanceStatus = 'PAID' | 'PENDING' | 'OVERDUE';

export interface ReiBranchItem {
  id: string;
  name: string;
  province: string;
  address: string;
  phone: string;
  _count?: { employees: number; securityPosts: number };
}

export interface ReiEmployeeItem {
  id: string;
  employeeCode: string;
  fullName: string;
  biNumber: string;
  biExpiryDate: string;
  nuit: string | null;
  phone: string;
  address: string;
  roleHierarchy: ReiEmployeeRoleHierarchy;
  baseSalary: string;
  branchId: string;
  contractStart: string;
  contractEnd: string | null;
  status: ReiEmployeeStatus;
  branch: ReiBranchItem;
}

export interface ReiClientItem {
  id: string;
  name: string;
  nuit: string;
  contactPerson: string;
  phone: string;
  email: string | null;
  address: string;
  _count?: { contracts: number };
}

export interface ReiContractItem {
  id: string;
  clientId: string;
  referenceCode: string;
  monthlyValue: string;
  globalValue: string;
  postsCount: number;
  guardsCount: number;
  securityType: ReiSecurityType;
  startDate: string;
  endDate: string;
  status: ReiContractStatus;
  client: ReiClientItem;
  securityPosts?: Array<{
    id: string;
    name: string;
    province: string;
    district: string;
    requiredGuards: number;
    operationalStatus: ReiPostOperationalStatus;
  }>;
}

export interface ReiSecurityPostItem {
  id: string;
  contractId: string;
  branchId: string;
  name: string;
  locationAddress: string;
  province: string;
  district: string;
  requiredGuards: number;
  isArmed: boolean;
  operationalStatus: ReiPostOperationalStatus;
  contract: ReiContractItem;
  branch: ReiBranchItem;
  supervisor?: { id: string; employeeCode: string; fullName: string } | null;
}

export interface ReiAttendanceItem {
  id: string;
  postId: string;
  employeeId: string;
  date: string;
  shift: ReiShift;
  status: ReiAttendanceStatus;
  post: ReiSecurityPostItem;
  employee: { id: string; employeeCode: string; fullName: string };
  substitute?: { id: string; employeeCode: string; fullName: string } | null;
}

export interface ReiInvoiceItem {
  id: string;
  contractId: string | null;
  branchId: string | null;
  type: ReiFinanceType;
  category: string;
  description: string | null;
  amount: string;
  vatAmount: string;
  dueDate: string;
  paidDate: string | null;
  status: ReiFinanceStatus;
  invoiceNumber: string;
  contract?: ReiContractItem | null;
  branch?: ReiBranchItem | null;
}

export interface ReiDashboardSummary {
  totalGuards: number;
  totalEmployees: number;
  totalClients: number;
  activeContracts: number;
  activePosts: number;
  totalBranches: number;
  monthlyRevenue: string;
  monthlyExpense: string;
  netProfit: string;
  clientDebts: string;
  pendingPayrolls: number;
  monthlyIncidents: number;
  tendersInPrep: number;
  expiringContracts: number;
}
