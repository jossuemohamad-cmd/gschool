export type WamirDocumentType = 'BI' | 'CEDULA';
export type WamirStudentStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
export type WamirTuitionStatus = 'PAID' | 'PENDING' | 'OVERDUE' | 'EXEMPT';
export type WamirCashRegisterStatus = 'OPEN' | 'CLOSED';
export type WamirTransactionType = 'INCOME' | 'EXPENSE';
export type WamirTransactionCategory = 'INSCRICAO' | 'PROPINA' | 'MATERIAL' | 'OUTROS';

export interface WamirClassItem {
  id: string;
  name: string;
  academicYear: number;
  monthlyTuitionFee: string;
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
  status: WamirStudentStatus;
  schoolClass: WamirClassItem;
}

export interface WamirTuitionItem {
  id: string;
  studentId: string;
  referenceMonth: string;
  amount: string;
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
