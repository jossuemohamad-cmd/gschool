import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  DollarSign,
  Download,
  GraduationCap,
  MessageCircle,
  Package,
  PieChart,
  Receipt,
  RefreshCw,
  Wallet,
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
import {
  formatCurrencyMT,
  formatDateMZ,
  formatMonthLabel,
  getInitials,
} from '../../utils/formatters';

interface WamirDashboardPageProps {
  onNavigate?: (navId: string) => void;
}

type PeriodKey = 'today' | 'month' | '6m' | 'year';

interface WamirDashboardResponse {
  generatedAt: string;
  period: PeriodKey;
  cashRegister: {
    status: 'OPEN' | 'CLOSED';
    openedAt: string | null;
    openingBalance: string;
    currentBalance: string;
    todayIncome: string;
    todayExpense: string;
  };
  kpis: {
    periodRevenue: string;
    periodExpense: string;
    revenueChangePct: number;
    activeStudents: number;
    totalStudents: number;
    totalCourses: number;
    totalClasses: number;
    paidRatePct: number;
    overdueCount: number;
    overdueAmount: string;
    attendanceRatePct: number;
    highAbsenceCount: number;
    lowStockCount: number;
  };
  sparklines: {
    revenue: number[];
    expense: number[];
    overdue: number[];
    netCash: number[];
  };
  monthlySeries: Array<{
    month: string;
    income: number;
    expense: number;
    tuitionPaid: number;
    tuitionExpected: number;
    overdueCount: number;
  }>;
  revenueByCategory: Array<{ category: string; amount: number }>;
  overduePriority: Array<{
    id: string;
    studentCode: string;
    studentName: string;
    guardianName: string;
    guardianPhone: string;
    courseName: string;
    referenceMonth: string;
    dueDate: string;
    remainingAmount: string;
  }>;
  recentTransactions: Array<{
    id: string;
    receiptNumber: string;
    type: 'INCOME' | 'EXPENSE';
    category: string;
    amount: string;
    paymentMethod: string;
    description: string;
    studentName: string | null;
    createdAt: string;
  }>;
  alerts: {
    lowStockItems: Array<{
      id: string;
      sku: string;
      name: string;
      stockQty: number;
      minStock: number;
    }>;
    highAbsenceStudents: Array<{
      studentId: string;
      studentCode: string;
      fullName: string;
      absences: number;
    }>;
  };
}

const PERIOD_LABELS: Record<PeriodKey, string> = {
  today: 'Hoje',
  month: 'Este Mês',
  '6m': '6 Meses',
  year: 'Este Ano',
};

const DONUT_COLORS = ['#1A2942', '#B59449', '#3B5988', '#CBD5E1'];

function buildQuickWhatsAppUrl(item: WamirDashboardResponse['overduePriority'][number]): string {
  const digits = item.guardianPhone.replace(/\D/g, '');
  const intl = digits.startsWith('258') ? digits : `258${digits}`;
  const msg =
    `Exmo(a). Sr(a). ${item.guardianName},\n` +
    `Lembramos que a propina de ${item.referenceMonth} de *${item.studentName}* (${item.studentCode}) ` +
    `encontra-se em atraso no valor de *${formatCurrencyMT(item.remainingAmount)}*.\n` +
    `Tesouraria — Wamir International School`;
  return `https://wa.me/${intl}?text=${encodeURIComponent(msg)}`;
}

