import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, DollarSign, GraduationCap, Wallet } from 'lucide-react';
import { KpiCard } from '../../components/ui/KpiCard';
import { apiFetch } from '../../lib/api';
import { formatCurrencyMT } from '../../utils/formatters';
import type {
  WamirCashRegisterItem,
  WamirStudentItem,
  WamirTuitionItem,
} from './wamir.types';

export function WamirDashboardPage(): JSX.Element {
  const { data: students = [] } = useQuery({
    queryKey: ['wamir', 'students'],
    queryFn: () => apiFetch<WamirStudentItem[]>('/wamir/students'),
  });

  const { data: tuitions = [] } = useQuery({
    queryKey: ['wamir', 'tuitions'],
    queryFn: () => apiFetch<WamirTuitionItem[]>('/wamir/tuition'),
  });

  const { data: cashData } = useQuery({
    queryKey: ['wamir', 'cash-current'],
    queryFn: () =>
      apiFetch<{ current: WamirCashRegisterItem | null }>('/wamir/treasury/cash-register/current'),
  });

  const overdueCount = tuitions.filter((t) => t.status === 'OVERDUE').length;
  const paidTotal = tuitions
    .filter((t) => t.status === 'PAID')
    .reduce((sum, t) => sum + Number.parseFloat(t.amount), 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total de Alunos"
          value={students.length}
          hint="Inscritos na instituição"
          icon={<GraduationCap className="w-5 h-5" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Propinas Recebidas"
          value={formatCurrencyMT(paidTotal)}
          hint="Total acumulado de propinas pagas"
          icon={<DollarSign className="w-5 h-5" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Propinas em Atraso"
          value={overdueCount}
          hint="Requerem acompanhamento da tesouraria"
          icon={<AlertTriangle className="w-5 h-5" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Estado do Caixa Diário"
          value={cashData?.current ? 'ABERTO' : 'FECHADO'}
          hint={
            cashData?.current
              ? `Saldo inicial: ${formatCurrencyMT(cashData.current.openingBalance)}`
              : 'Abra o caixa para registar pagamentos'
          }
          icon={<Wallet className="w-5 h-5" strokeWidth={1.75} />}
        />
      </div>
    </div>
  );
}
