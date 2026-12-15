import type { BadgeVariant } from '../../types/common';
import type { WamirTuitionItem, WamirTuitionStatus } from './wamir.types';

export const WAMIR_PAYMENT_METHODS = [
  'Numerário',
  'M-Pesa',
  'e-Mola',
  'Transferência Bancária',
  'POS / Cartão',
] as const;

export const WAMIR_TUITION_STATUS_BADGE: Record<
  WamirTuitionStatus,
  { label: string; variant: BadgeVariant }
> = {
  PAID: { label: 'Pago', variant: 'success' },
  PENDING: { label: 'Pendente', variant: 'warning' },
  OVERDUE: { label: 'Em Atraso', variant: 'error' },
  EXEMPT: { label: 'Isento', variant: 'neutral' },
};

export function computeTuitionBreakdown(t: WamirTuitionItem): {
  base: number;
  discount: number;
  fine: number;
  net: number;
  paid: number;
  remaining: number;
} {
  const base = Number.parseFloat(t.amount || '0');
  const discount = Number.parseFloat(t.discountAmount || '0');
  const fine = Number.parseFloat(t.fineAmount || '0');
  const net = Math.max(base - discount + fine, 0);
  const paid = Number.parseFloat(t.paidAmount || '0');
  const remaining = Math.max(net - paid, 0);
  return { base, discount, fine, net, paid, remaining };
}
