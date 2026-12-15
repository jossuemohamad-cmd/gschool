import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  DollarSign,
  Download,
  FileText,
  MapPin,
  PieChart,
  RefreshCw,
  Shield,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  DashboardCardHeader,
  DashboardMetricCard,
  DonutChartCard,
  SmoothAreaChartCard,
  formatCompactMT,
  type DonutSegment,
} from '../../components/dashboard/DashboardWidgets';
import { apiFetch, downloadAuthenticatedFile } from '../../lib/api';
import { getUserPermissions } from '../../lib/rbac';
import { useAuth } from '../auth/AuthContext';
import {
  formatCurrencyMT,
  formatDateMZ,
  formatMonthLabel,
  getInitials,
} from '../../utils/formatters';
import type { ReiBranchItem } from './rei.types';

interface ReiDashboardPageProps {
  onNavigate?: (navId: string) => void;
}

type PeriodKey = 'today' | 'month' | '6m' | 'year';

interface ReiLiveDashboardResponse {
  generatedAt: string;
  period: PeriodKey;
  lockedBranchId: string | null;
  canViewFinancials: boolean;
  totalGuards: number;
  totalEmployees: number;
  biExpiringCount: number;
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
  todayAttendance: {
    present: number;
    absent: number;
    substituted: number;
    total: number;
  };
  sparklines: {
    revenue: number[];
    expense: number[];
    incidents: number[];
  };
  monthlySeries: Array<{
    month: string;
    revenue: number;
    expense: number;
    incidents: number;
  }>;
  contractsByType: Array<{ type: string; monthlyValue: number; count: number }>;
  topContracts: Array<{
    id: string;
    referenceCode: string;
    clientName: string;
    guardsCount: number;
    monthlyValue: string;
    endDate: string;
    expiringSoon: boolean;
  }>;
  recentIncidents: Array<{
    id: string;
    title: string;
    severity: string;
    postName: string;
    province: string;
    occurredAt: string;
  }>;
  branchCoverage: Array<{
    id: string;
    name: string;
    province: string;
    postsCount: number;
    employeesCount: number;
  }>;
}

const PERIOD_LABELS: Record<PeriodKey, string> = {
  today: 'Hoje',
  month: 'Este Mês',
  '6m': '6 Meses',
  year: 'Este Ano',
};

const DONUT_COLORS = ['#0B5E7D', '#1580C7', '#60B3EB'];

