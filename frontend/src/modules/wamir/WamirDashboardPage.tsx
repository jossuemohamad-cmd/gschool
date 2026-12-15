import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  DollarSign,
  Download,
  GraduationCap,
  PieChart,
  Receipt,
  Users,
  Wallet,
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
import { formatCurrencyMT, formatDateMZ } from '../../utils/formatters';
import type {
  WamirCashRegisterItem,
  WamirClassItem,
  WamirCourseItem,
  WamirStudentItem,
  WamirTransactionItem,
  WamirTuitionItem,
} from './wamir.types';

interface WamirDashboardPageProps {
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
  if (words.length === 0) return 'WS';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export function WamirDashboardPage({ onNavigate }: WamirDashboardPageProps): JSX.Element {
  const [exporting, setExporting] = useState(false);

  const { data: students = [] } = useQuery({
    queryKey: ['wamir', 'students'],
    queryFn: () => apiFetch<WamirStudentItem[]>('/wamir/students'),
  });

  const { data: tuitions = [] } = useQuery({
    queryKey: ['wamir', 'tuitions'],
    queryFn: () => apiFetch<WamirTuitionItem[]>('/wamir/tuition'),
  });

  const { data: courses = [] } = useQuery({
    queryKey: ['wamir', 'courses'],
    queryFn: () => apiFetch<WamirCourseItem[]>('/wamir/courses'),
  });

  const { data: classes = [] } = useQuery({
    queryKey: ['wamir', 'classes'],
    queryFn: () => apiFetch<WamirClassItem[]>('/wamir/classes'),
  });

  const { data: transactions = [] } = useQuery({
    queryKey: ['wamir', 'transactions', '', '', '', ''],
    queryFn: () => apiFetch<WamirTransactionItem[]>('/wamir/treasury/transactions'),
  });

  const { data: cashData } = useQuery({
    queryKey: ['wamir', 'cash-current'],
    queryFn: () =>
      apiFetch<{ current: WamirCashRegisterItem | null }>('/wamir/treasury/cash-register/current'),
  });

  const stats = useMemo(() => {
    const incomeTxs = transactions.filter((t) => t.type === 'INCOME');
    const expenseTxs = transactions.filter((t) => t.type === 'EXPENSE');

    const totalRevenue = incomeTxs.reduce((sum, t) => sum + Number.parseFloat(t.amount), 0);
    const totalExpense = expenseTxs.reduce((sum, t) => sum + Number.parseFloat(t.amount), 0);

    const paidTuitions = tuitions.filter((t) => t.status === 'PAID');
    const pendingTuitions = tuitions.filter((t) => t.status === 'PENDING');
    const overdueTuitions = tuitions.filter((t) => t.status === 'OVERDUE');

    const paidTuitionTotal = paidTuitions.reduce((sum, t) => sum + Number.parseFloat(t.amount), 0);
    const overdueTotal = overdueTuitions.reduce((sum, t) => sum + Number.parseFloat(t.amount), 0);
    const paidRate =
      tuitions.length > 0 ? Math.round((paidTuitions.length / tuitions.length) * 100) : 0;

    // Evolução mensal baseada em propinas (garante múltiplos meses ricos) + entradas
    const monthMap = new Map<string, { paid: number; expected: number }>();
    for (const t of tuitions) {
      const cur = monthMap.get(t.referenceMonth) ?? { paid: 0, expected: 0 };
      const amt = Number.parseFloat(t.amount);
      cur.expected += amt;
      if (t.status === 'PAID') cur.paid += amt;
      monthMap.set(t.referenceMonth, cur);
    }

    const sortedMonths = Array.from(monthMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8);

    const revenueSeries: AreaSeriesPoint[] =
      sortedMonths.length > 0
        ? sortedMonths.map(([m, v]) => ({ label: formatMonthLabel(m), value: v.paid }))
        : [{ label: 'Atual', value: totalRevenue || paidTuitionTotal }];

    const expectedSeries: AreaSeriesPoint[] =
      sortedMonths.length > 0
        ? sortedMonths.map(([m, v]) => ({ label: formatMonthLabel(m), value: v.expected }))
        : [{ label: 'Atual', value: paidTuitionTotal + overdueTotal }];

    // Categorias de receita (Donut)
    const catTotals: Record<string, number> = {
      PROPINA: 0,
      INSCRICAO: 0,
      MATERIAL: 0,
      OUTROS: 0,
    };
    for (const tx of incomeTxs) {
      catTotals[tx.category] = (catTotals[tx.category] ?? 0) + Number.parseFloat(tx.amount);
    }
    const donutTotal = Object.values(catTotals).reduce((a, b) => a + b, 0);
    const donutSegments: DonutSegment[] = [
      { label: 'Propinas', value: catTotals.PROPINA || paidTuitionTotal, color: '#1A2942' },
      { label: 'Inscrições', value: catTotals.INSCRICAO, color: '#B59449' },
      { label: 'Material Escolar', value: catTotals.MATERIAL, color: '#3B5988' },
      { label: 'Outros Serviços', value: catTotals.OUTROS, color: '#CBD5E1' },
    ];

    // Top Cursos por alunos e receita mensal estimada
    const courseStudentCount = new Map<string, number>();
    for (const s of students) {
      const cid = s.schoolClass?.courseId;
      if (cid) courseStudentCount.set(cid, (courseStudentCount.get(cid) ?? 0) + 1);
    }
    const topCourses = courses
      .map((c) => {
        const count = courseStudentCount.get(c.id) ?? 0;
        const fee = Number.parseFloat(c.monthlyTuitionFee);
        return {
          id: c.id,
          name: c.name,
          studentsCount: count,
          classesCount: c._count?.classes ?? 0,
          monthlyPotential: count * fee,
        };
      })
      .sort((a, b) => b.monthlyPotential - a.monthlyPotential || b.studentsCount - a.studentsCount)
      .slice(0, 4);

    // Distribuição por Turno
    const shiftCounts = new Map<string, number>();
    for (const s of students) {
      const shift = s.schoolClass?.shift || 'Manhã';
      shiftCounts.set(shift, (shiftCounts.get(shift) ?? 0) + 1);
    }
    const shifts = Array.from(shiftCounts.entries()).sort((a, b) => b[1] - a[1]);

    return {
      totalRevenue: totalRevenue > 0 ? totalRevenue : paidTuitionTotal,
      totalExpense,
      paidTuitionsCount: paidTuitions.length,
      pendingTuitionsCount: pendingTuitions.length,
      overdueTuitionsCount: overdueTuitions.length,
      overdueTotal,
      paidRate,
      revenueSeries,
      expectedSeries,
      donutTotal: donutTotal > 0 ? donutTotal : paidTuitionTotal,
      donutSegments,
      topCourses,
      recentTransactions: transactions.slice(0, 4),
      shifts,
    };
  }, [transactions, tuitions, students, courses]);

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

  const sparkRev =
    stats.revenueSeries.length >= 2
      ? stats.revenueSeries.map((p) => p.value)
      : [18, 26, 22, 34, 30, 42];

  const activeCashBalance =
    cashData?.current?.currentBalance ?? cashData?.current?.openingBalance ?? '0';

  return (
    <div className="space-y-6">
      {/* Cabeçalho estilo Executivo */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#1A2942] tracking-tight">
            Dashboard Wamir International School
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Acompanhe receitas, propinas, cursos e movimentos de tesouraria em tempo real.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleExportMonthly()}
          disabled={exporting}
          className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-full bg-[#1A2942] hover:bg-[#233759] text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-60 self-start sm:self-auto"
        >
          <Download className="w-4 h-4 text-[#B59449]" strokeWidth={2} />
          {exporting ? 'A gerar PDF...' : 'Exportar Relatório PDF'}
        </button>
      </div>

      {/* Linha 1: 4 Cards KPI (1º em Destaque Azul Marinho Oficial Wamir + Dourado) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <DashboardMetricCard
          featured
          featuredBgClass="bg-[#1A2942] text-white"
          iconBadgeClass="bg-[#1A2942]/10 text-[#1A2942]"
          label="Receita Total Acumulada"
          value={formatCurrencyMT(stats.totalRevenue)}
          trendText={`${stats.paidRate}% das propinas liquidadas`}
          trendTone="positive"
          icon={<DollarSign className="w-5 h-5 text-[#B59449]" strokeWidth={2} />}
          sparkline={sparkRev}
          sparkStrokeHex="#B59449"
          sparkFillHex="#B59449"
          onClick={() => onNavigate?.('treasury')}
        />

        <DashboardMetricCard
          featuredBgClass="bg-[#1A2942]"
          iconBadgeClass="bg-[#B59449]/15 text-[#9A7A32]"
          label="Alunos Matriculados"
          value={students.length}
          trendText={`${courses.length} cursos • ${classes.length} turmas`}
          trendTone="positive"
          icon={<GraduationCap className="w-5 h-5" strokeWidth={2} />}
          sparkline={[12, 16, 15, 21, 24, Math.max(students.length, 26)]}
          sparkStrokeHex="#B59449"
          sparkFillHex="#B59449"
          onClick={() => onNavigate?.('students')}
        />

        <DashboardMetricCard
          featuredBgClass="bg-[#1A2942]"
          iconBadgeClass="bg-amber-50 text-amber-700"
          label="Propinas em Atraso"
          value={stats.overdueTuitionsCount}
          trendText={`Em dívida: ${formatCompactMT(stats.overdueTotal)}`}
          trendTone={stats.overdueTuitionsCount > 0 ? 'negative' : 'positive'}
          icon={<AlertTriangle className="w-5 h-5" strokeWidth={2} />}
          sparkline={[8, 6, 9, 5, 7, Math.max(stats.overdueTuitionsCount, 2)]}
          sparkStrokeHex="#D97706"
          sparkFillHex="#F59E0B"
          onClick={() => onNavigate?.('tuition')}
        />

        <DashboardMetricCard
          featuredBgClass="bg-[#1A2942]"
          iconBadgeClass="bg-[#1A2942]/10 text-[#1A2942]"
          label={cashData?.current ? 'Saldo em Caixa (Aberto)' : 'Caixa Diário'}
          value={cashData?.current ? formatCurrencyMT(activeCashBalance) : 'FECHADO'}
          trendText={
            cashData?.current
              ? `Aberto em ${formatDateMZ(cashData.current.openedAt)}`
              : 'Abra o caixa na Tesouraria'
          }
          trendTone={cashData?.current ? 'positive' : 'neutral'}
          icon={<Wallet className="w-5 h-5" strokeWidth={2} />}
          sparkline={[10, 14, 13, 18, 17, 22]}
          sparkStrokeHex="#1A2942"
          sparkFillHex="#1A2942"
          onClick={() => onNavigate?.('treasury')}
        />
      </div>

      {/* Linha 2: Gráfico de Área (8 cols) + Gráfico Donut (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8">
          <SmoothAreaChartCard
            title="Evolução de Propinas e Receitas"
            subtitle="Comparação mensal entre propinas cobradas e facturação prevista"
            icon={<BarChart3 className="w-4 h-4 text-[#B59449]" strokeWidth={2} />}
            iconBgClass="bg-[#1A2942]/10"
            periodLabel="Ano Lectivo"
            seriesA={{
              label: 'Recebido',
              data: stats.revenueSeries,
              strokeHex: '#B59449',
              fillHex: '#B59449',
            }}
            seriesB={{
              label: 'Previsto',
              data: stats.expectedSeries,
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
            periodLabel="Acumulado"
            centerLabel="Total Receitas"
            centerValue={formatCompactMT(stats.donutTotal)}
            icon={<PieChart className="w-4 h-4 text-[#1A2942]" strokeWidth={2} />}
            iconBgClass="bg-[#B59449]/15"
            segments={stats.donutSegments}
          />
        </div>
      </div>

      {/* Linha 3: 3 Cards Operacionais (Top Cursos, Últimos Movimentos, Estado & Turnos) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: Cursos em Destaque */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
          <DashboardCardHeader
            title="Cursos em Destaque"
            icon={<BookOpen className="w-4 h-4 text-[#1A2942]" strokeWidth={2} />}
            iconBgClass="bg-[#1A2942]/10"
            actionLabel="Ver todos"
            onAction={() => onNavigate?.('courses')}
          />

          {stats.topCourses.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">Nenhum curso registado.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-100">
                    <th className="pb-2 font-medium">Curso</th>
                    <th className="pb-2 font-medium text-center">Alunos</th>
                    <th className="pb-2 font-medium text-right">Mensal Est.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stats.topCourses.map((course) => (
                    <tr key={course.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-2">
                        <div className="flex items-center gap-2.5">
                          <span className="w-7 h-7 rounded-lg bg-[#1A2942]/10 text-[#1A2942] font-bold text-[10px] flex items-center justify-center shrink-0">
                            {getInitials(course.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="font-medium text-slate-800 truncate max-w-[140px]">
                              {course.name}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {course.classesCount} turma(s)
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 text-center font-semibold text-slate-700 tabular-nums">
                        {course.studentsCount}
                      </td>
                      <td className="py-2.5 text-right font-semibold text-[#1A2942] tabular-nums whitespace-nowrap">
                        {formatCompactMT(course.monthlyPotential)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Card 2: Últimos Movimentos de Tesouraria */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
          <DashboardCardHeader
            title="Últimos Movimentos"
            icon={<Receipt className="w-4 h-4 text-[#9A7A32]" strokeWidth={2} />}
            iconBgClass="bg-[#B59449]/15"
            actionLabel="Ver todos"
            onAction={() => onNavigate?.('treasury')}
          />

          {stats.recentTransactions.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Ainda sem movimentos de caixa.
            </p>
          ) : (
            <div className="space-y-3">
              {stats.recentTransactions.map((tx) => {
                const name = tx.student?.fullName ?? tx.description;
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
                        {getInitials(name)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 truncate">{name}</p>
                        <p className="text-[11px] text-slate-400 truncate whitespace-nowrap">
                          {tx.receiptNumber}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCurrencyMT(tx.amount)}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          isIncome
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {isIncome ? 'Entrada' : 'Saída'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Card 3: Estado de Propinas & Distribuição por Turno */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <DashboardCardHeader
              title="Propinas & Turnos"
              icon={<Users className="w-4 h-4 text-[#1A2942]" strokeWidth={2} />}
              iconBgClass="bg-[#1A2942]/10"
              actionLabel="Gerir"
              onAction={() => onNavigate?.('tuition')}
            />

            <div className="space-y-3">
              {[
                {
                  label: 'Propinas Pagas',
                  count: stats.paidTuitionsCount,
                  barColor: '#1A2942',
                  badgeClass: 'bg-emerald-50 text-emerald-700',
                },
                {
                  label: 'Propinas Pendentes',
                  count: stats.pendingTuitionsCount,
                  barColor: '#B59449',
                  badgeClass: 'bg-amber-50 text-amber-700',
                },
                {
                  label: 'Propinas em Atraso',
                  count: stats.overdueTuitionsCount,
                  barColor: '#DC2626',
                  badgeClass: 'bg-rose-50 text-rose-700',
                },
              ].map((item) => {
                const pct =
                  tuitions.length > 0 ? Math.round((item.count / tuitions.length) * 100) : 0;
                return (
                  <div key={item.label}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-slate-600 font-medium">{item.label}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${item.badgeClass}`}>
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: item.barColor }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Alunos por Turno
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(stats.shifts.length > 0 ? stats.shifts.slice(0, 3) : [['Manhã', 0]]).map(
                ([shift, count]) => (
                  <div
                    key={String(shift)}
                    className="rounded-xl bg-[#F7F9FC] border border-slate-200/70 px-2.5 py-2 text-center"
                  >
                    <p className="text-sm font-bold text-[#1A2942] tabular-nums">{count}</p>
                    <p className="text-[10px] text-slate-500 truncate">{shift}</p>
                  </div>
                ),
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