export function WamirDashboardPage({ onNavigate }: WamirDashboardPageProps): JSX.Element {
  const [period, setPeriod] = useState<PeriodKey>('month');
  const [exporting, setExporting] = useState(false);

  const { data, isFetching, refetch } = useQuery({
    queryKey: ['wamir', 'dashboard', period],
    queryFn: () => apiFetch<WamirDashboardResponse>(`/wamir/dashboard?period=${period}`),
    refetchInterval: 30_000,
  });

  const handleExportMonthly = async (): Promise<void> => {
    setExporting(true);
    try {
      const ym = new Date().toISOString().slice(0, 7);
      await downloadAuthenticatedFile(
        `/wamir/treasury/reports/monthly?format=pdf&month=${ym}`,
        `relatorio-wamir-${ym}.pdf`,
      );
    } finally {
      setExporting(false);
    }
  };

  const kpis = data?.kpis;
  const cash = data?.cashRegister;
  const monthlySeries = data?.monthlySeries ?? [];
  const donutSegments: DonutSegment[] = (data?.revenueByCategory ?? []).map((c, idx) => ({
    label: c.category,
    value: c.amount,
    color: DONUT_COLORS[idx % DONUT_COLORS.length],
  }));
  const donutTotal = donutSegments.reduce((s, x) => s + x.value, 0);

  const updatedTime = data?.generatedAt
    ? new Date(data.generatedAt).toLocaleTimeString('pt-MZ', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  return (
    <div className="space-y-6">
      {/* Barra de Controlo em Tempo Real + Selector de Período */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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
            className="inline-flex items-center gap-1 text-[#1A2942] hover:underline font-medium"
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
                    ? 'bg-[#1A2942] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {PERIOD_LABELS[p]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleExportMonthly()}
            disabled={exporting}
            className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-full bg-[#1A2942] hover:bg-[#233759] text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5 text-[#B59449]" strokeWidth={2} />
            {exporting ? 'A gerar...' : 'Relatório Mensal PDF'}
          </button>
        </div>
      </div>

      {/* Linha 1: 4 KPIs Reais com Sparklines Reais da Base de Dados */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <DashboardMetricCard
          featured
          featuredBgClass="bg-[#1A2942] text-white"
          iconBadgeClass="bg-[#1A2942]/10 text-[#1A2942]"
          label={`Receita (${PERIOD_LABELS[period]})`}
          value={formatCurrencyMT(kpis?.periodRevenue ?? 0)}
          trendText={`${(kpis?.revenueChangePct ?? 0) >= 0 ? '+' : ''}${kpis?.revenueChangePct ?? 0}% vs mês anterior • ${kpis?.paidRatePct ?? 0}% cobrado`}
          trendTone={(kpis?.revenueChangePct ?? 0) >= 0 ? 'positive' : 'negative'}
          icon={<DollarSign className="w-5 h-5 text-[#B59449]" strokeWidth={2} />}
          sparkline={data?.sparklines.revenue ?? [0, 0]}
          sparkStrokeHex="#B59449"
          sparkFillHex="#B59449"
          onClick={() => onNavigate?.('treasury')}
        />

        <DashboardMetricCard
          featuredBgClass="bg-[#1A2942]"
          iconBadgeClass="bg-[#1A2942]/10 text-[#1A2942]"
          label={cash?.status === 'OPEN' ? 'Caixa Diário (ABERTO)' : 'Caixa Diário (FECHADO)'}
          value={cash?.status === 'OPEN' ? formatCurrencyMT(cash.currentBalance) : 'FECHADO'}
          trendText={`Hoje: +${formatCompactMT(Number(cash?.todayIncome ?? 0))} / -${formatCompactMT(Number(cash?.todayExpense ?? 0))}`}
          trendTone={cash?.status === 'OPEN' ? 'positive' : 'neutral'}
          icon={<Wallet className="w-5 h-5" strokeWidth={2} />}
          sparkline={data?.sparklines.netCash ?? [0, 0]}
          sparkStrokeHex="#1A2942"
          sparkFillHex="#1A2942"
          onClick={() => onNavigate?.('treasury')}
        />

        <DashboardMetricCard
          featuredBgClass="bg-[#1A2942]"
          iconBadgeClass="bg-amber-50 text-amber-700"
          label="Propinas em Atraso"
          value={kpis?.overdueCount ?? 0}
          trendText={`Em dívida: ${formatCompactMT(Number(kpis?.overdueAmount ?? 0))}`}
          trendTone={(kpis?.overdueCount ?? 0) > 0 ? 'negative' : 'positive'}
          icon={<AlertTriangle className="w-5 h-5" strokeWidth={2} />}
          sparkline={data?.sparklines.overdue ?? [0, 0]}
          sparkStrokeHex="#D97706"
          sparkFillHex="#F59E0B"
          onClick={() => onNavigate?.('tuition')}
        />

        <DashboardMetricCard
          featuredBgClass="bg-[#1A2942]"
          iconBadgeClass="bg-[#B59449]/15 text-[#9A7A32]"
          label="Alunos & Assiduidade"
          value={`${kpis?.activeStudents ?? 0} (${kpis?.attendanceRatePct ?? 100}%)`}
          trendText={`${kpis?.totalCourses ?? 0} cursos • ${kpis?.totalClasses ?? 0} turmas • ${kpis?.highAbsenceCount ?? 0} alerta(s) faltas`}
          trendTone={(kpis?.highAbsenceCount ?? 0) > 0 ? 'negative' : 'positive'}
          icon={<GraduationCap className="w-5 h-5" strokeWidth={2} />}
          sparkline={data?.sparklines.revenue ?? [0, 0]}
          sparkStrokeHex="#B59449"
          sparkFillHex="#B59449"
          onClick={() => onNavigate?.('school-ops')}
        />
      </div>

      {/* Linha 2: Fluxo Mensal Real (8 cols) + Receitas por Categoria (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8">
          <SmoothAreaChartCard
            title="Fluxo Financeiro & Propinas"
            subtitle="Valores reais registados na Tesouraria (Entradas vs Saídas)"
            icon={<BarChart3 className="w-4 h-4 text-[#B59449]" strokeWidth={2} />}
            iconBgClass="bg-[#1A2942]/10"
            periodLabel={PERIOD_LABELS[period]}
            seriesA={{
              label: 'Entradas',
              data: monthlySeries.map((m) => ({
                label: formatMonthLabel(m.month),
                value: m.income > 0 ? m.income : m.tuitionPaid,
              })),
              strokeHex: '#B59449',
              fillHex: '#B59449',
            }}
            seriesB={{
              label: 'Saídas',
              data: monthlySeries.map((m) => ({
                label: formatMonthLabel(m.month),
                value: m.expense,
              })),
              strokeHex: '#1A2942',
              fillHex: '#1A2942',
            }}
            activePillClass="bg-[#1A2942] text-white shadow-sm"
            tooltipBgClass="fill-[#1A2942]"
          />
        </div>

        <div className="lg:col-span-4">
          <DonutChartCard
            title="Receitas por Categoria"
            periodLabel={PERIOD_LABELS[period]}
            centerLabel="Total Receitas"
            centerValue={formatCompactMT(donutTotal)}
            icon={<PieChart className="w-4 h-4 text-[#1A2942]" strokeWidth={2} />}
            iconBgClass="bg-[#B59449]/15"
            segments={donutSegments}
          />
        </div>
      </div>

      {/* Linha 3: Painéis Operacionais Accionáveis */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: Propinas em Atraso Prioritárias com WhatsApp */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
          <DashboardCardHeader
            title="Cobrança Prioritária (Atrasos)"
            icon={<AlertTriangle className="w-4 h-4 text-amber-600" strokeWidth={2} />}
            iconBgClass="bg-amber-50"
            actionLabel="Ver todas"
            onAction={() => onNavigate?.('tuition')}
          />

          {(data?.overduePriority ?? []).length === 0 ? (
            <div className="py-6 text-center text-xs text-emerald-700 flex flex-col items-center gap-1.5">
              <CheckCircle2 className="w-6 h-6 text-emerald-500" />
              <span>Sem propinas em atraso!</span>
            </div>
          ) : (
            <div className="space-y-3">
              {(data?.overduePriority ?? []).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 truncate">
                      {item.studentName}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {item.studentCode} • {item.referenceMonth} • Venc: {formatDateMZ(item.dueDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-bold text-rose-600 tabular-nums whitespace-nowrap">
                      {formatCompactMT(Number(item.remainingAmount))}
                    </span>
                    <a
                      href={buildQuickWhatsAppUrl(item)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      title={`Cobrar via WhatsApp (${item.guardianName})`}
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Card 2: Últimos Movimentos do Caixa */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
          <DashboardCardHeader
            title="Últimos Movimentos do Caixa"
            icon={<Receipt className="w-4 h-4 text-[#9A7A32]" strokeWidth={2} />}
            iconBgClass="bg-[#B59449]/15"
            actionLabel="Tesouraria"
            onAction={() => onNavigate?.('treasury')}
          />

          {(data?.recentTransactions ?? []).length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Ainda sem movimentos registados.
            </p>
          ) : (
            <div className="space-y-3">
              {(data?.recentTransactions ?? []).map((tx) => {
                const name = tx.studentName ?? tx.description;
                const isIncome = tx.type === 'INCOME';
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 last:border-0"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${
                          isIncome
                            ? 'bg-[#1A2942]/10 text-[#1A2942]'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {getInitials(name, 'WS')}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 truncate">{name}</p>
                        <p className="text-[11px] text-slate-400 truncate whitespace-nowrap">
                          {tx.receiptNumber} • {tx.paymentMethod}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold tabular-nums whitespace-nowrap shrink-0 ${
                        isIncome ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {isIncome ? '+' : '-'}
                      {formatCurrencyMT(tx.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Card 3: Alertas Operacionais (Stock Baixo + Excesso de Faltas) */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <DashboardCardHeader
              title="Alertas da Escola"
              icon={<Package className="w-4 h-4 text-[#1A2942]" strokeWidth={2} />}
              iconBgClass="bg-[#1A2942]/10"
              actionLabel="Operação"
              onAction={() => onNavigate?.('school-ops')}
            />

            <div className="space-y-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Material com Stock Baixo ({data?.alerts.lowStockItems.length ?? 0})
                </p>
                {(data?.alerts.lowStockItems ?? []).length === 0 ? (
                  <p className="text-xs text-slate-500">Todos os materiais com stock regular.</p>
                ) : (
                  <div className="space-y-1.5">
                    {(data?.alerts.lowStockItems ?? []).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between text-xs bg-amber-50/70 border border-amber-200/60 rounded-lg px-2.5 py-1.5"
                      >
                        <span className="font-medium text-slate-800 truncate">{item.name}</span>
                        <span className="font-bold text-amber-700 tabular-nums shrink-0 ml-2">
                          {item.stockQty} un.
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Alunos com 3+ Faltas ({data?.alerts.highAbsenceStudents.length ?? 0})
                </p>
                {(data?.alerts.highAbsenceStudents ?? []).length === 0 ? (
                  <p className="text-xs text-slate-500">Sem alertas de assiduidade.</p>
                ) : (
                  <div className="space-y-1.5">
                    {(data?.alerts.highAbsenceStudents ?? []).map((st) => (
                      <div
                        key={st.studentId}
                        className="flex items-center justify-between text-xs bg-rose-50/70 border border-rose-200/60 rounded-lg px-2.5 py-1.5"
                      >
                        <span className="font-medium text-slate-800 truncate">
                          {st.studentCode} — {st.fullName}
                        </span>
                        <span className="font-bold text-rose-700 tabular-nums shrink-0 ml-2">
                          {st.absences} faltas
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