export function ReiDashboardPage({ onNavigate }: ReiDashboardPageProps): JSX.Element {
  const { user } = useAuth();
  const perms = user ? getUserPermissions(user) : null;
  const [branchId, setBranchId] = useState(perms?.lockedBranchId ?? '');
  const [period, setPeriod] = useState<PeriodKey>('month');
  const [exporting, setExporting] = useState(false);

  const effectiveBranchId = perms?.lockedBranchId ?? branchId;

  const { data: branches = [] } = useQuery({
    queryKey: ['rei', 'branches'],
    queryFn: () => apiFetch<ReiBranchItem[]>('/rei/branches'),
  });

  const { data, isFetching, refetch } = useQuery({
    queryKey: ['rei', 'dashboard', effectiveBranchId, period],
    queryFn: () => {
      const qs = new URLSearchParams({ period });
      if (effectiveBranchId) qs.set('branchId', effectiveBranchId);
      return apiFetch<ReiLiveDashboardResponse>(`/rei/dashboard?${qs.toString()}`);
    },
    refetchInterval: 30_000,
  });

  const canViewFinancials = data?.canViewFinancials ?? perms?.canViewFinancials ?? false;
  const isLockedBranch = Boolean(perms?.lockedBranchId || data?.lockedBranchId);

  const handleExportCashflow = async (): Promise<void> => {
    setExporting(true);
    try {
      const qs = new URLSearchParams({ format: 'pdf' });
      if (effectiveBranchId) qs.set('branchId', effectiveBranchId);
      await downloadAuthenticatedFile(
        `/rei/finance/reports/cashflow?${qs.toString()}`,
        'fluxo-caixa-rei-seguranca.pdf',
      );
    } finally {
      setExporting(false);
    }
  };

  const monthlySeries = data?.monthlySeries ?? [];
  const donutSegments: DonutSegment[] = (data?.contractsByType ?? []).map((c, idx) => ({
    label: c.type,
    value: canViewFinancials ? c.monthlyValue : c.count,
    color: DONUT_COLORS[idx % DONUT_COLORS.length],
  }));
  const donutTotal = donutSegments.reduce((s, x) => s + x.value, 0);

  const totalBranchPosts = (data?.branchCoverage ?? []).reduce((s, b) => s + b.postsCount, 0);
  const att = data?.todayAttendance ?? { present: 0, absent: 0, substituted: 0, total: 0 };

  const updatedTime = data?.generatedAt
    ? new Date(data.generatedAt).toLocaleTimeString('pt-MZ', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  return (
    <div className="space-y-6">
      {/* Barra de Controlo em Tempo Real + Filtro de Delegação + Período */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Tempo Real
          </span>
          <span>Actualizado às {updatedTime}</span>
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1 text-[#0B5E7D] hover:underline font-medium"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-slate-100 p-1 text-xs font-medium">
            {(['today', 'month', '6m', 'year'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1 rounded-full transition-colors ${
                  period === p
                    ? 'bg-[#0B5E7D] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {PERIOD_LABELS[p]}
              </button>
            ))}
          </div>

          <select
            value={effectiveBranchId}
            disabled={isLockedBranch}
            onChange={(e) => setBranchId(e.target.value)}
            className="h-9 px-3 rounded-full border border-slate-300 bg-white text-xs font-medium text-slate-700 disabled:bg-slate-100 disabled:text-slate-500"
            aria-label="Filtrar por Delegação"
          >
            {!isLockedBranch ? <option value="">Todas as Delegações</option> : null}
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.province} — {b.name}
              </option>
            ))}
          </select>

          {canViewFinancials ? (
            <button
              type="button"
              onClick={() => void handleExportCashflow()}
              disabled={exporting}
              className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-full bg-[#0B5E7D] hover:bg-[#094D67] text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5 text-[#7DD3FC]" strokeWidth={2} />
              {exporting ? 'A gerar...' : 'Fluxo de Caixa PDF'}
            </button>
          ) : null}
        </div>
      </div>

      {/* Linha 1: 4 KPIs Adaptados ao Perfil (Financeiro/Executivo vs Operacional/Campo) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {canViewFinancials ? (
          <DashboardMetricCard
            featured
            featuredBgClass="bg-gradient-to-br from-[#0B5E7D] to-[#1580C7] text-white"
            iconBadgeClass="bg-[#1580C7]/10 text-[#1580C7]"
            label={`Receitas (${PERIOD_LABELS[period]})`}
            value={formatCurrencyMT(data?.monthlyRevenue ?? 0)}
            trendText={`Resultado Líquido: ${formatCompactMT(Number(data?.netProfit ?? 0))}`}
            trendTone={Number(data?.netProfit ?? 0) >= 0 ? 'positive' : 'negative'}
            icon={<DollarSign className="w-5 h-5 text-white" strokeWidth={2} />}
            sparkline={data?.sparklines.revenue ?? [0, 0]}
            sparkStrokeHex="#7DD3FC"
            sparkFillHex="#FFFFFF"
            onClick={() => onNavigate?.('finance')}
          />
        ) : (
          <DashboardMetricCard
            featured
            featuredBgClass="bg-gradient-to-br from-[#0B5E7D] to-[#1580C7] text-white"
            iconBadgeClass="bg-[#1580C7]/10 text-[#1580C7]"
            label="Presenças Registadas Hoje"
            value={`${att.present} / ${att.total}`}
            trendText={`${att.absent} falta(s) • ${att.substituted} substituição(ões)`}
            trendTone={att.absent > 0 ? 'negative' : 'positive'}
            icon={<CheckCircle2 className="w-5 h-5 text-white" strokeWidth={2} />}
            sparkline={data?.sparklines.incidents ?? [0, 0]}
            sparkStrokeHex="#7DD3FC"
            sparkFillHex="#FFFFFF"
            onClick={() => onNavigate?.('operations')}
          />
        )}

        <DashboardMetricCard
          featuredBgClass="bg-[#0B5E7D]"
          iconBadgeClass="bg-[#1580C7]/10 text-[#1580C7]"
          label="Vigilantes Activos"
          value={data?.totalGuards ?? 0}
          trendText={`Efectivo: ${data?.totalEmployees ?? 0} • ${data?.biExpiringCount ?? 0} BI(s) a expirar`}
          trendTone={(data?.biExpiringCount ?? 0) > 0 ? 'negative' : 'positive'}
          icon={<Users className="w-5 h-5" strokeWidth={2} />}
          sparkline={data?.sparklines.incidents ?? [0, 0]}
          sparkStrokeHex="#1580C7"
          sparkFillHex="#1580C7"
          onClick={() => onNavigate?.('hr')}
        />

        <DashboardMetricCard
          featuredBgClass="bg-[#0B5E7D]"
          iconBadgeClass="bg-[#0B5E7D]/10 text-[#0B5E7D]"
          label="Postos & Contratos"
          value={`${data?.activePosts ?? 0} postos`}
          trendText={`${data?.activeContracts ?? 0} contratos • ${data?.expiringContracts ?? 0} a vencer (60d)`}
          trendTone={(data?.expiringContracts ?? 0) > 0 ? 'negative' : 'positive'}
          icon={<Shield className="w-5 h-5" strokeWidth={2} />}
          sparkline={data?.sparklines.revenue ?? [0, 0]}
          sparkStrokeHex="#0B5E7D"
          sparkFillHex="#0B5E7D"
          onClick={() => onNavigate?.(canViewFinancials ? 'contracts' : 'operations')}
        />

        {canViewFinancials ? (
          <DashboardMetricCard
            featuredBgClass="bg-[#0B5E7D]"
            iconBadgeClass="bg-amber-50 text-amber-700"
            label="Dívidas & Salários"
            value={formatCurrencyMT(data?.clientDebts ?? 0)}
            trendText={`${data?.pendingPayrolls ?? 0} folhas pendentes • ${data?.monthlyIncidents ?? 0} ocorrências`}
            trendTone={Number(data?.clientDebts ?? 0) > 0 ? 'negative' : 'positive'}
            icon={<AlertTriangle className="w-5 h-5" strokeWidth={2} />}
            sparkline={data?.sparklines.expense ?? [0, 0]}
            sparkStrokeHex="#D97706"
            sparkFillHex="#F59E0B"
            onClick={() => onNavigate?.('finance')}
          />
        ) : (
          <DashboardMetricCard
            featuredBgClass="bg-[#0B5E7D]"
            iconBadgeClass="bg-rose-50 text-rose-700"
            label={`Ocorrências (${PERIOD_LABELS[period]})`}
            value={data?.monthlyIncidents ?? 0}
            trendText={`${data?.totalBranches ?? 0} delegação(ões) monitorizada(s)`}
            trendTone={(data?.monthlyIncidents ?? 0) > 0 ? 'negative' : 'positive'}
            icon={<ShieldAlert className="w-5 h-5" strokeWidth={2} />}
            sparkline={data?.sparklines.incidents ?? [0, 0]}
            sparkStrokeHex="#E11D48"
            sparkFillHex="#FB7185"
            onClick={() => onNavigate?.('supervision')}
          />
        )}
      </div>

      {/* Linha 2: Gráfico Principal (8 cols) + Donut (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8">
          {canViewFinancials ? (
            <SmoothAreaChartCard
              title="Visão Geral Financeira"
              subtitle="Evolução real de facturação emitida vs despesas operacionais"
              icon={<BarChart3 className="w-4 h-4 text-[#1580C7]" strokeWidth={2} />}
              iconBgClass="bg-[#1580C7]/10"
              periodLabel={PERIOD_LABELS[period]}
              seriesA={{
                label: 'Receitas',
                data: monthlySeries.map((m) => ({
                  label: formatMonthLabel(m.month),
                  value: m.revenue,
                })),
                strokeHex: '#1580C7',
                fillHex: '#1580C7',
              }}
              seriesB={{
                label: 'Despesas',
                data: monthlySeries.map((m) => ({
                  label: formatMonthLabel(m.month),
                  value: m.expense,
                })),
                strokeHex: '#0B5E7D',
                fillHex: '#0B5E7D',
              }}
              activePillClass="bg-[#0B5E7D] text-white shadow-sm"
              tooltipBgClass="fill-[#0B5E7D]"
            />
          ) : (
            <SmoothAreaChartCard
              title="Evolução de Ocorrências Operacionais"
              subtitle="Registo mensal de incidentes reportados nos postos"
              icon={<ShieldAlert className="w-4 h-4 text-[#1580C7]" strokeWidth={2} />}
              iconBgClass="bg-[#1580C7]/10"
              periodLabel={PERIOD_LABELS[period]}
              isCurrency={false}
              seriesA={{
                label: 'Ocorrências',
                data: monthlySeries.map((m) => ({
                  label: formatMonthLabel(m.month),
                  value: m.incidents,
                })),
                strokeHex: '#1580C7',
                fillHex: '#1580C7',
              }}
              activePillClass="bg-[#0B5E7D] text-white shadow-sm"
              tooltipBgClass="fill-[#0B5E7D]"
            />
          )}
        </div>

        <div className="lg:col-span-4">
          <DonutChartCard
            title="Contratos por Modalidade"
            periodLabel="Activos"
            centerLabel={canViewFinancials ? 'Carteira Mensal' : 'Total Contratos'}
            centerValue={canViewFinancials ? formatCompactMT(donutTotal) : `${donutTotal}`}
            icon={<PieChart className="w-4 h-4 text-[#0B5E7D]" strokeWidth={2} />}
            iconBgClass="bg-[#1580C7]/10"
            segments={donutSegments}
          />
        </div>
      </div>

      {/* Linha 3: 3 Cards Operacionais */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: Contratos Principais (se financeiro) OU Presenças Hoje (se operacional) */}
        {canViewFinancials ? (
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
            <DashboardCardHeader
              title="Contratos Principais"
              icon={<FileText className="w-4 h-4 text-[#0B5E7D]" strokeWidth={2} />}
              iconBgClass="bg-[#1580C7]/10"
              actionLabel="Ver todos"
              onAction={() => onNavigate?.('contracts')}
            />
            {(data?.topContracts ?? []).length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">Nenhum contrato activo.</p>
            ) : (
              <div className="space-y-2.5">
                {(data?.topContracts ?? []).map((ct) => (
                  <div
                    key={ct.id}
                    className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 last:border-0 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[#1580C7]/10 text-[#0B5E7D] font-bold text-[10px] flex items-center justify-center shrink-0">
                        {getInitials(ct.clientName, 'RS')}
                      </span>
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 truncate">{ct.clientName}</p>
                        <p className="text-[10px] text-slate-400">
                          {ct.referenceCode} • {ct.guardsCount} vigil.
                          {ct.expiringSoon ? ' • A vencer!' : ''}
                        </p>
                      </div>
                    </div>
                    <span className="font-semibold text-[#0B5E7D] tabular-nums whitespace-nowrap shrink-0">
                      {formatCompactMT(Number(ct.monthlyValue))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
            <DashboardCardHeader
              title="Escala & Presenças Hoje"
              icon={<CheckCircle2 className="w-4 h-4 text-[#0B5E7D]" strokeWidth={2} />}
              iconBgClass="bg-[#1580C7]/10"
              actionLabel="Escalas"
              onAction={() => onNavigate?.('operations')}
            />
            <div className="grid grid-cols-3 gap-2 pt-2">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200/70 p-3 text-center">
                <p className="text-lg font-bold text-emerald-700 tabular-nums">{att.present}</p>
                <p className="text-[11px] text-emerald-800">Presentes</p>
              </div>
              <div className="rounded-xl bg-rose-50 border border-rose-200/70 p-3 text-center">
                <p className="text-lg font-bold text-rose-700 tabular-nums">{att.absent}</p>
                <p className="text-[11px] text-rose-800">Faltas</p>
              </div>
              <div className="rounded-xl bg-amber-50 border border-amber-200/70 p-3 text-center">
                <p className="text-lg font-bold text-amber-700 tabular-nums">{att.substituted}</p>
                <p className="text-[11px] text-amber-800">Substit.</p>
              </div>
            </div>
          </div>
        )}

        {/* Card 2: Ocorrências Recentes em Campo */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
          <DashboardCardHeader
            title="Ocorrências Recentes"
            icon={<ShieldAlert className="w-4 h-4 text-[#1580C7]" strokeWidth={2} />}
            iconBgClass="bg-[#1580C7]/10"
            actionLabel="Supervisão"
            onAction={() => onNavigate?.('supervision')}
          />

          {(data?.recentIncidents ?? []).length === 0 ? (
            <div className="py-6 text-center text-xs text-emerald-700 flex flex-col items-center gap-1.5">
              <CheckCircle2 className="w-6 h-6 text-emerald-500" />
              <span>Sem ocorrências críticas registadas.</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {(data?.recentIncidents ?? []).map((inc) => (
                <div
                  key={inc.id}
                  className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 last:border-0 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 truncate">{inc.title}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {inc.postName} ({inc.province}) • {formatDateMZ(inc.occurredAt)}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                      inc.severity === 'CRITICA' || inc.severity === 'ALTA'
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {inc.severity}
                  </span>
                </div>
              ))}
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

            {(data?.branchCoverage ?? []).length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">Nenhuma delegação activa.</p>
            ) : (
              <div className="space-y-3">
                {(data?.branchCoverage ?? []).slice(0, 4).map((b, idx) => {
                  const pct =
                    totalBranchPosts > 0
                      ? Math.round((b.postsCount / totalBranchPosts) * 100)
                      : 0;
                  const barColor = idx % 2 === 0 ? '#1580C7' : '#0B5E7D';
                  return (
                    <div key={b.id}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-slate-700 font-medium truncate">
                          {b.province} — {b.name}
                        </span>
                        <span className="text-[11px] font-semibold text-[#0B5E7D] tabular-nums shrink-0 ml-2">
                          {b.postsCount} postos • {b.employeesCount} func.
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
