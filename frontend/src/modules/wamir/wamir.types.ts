export type WamirDocumentType = 'BI' | 'CEDULA' | 'PASSPORT_DIRE';
export type WamirStudentStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
export type WamirTuitionStatus = 'PAID' | 'PENDING' | 'OVERDUE' | 'EXEMPT';
export type WamirCashRegisterStatus = 'OPEN' | 'CLOSED';
export type WamirTransactionType = 'INCOME' | 'EXPENSE';
export type WamirTransactionCategory =
  | 'INSCRICAO'
  | 'PROPINA'
  | 'MATERIAL'
  | 'HONORARIOS'
  | 'OUTROS';
export type WamirAttendanceStatus = 'PRESENT' | 'ABSENT' | 'JUSTIFIED';

export interface WamirCourseItem {
  id: string;
  name: string;
  monthlyTuitionFee: string;
  durationMonths: number | null;
  defaultTrainerId?: string | null;
  defaultClassId?: string | null;
  active: boolean;
  _count?: { classes: number };
}

export interface WamirClassItem {
  id: string;
  courseId: string;
  trainerId?: string | null;
  name: string;
  roomNumber?: string | null;
  floor?: string | null;
  shift: string | null;
  academicYear: number;
  maxStudents?: number | null;
  monthlyTuitionFee: string;
  course?: WamirCourseItem;
  trainer?: WamirTrainerItem | null;
  _count?: { students: number };
}

export interface WamirStudentItem {
  id: string;
  studentCode: string;
  fullName: string;
  birthDate: string;
  idDocumentType: WamirDocumentType;
  idDocumentNumber: string;
  idDocumentUrl: string;
  photoUrl: string;
  phone?: string | null;
  province?: string | null;
  city?: string | null;
  neighborhood?: string | null;
  email?: string | null;
  academicLevel?: string | null;
  guardianName: string;
  guardianDocType?: WamirDocumentType | null;
  guardianDocNumber?: string | null;
  guardianPhone: string;
  guardianEmail: string | null;
  classId: string;
  enrollmentSource?: 'INTERNAL' | 'PORTAL' | string;
  paymentMethod?: string | null;
  enrollmentFeePaid: boolean;
  activationConfirmedAt?: string | null;
  discountPercent?: string;
  discountReason?: string | null;
  status: WamirStudentStatus;
  createdAt?: string;
  schoolClass: WamirClassItem;
}

export interface WamirTuitionItem {
  id: string;
  studentId: string;
  referenceMonth: string;
  amount: string;
  discountAmount?: string;
  fineAmount?: string;
  paidAmount?: string;
  paymentReference?: string | null;
  proofUrl?: string | null;
  dueDate: string;
  paidDate: string | null;
  status: WamirTuitionStatus;
  invoiceId?: string | null;
  student: WamirStudentItem;
}

export interface WamirTransactionItem {
  id: string;
  cashRegisterId: string;
  studentId: string | null;
  type: WamirTransactionType;
  category: WamirTransactionCategory;
  amount: string;
  paymentMethod: string;
  paymentReference?: string | null;
  proofUrl?: string | null;
  description: string;
  receiptNumber: string;
  createdAt: string;
  student?: { id: string; studentCode: string; fullName: string } | null;
}

export interface WamirCashRegisterItem {
  id: string;
  openedAt: string;
  closedAt: string | null;
  openingBalance: string;
  closingBalance: string | null;
  currentBalance?: string;
  status: WamirCashRegisterStatus;
  transactions?: WamirTransactionItem[];
}

export interface WamirAttendanceItem {
  id: string;
  classId: string;
  studentId: string;
  date: string;
  status: WamirAttendanceStatus;
  notes: string | null;
  student: { id: string; studentCode: string; fullName: string };
  schoolClass: { id: string; name: string; shift: string | null; course: { name: string } };
}

export interface WamirTrainerItem {
  id: string;
  trainerCode: string;
  fullName: string;
  roleTitle?: string;
  docType?: WamirDocumentType | null;
  docNumber?: string | null;
  idDocumentUrl?: string | null;
  photoUrl?: string | null;
  phone: string;
  province?: string | null;
  city?: string | null;
  neighborhood?: string | null;
  email: string | null;
  academicLevel?: string | null;
  specialty: string;
  salaryType?: 'FIXED' | 'HOURLY' | string;
  monthlyFee: string;
  active: boolean;
  createdAt?: string;
  _count?: { classes: number };
}

export interface WamirSettingsItem {
  defaultFinePercent: string;
  alertDaysBeforeDue: number;
  fineDaysAfterDue: number;
  customStaffRoles?: string[];
  tuitionCategories?: string[];
}

export interface WamirMaterialAssignmentItem {
  id: string;
  studentId: string;
  itemId: string;
  quantity: number;
  notes?: string | null;
  assignedAt: string;
  student?: { id: string; studentCode: string; fullName: string } | null;
  item?: { id: string; sku: string; name: string; category: string } | null;
}

export interface WamirStudentExtraItem {
  id: string;
  studentId: string;
  recordType: 'ESTAGIO' | 'CARGA_HORARIA' | 'CERTIFICADO' | 'NOTA' | string;
  title: string;
  details?: string | null;
  numericValue?: string | null;
  recordedAt: string;
}

export interface WamirInventoryItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  unitPrice: string;
  stockQty: number;
  minStock: number;
  active: boolean;
}
