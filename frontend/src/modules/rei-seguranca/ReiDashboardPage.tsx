import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Building2,
  DollarSign,
  FileText,
  Shield,
  Users,
} from 'lucide-react';
import { KpiCard } from '../../components/ui/KpiCard';
import { apiFetch } from '../../lib/api';
import { formatCurrencyMT } from '../../utils/formatters';
import type { ReiBranchItem, ReiDashboardSummary } from './rei.types';

export function ReiDashboardPage(): JSX.Element {
  const [branchId, setBranchId] = useState('');

  const { data: branches = [] } = useQuery({
    queryKey: ['rei', 'branches'],
    queryFn: () => apiFetch<ReiBranchItem[]>('/rei/branches'),
  });

  const { data } = useQuery({
    queryKey: ['rei', 'dashboard', branchId],
    queryFn: () =>
      apiFetch<ReiDashboardSummary>(
        `/rei/dashboard${branchId ? `?branchId=${branchId}` : ''}`,
      ),
  });

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Indicadores Executivos em Tempo Real
          </h2>
          <p className="text-xs text-slate-500">
            Filtre os indicadores operacionais e financeiros por delegação provincial.
          </p>
        </div>
        <select
          value={branchId}
          onChange={(e) => setBranchId(e.target.value)}
          className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-800 sm:w-64"
          aria-label="Filtrar por Delegação"
        >
          <option value="">Todas as Delegações</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.province})
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Vigilantes Activos"
          value={data?.totalGuards ?? 0}
          hint={`Total funcionários: ${data?.totalEmployees ?? 0}`}
          icon={<Users className="w-5 h-5" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Contratos Activos"
          value={data?.activeContracts ?? 0}
          hint={`${data?.expiringContracts ?? 0} vencem nos próximos 60 dias`}
          icon={<FileText className="w-5 h-5" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Postos Operacionais"
          value={data?.activePosts ?? 0}
          hint={`${data?.totalClients ?? 0} clientes • ${data?.totalBranches ?? 0} delegações`}
          icon={<Shield className="w-5 h-5" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Receitas do Mês"
          value={formatCurrencyMT(data?.monthlyRevenue ?? 0)}
          hint={`Despesas: ${formatCurrencyMT(data?.monthlyExpense ?? 0)}`}
          icon={<DollarSign className="w-5 h-5" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Resultado Líquido (Mês)"
          value={formatCurrencyMT(data?.netProfit ?? 0)}
          hint="Receitas menos despesas do mês"
          icon={<Building2 className="w-5 h-5" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Dívidas de Clientes"
          value={formatCurrencyMT(data?.clientDebts ?? 0)}
          hint="Facturas pendentes/vencidas"
          icon={<AlertTriangle className="w-5 h-5" strokeWidth={1.75} />}
        />
        <KpiCard
          label="Salários Pendentes"
          value={data?.pendingPayrolls ?? 0}
          hint="Folhas por liquidar"
        />
        <KpiCard
          label="Ocorrências & Concursos"
          value={`${data?.monthlyIncidents ?? 0} / ${data?.tendersInPrep ?? 0}`}
          hint="Ocorrências no mês / Concursos em preparação"
        />
      </div>
    </div>
  );
}
