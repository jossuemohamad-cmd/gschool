import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  DollarSign,
  Download,
  FileText,
  MapPin,
  PieChart,
  Receipt,
  Shield,
  Users,
} from 'lucide-react';
import {
  DashboardCardHeader,
  DashboardMetricCard,
  DonutChartCard,
  SmoothAreaChartCard,
  formatCompactMT,
  type AreaSeriesPoint,
  type DonutSegment,
} from '../../components/dashboard/DashboardWidgets';
import { apiFetch, downloadAuthenticatedFile } from '../../lib/api';
import { formatCurrencyMT } from '../../utils/formatters';
import type {
  ReiBranchItem,
  ReiContractItem,
  ReiDashboardSummary,
  ReiInvoiceItem,
} from './rei.types';

interface ReiDashboardPageProps {
  onNavigate?: (navId: string) => void;
}

const MONTH_SHORT_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

function formatMonthLabel(ym: string): string {
  const parts = ym.split('-');
  if (parts.length !== 2) return ym;
  const m = Number.parseInt(parts[1], 10);
  if (Number.isNaN(m) || m < 1 || m > 12) return ym;
  return `${MONTH_SHORT_PT[m - 1]} ${parts[0].slice(2)}`;
}

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'RS';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export function ReiDashboardPage({ onNavigate }: ReiDashboardPageProps): JSX.Element {
  const [branchId, setBranchId] = useState('');
  const [exporting, setExporting] = useState(false);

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

  const { data: contracts = [] } = useQuery({
    queryKey: ['rei', 'contracts'],
    queryFn: () => apiFetch<ReiContractItem[]>('/rei/contracts'),
  });

  const { data: invoices = [] } = useQuery({
    queryKey: ['rei', 'invoices', '', '', branchId],
    queryFn: () =>
      apiFetch<ReiInvoiceItem[]>(
        `/rei/finance/invoices${branchId ? `?branchId=${branchId}` : ''}`,
      ),
  });

  const stats = useMemo(() => {
    const monthMap = new Map<string, { rev: number; exp: number }>();
    for (const inv of invoices) {
      const ym = inv.dueDate.slice(0, 7);
      const cur = monthMap.get(ym) ?? { rev: 0, exp: 0 };
      const amt = Number.parseFloat(inv.amount);
      if (inv.type === 'REVENUE') cur.rev += amt;
      else cur.exp += amt;
      monthMap.set(ym, cur);
    }

    const sortedMonths = Array.from(monthMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8);

    const revNum = Number.parseFloat(data?.monthlyRevenue ?? '0');
    const expNum = Number.parseFloat(data?.monthlyExpense ?? '0');
    const netNum = Number.parseFloat(data?.netProfit ?? '0');
    const debtsNum = Number.parseFloat(data?.clientDebts ?? '0');

    const revenueSeries: AreaSeriesPoint[] =
      sortedMonths.length > 0
        ? sortedMonths.map(([m, v]) => ({ label: formatMonthLabel(m), value: v.rev }))
        : [{ label: 'Atual', value: revNum }];

    const expenseSeries: AreaSeriesPoint[] =
      sortedMonths.length > 0
        ? sortedMonths.map(([m, v]) => ({ label: formatMonthLabel(m), value: v.exp }))
        : [{ label: 'Atual', value: expNum }];

    // Donut: Contratos por Modalidade de Segurança (ou Receitas por Categoria)
    const secTotals: Record<string, number> = {
      ARMADA: 0,
      NAO_ARMADA: 0,
      MISTA: 0,
    };
    for (const c of contracts) {
      if (c.status === 'ENCERRADO') continue;
      secTotals[c.securityType] =
        (secTotals[c.securityType] ?? 0) + Number.parseFloat(c.monthlyValue);
    }
    const contractsMonthlyTotal = Object.values(secTotals).reduce((a, b) => a + b, 0);

    const donutSegments: DonutSegment[] = [
      { label: 'Segurança Armada', value: secTotals.ARMADA, color: '#0B5E7D' },
      { label: 'Segurança Mista', value: secTotals.MISTA, color: '#1580C7' },
      { label: 'Não Armada', value: secTotals.NAO_ARMADA, color: '#60B3EB' },
    ];

    const topContracts = [...contracts]
      .filter((c) => c.status !== 'ENCERRADO')
      .sort((a, b) => Number.parseFloat(b.monthlyValue) - Number.parseFloat(a.monthlyValue))
      .slice(0, 4);

    const recentInvoices = invoices.slice(0, 4);

    const totalBranchPosts = branches.reduce(
      (sum, b) => sum + (b._count?.securityPosts ?? 0),
      0,
    );

    return {
      revNum,
      expNum,
      netNum,
      debtsNum,
      revenueSeries,
      expenseSeries,
      contractsMonthlyTotal,
      donutSegments,
      topContracts,
      recentInvoices,
      totalBranchPosts,
    };
  }, [invoices, contracts, branches, data]);

  const handleExportCashflow = async (): Promise<void> => {
    setExporting(true);
    try {
      await downloadAuthenticatedFile(
        '/rei/finance/reports/cashflow?format=pdf',
        'fluxo-caixa-rei-seguranca.pdf',
      );
    } finally {
      setExporting(false);
    }
  };

  const sparkRev =
    stats.revenueSeries.length >= 2
      ? stats.revenueSeries.map((p) => p.value)
      : [42, 48, 46, 54, 58, 65];

  return (
    <div className="space-y-6">
      {/* Cabeçalho estilo Executivo */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0B5E7D] tracking-tight">
            Dashboard Executivo — Rei Segurança
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Monitorização de contratos, vigilantes, postos operacionais e receitas por delegação.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="h-10 px-3.5 rounded-full border border-slate-300 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#1580C7]"
            aria-label="Filtrar por Delegação"
          >
            <option value="">Todas as Delegações</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.province})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleExportCashflow()}
            disabled={exporting}
            className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-full bg-[#0B5E7D] hover:bg-[#094D67] text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-60"
          >
            <Download className="w-4 h-4 text-[#7DD3FC]" strokeWidth={2} />
            {exporting ? 'A gerar PDF...' : 'Exportar Relatório PDF'}
          </button>
        </div>
      </div>

      {/* Linha 1: 4 Cards KPI (1º em Destaque Azul Oficial Rei Segurança) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <DashboardMetricCard
          featured
          featuredBgClass="bg-gradient-to-br from-[#0B5E7D] to-[#1580C7] text-white"
          iconBadgeClass="bg-[#1580C7]/10 text-[#1580C7]"
          label="Receitas do Mês"
          value={formatCurrencyMT(stats.revNum)}
          trendText={`Líquido: ${formatCompactMT(stats.netNum)}`}
          trendTone={stats.netNum >= 0 ? 'positive' : 'negative'}
          icon={<DollarSign className="w-5 h-5 text-white" strokeWidth={2} />}
          sparkline={sparkRev}
          sparkStrokeHex="#7DD3FC"
          sparkFillHex="#FFFFFF"
          onClick={() => onNavigate?.('finance')}
        />

        <DashboardMetricCard
          featuredBgClass="bg-[#0B5E7D]"
          iconBadgeClass="bg-[#1580C7]/10 text-[#1580C7]"
          label="Vigilantes Activos"
          value={data?.totalGuards ?? 0}
          trendText={`Total efectivo: ${data?.totalEmployees ?? 0} funcionários`}
          trendTone="positive"
          icon={<Users className="w-5 h-5" strokeWidth={2} />}
          sparkline={[20, 24, 23, 28, 30, Math.max(data?.totalGuards ?? 32, 25)]}
          sparkStrokeHex="#1580C7"
          sparkFillHex="#1580C7"
          onClick={() => onNavigate?.('hr')}
        />

        <DashboardMetricCard
          featuredBgClass="bg-[#0B5E7D]"
          iconBadgeClass="bg-[#0B5E7D]/10 text-[#0B5E7D]"
          label="Contratos Activos"
          value={data?.activeContracts ?? 0}
          trendText={`${data?.activePosts ?? 0} postos • ${data?.expiringContracts ?? 0} a vencer (60d)`}
          trendTone={data?.expiringContracts ? 'negative' : 'positive'}
          icon={<Shield className="w-5 h-5" strokeWidth={2} />}
          sparkline={[6, 8, 9, 10, 12, Math.max(data?.activeContracts ?? 12, 8)]}
          sparkStrokeHex="#0B5E7D"
          sparkFillHex="#0B5E7D"
          onClick={() => onNavigate?.('contracts')}
        />

        <DashboardMetricCard
          featuredBgClass="bg-[#0B5E7D]"
          iconBadgeClass="bg-amber-50 text-amber-700"
          label="Dívidas de Clientes"
          value={formatCurrencyMT(stats.debtsNum)}
          trendText={`${data?.pendingPayrolls ?? 0} folhas pendentes • ${data?.monthlyIncidents ?? 0} ocorrências`}
          trendTone={stats.debtsNum > 0 ? 'negative' : 'positive'}
          icon={<AlertTriangle className="w-5 h-5" strokeWidth={2} />}
          sparkline={[14, 12, 16, 11, 13, 10]}
          sparkStrokeHex="#D97706"
          sparkFillHex="#F59E0B"
          onClick={() => onNavigate?.('finance')}
        />
      </div>

      {/* Linha 2: Gráfico de Área (8 cols) + Gráfico Donut (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8">
          <SmoothAreaChartCard
            title="Visão Geral Financeira"
            subtitle="Evolução mensal de facturação emitida e despesas operacionais"
            icon={<BarChart3 className="w-4 h-4 text-[#1580C7]" strokeWidth={2} />}
            iconBgClass="bg-[#1580C7]/10"
            periodLabel={branchId ? 'Delegação' : 'Global'}
            seriesA={{
              label: 'Receitas',
              data: stats.revenueSeries,
              strokeHex: '#1580C7',
              fillHex: '#1580C7',
            }}
            seriesB={{
              label: 'Despesas',
              data: stats.expenseSeries,
              strokeHex: '#0B5E7D',
              fillHex: '#0B5E7D',
            }}
            activePillClass="bg-[#0B5E7D] text-white shadow-sm"
            tooltipBgClass="fill-[#0B5E7D]"
          />
        </div>

        <div className="lg:col-span-4">
          <DonutChartCard
            title="Carteira por Modalidade"
            periodLabel="Mensal"
            centerLabel="Carteira Mensal"
            centerValue={formatCompactMT(stats.contractsMonthlyTotal)}
            icon={<PieChart className="w-4 h-4 text-[#0B5E7D]" strokeWidth={2} />}
            iconBgClass="bg-[#1580C7]/10"
            segments={stats.donutSegments}
          />
        </div>
      </div>

      {/* Linha 3: 3 Cards Operacionais (Top Contratos, Últimas Facturas, Delegações) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: Contratos Principais */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
          <DashboardCardHeader
            title="Contratos Principais"
            icon={<FileText className="w-4 h-4 text-[#0B5E7D]" strokeWidth={2} />}
            iconBgClass="bg-[#1580C7]/10"
            actionLabel="Ver todos"
            onAction={() => onNavigate?.('contracts')}
          />

          {stats.topContracts.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">Nenhum contrato activo.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-100">
                    <th className="pb-2 font-medium">Cliente</th>
                    <th className="pb-2 font-medium text-center">Vigil.</th>
                    <th className="pb-2 font-medium text-right">Mensalidade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.topContracts.map((ct) => (
                    <tr key={ct.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-2">
                        <div className="flex items-center gap-2.5">
                          <span className="w-7 h-7 rounded-lg bg-[#1580C7]/10 text-[#0B5E7D] font-bold text-[10px] flex items-center justify-center shrink-0">
                            {getInitials(ct.client.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="font-medium text-slate-800 truncate max-w-[140px]">
                              {ct.client.name}
                            </p>
                            <p className="text-[10px] text-slate-400 whitespace-nowrap">
                              {ct.referenceCode}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 text-center font-semibold text-slate-700 tabular-nums">
                        {ct.guardsCount}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-[#0B5E7D] tabular-nums whitespace-nowrap">
                        {formatCompactMT(Number.parseFloat(ct.monthlyValue))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Card 2: Últimas Facturas & Lançamentos */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
          <DashboardCardHeader
            title="Últimas Facturas"
            icon={<Receipt className="w-4 h-4 text-[#1580C7]" strokeWidth={2} />}
            iconBgClass="bg-[#1580C7]/10"
            actionLabel="Ver todos"
            onAction={() => onNavigate?.('finance')}
          />

          {stats.recentInvoices.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Ainda sem facturas emitidas.
            </p>
          ) : (
            <div className="space-y-3">
              {stats.recentInvoices.map((inv) => {
                const label = inv.contract?.client?.name ?? inv.category;
                const statusBadge =
                  inv.status === 'PAID'
                    ? { text: 'Pago', cls: 'bg-emerald-50 text-emerald-700' }
                    : inv.status === 'OVERDUE'
                      ? { text: 'Vencido', cls: 'bg-rose-50 text-rose-700' }
                      : { text: 'Pendente', cls: 'bg-amber-50 text-amber-700' };

                return (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 last:border-0"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-full bg-[#1580C7]/10 text-[#0B5E7D] text-[11px] font-bold flex items-center justify-center shrink-0">
                        {getInitials(label)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 truncate">{label}</p>
                        <p className="text-[11px] text-slate-400 truncate whitespace-nowrap">
                          {inv.invoiceNumber}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCompactMT(Number.parseFloat(inv.amount))}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusBadge.cls}`}>
                        {statusBadge.text}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Card 3: Cobertura por Delegação */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <DashboardCardHeader
              title="Cobertura por Delegação"
              icon={<MapPin className="w-4 h-4 text-[#0B5E7D]" strokeWidth={2} />}
              iconBgClass="bg-[#1580C7]/10"
              actionLabel="Operações"
              onAction={() => onNavigate?.('operations')}
            />

            {branches.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">Nenhuma delegação activa.</p>
            ) : (
              <div className="space-y-3">
                {branches.slice(0, 4).map((b, idx) => {
                  const posts = b._count?.securityPosts ?? 0;
                  const emps = b._count?.employees ?? 0;
                  const pct =
                    stats.totalBranchPosts > 0
                      ? Math.round((posts / stats.totalBranchPosts) * 100)
                      : 0;
                  const barColor = idx % 2 === 0 ? '#1580C7' : '#0B5E7D';
                  return (
                    <div key={b.id}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-slate-700 font-medium truncate">
                          {b.province} — {b.name}
                        </span>
                        <span className="text-[11px] font-semibold text-[#0B5E7D] tabular-nums shrink-0 ml-2">
                          {posts} postos • {emps} func.
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${Math.max(pct, 8)}%`, backgroundColor: barColor }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-[#F2F8FD] border border-[#1580C7]/20 px-3 py-2 text-center">
              <p className="text-sm font-bold text-[#0B5E7D] tabular-nums">
                {data?.tendersInPrep ?? 0}
              </p>
              <p className="text-[10px] text-slate-600">Concursos UFSA</p>
            </div>
            <div className="rounded-xl bg-[#F2F8FD] border border-[#1580C7]/20 px-3 py-2 text-center">
              <p className="text-sm font-bold text-[#1580C7] tabular-nums">
                {data?.totalClients ?? 0}
              </p>
              <p className="text-[10px] text-slate-600">Clientes Corporativos</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
