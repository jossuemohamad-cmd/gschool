export type WamirDocumentType = 'BI' | 'CEDULA';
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
  active: boolean;
  _count?: { classes: number };
}

export interface WamirClassItem {
  id: string;
  courseId: string;
  trainerId?: string | null;
  name: string;
  shift: string | null;
  academicYear: number;
  monthlyTuitionFee: string;
  course?: WamirCourseItem;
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
  guardianName: string;
  guardianPhone: string;
  guardianEmail: string | null;
  classId: string;
  enrollmentFeePaid: boolean;
  discountPercent?: string;
  discountReason?: string | null;
  status: WamirStudentStatus;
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
  phone: string;
  email: string | null;
  specialty: string;
  monthlyFee: string;
  active: boolean;
  _count?: { classes: number };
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
