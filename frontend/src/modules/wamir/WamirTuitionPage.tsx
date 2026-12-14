import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { ApiError, apiFetch, downloadAuthenticatedFile } from '../../lib/api';
import type { BadgeVariant } from '../../types/common';
import { formatCurrencyMT, formatDateMZ } from '../../utils/formatters';
import type {
  WamirClassItem,
  WamirCourseItem,
  WamirTuitionItem,
  WamirTuitionStatus,
} from './wamir.types';

const STATUS_BADGE: Record<WamirTuitionStatus, { label: string; variant: BadgeVariant }> = {
  PAID: { label: 'Pago', variant: 'success' },
  PENDING: { label: 'Pendente', variant: 'warning' },
  OVERDUE: { label: 'Em Atraso', variant: 'error' },
  EXEMPT: { label: 'Isento', variant: 'neutral' },
};

export function WamirTuitionPage(): JSX.Element {
  const queryClient = useQueryClient();
  const [refMonth, setRefMonth] = useState(new Date().toISOString().slice(0, 7));
  const [filterCourseId, setFilterCourseId] = useState('');
  const [filterClassId, setFilterClassId] = useState('');
  const [filterStatus, setFilterStatus] = useState<WamirTuitionStatus | ''>('');
  const [confirmAction, setConfirmAction] = useState<{
    type: 'pay' | 'exempt';
    tuition: WamirTuitionItem;
  } | null>(null);
  const [payMethod, setPayMethod] = useState('Numerário');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: courses = [] } = useQuery({
    queryKey: ['wamir', 'courses'],
    queryFn: () => apiFetch<WamirCourseItem[]>('/wamir/courses'),
  });

  const { data: classes = [] } = useQuery({
    queryKey: ['wamir', 'classes'],
    queryFn: () => apiFetch<WamirClassItem[]>('/wamir/classes'),
  });

  const { data: tuitions = [] } = useQuery({
    queryKey: ['wamir', 'tuitions', refMonth, filterCourseId, filterClassId, filterStatus],
    queryFn: () => {
      const params = new URLSearchParams();
      if (refMonth) params.set('referenceMonth', refMonth);
      if (filterCourseId) params.set('courseId', filterCourseId);
      if (filterClassId) params.set('classId', filterClassId);
      if (filterStatus) params.set('status', filterStatus);
      return apiFetch<WamirTuitionItem[]>(`/wamir/tuition?${params.toString()}`);
    },
  });

  const generateMutation = useMutation({
    mutationFn: () =>
      apiFetch('/wamir/tuition/generate', {
        method: 'POST',
        body: JSON.stringify({
          referenceMonth: refMonth,
          dueDate: `${refMonth}-10`,
          classId: filterClassId || undefined,
        }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['wamir', 'tuitions'] }),
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const payMutation = useMutation({
    mutationFn: (tuitionId: string) =>
      apiFetch(`/wamir/tuition/${tuitionId}/pay`, {
        method: 'POST',
        body: JSON.stringify({ paymentMethod: payMethod }),
      }),
    onSuccess: () => {
      setErrorMsg(null);
      setConfirmAction(null);
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
    },
    onError: (err) => {
      setConfirmAction(null);
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const exemptMutation = useMutation({
    mutationFn: (tuitionId: string) =>
      apiFetch(`/wamir/tuition/${tuitionId}/exempt`, {
        method: 'PATCH',
      }),
    onSuccess: () => {
      setErrorMsg(null);
      setConfirmAction(null);
      void queryClient.invalidateQueries({ queryKey: ['wamir', 'tuitions'] });
    },
    onError: (err) => {
      setConfirmAction(null);
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const columns: Array<ColumnDef<WamirTuitionItem>> = [
    {
      key: 'code',
      header: 'Código',
      render: (t) => <span className="font-medium whitespace-nowrap">{t.student.studentCode}</span>,
    },
    { key: 'student', header: 'Aluno', render: (t) => t.student.fullName },
    { key: 'course', header: 'Curso', render: (t) => t.student.schoolClass.course?.name ?? '—' },
    {
      key: 'class',
      header: 'Turma',
      render: (t) => (
        <span className="whitespace-nowrap">
          {t.student.schoolClass.name}
          {t.student.schoolClass.shift ? ` (${t.student.schoolClass.shift})` : ''}
        </span>
      ),
    },
    {
      key: 'month',
      header: 'Mês',
      render: (t) => <span className="whitespace-nowrap">{t.referenceMonth}</span>,
    },
    {
      key: 'due',
      header: 'Vencimento',
      render: (t) => <span className="whitespace-nowrap">{formatDateMZ(t.dueDate)}</span>,
    },
    {
      key: 'amount',
      header: 'Valor',
      align: 'right',
      render: (t) => formatCurrencyMT(t.amount),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (t) => {
        const cfg = STATUS_BADGE[t.status];
        return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
      },
    },
    {
      key: 'actions',
      header: 'Acções',
      render: (t) =>
        t.status === 'PENDING' || t.status === 'OVERDUE' ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              className="h-8 px-2.5 text-xs"
              onClick={() => {
                setPayMethod('Numerário');
                setConfirmAction({ type: 'pay', tuition: t });
              }}
              disabled={payMutation.isPending}
            >
              Liquidar
            </Button>
            <Button
              variant="secondary"
              className="h-8 px-2.5 text-xs"
              onClick={() => setConfirmAction({ type: 'exempt', tuition: t })}
              disabled={exemptMutation.isPending}
            >
              Isentar
            </Button>
            <button
              type="button"
              onClick={() =>
                void downloadAuthenticatedFile(`/wamir/tuition/${t.id}/invoice`)
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Factura</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400 whitespace-nowrap">
              {t.paidDate ? `Pago em ${formatDateMZ(t.paidDate)}` : 'Isento'}
            </span>
            <button
              type="button"
              onClick={() =>
                void downloadAuthenticatedFile(`/wamir/tuition/${t.id}/invoice`)
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:underline whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Factura</span>
            </button>
            {t.invoiceId && !t.invoiceId.startsWith('FAC-WAM-') ? (
              <button
                type="button"
                onClick={() =>
                  void downloadAuthenticatedFile(
                    `/wamir/treasury/transactions/${t.invoiceId}/receipt`,
                  )
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Recibo</span>
              </button>
            ) : null}
          </div>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Gestão de Propinas</h2>
          <p className="text-xs text-slate-500">
            Controlo mensal por aluno, curso e turma. A cobrança exige Caixa Diário aberto.
          </p>
        </div>
        <Button onClick={() => generateMutation.mutate()} disabled={generateMutation.isPending}>
          Gerar Propinas ({refMonth})
        </Button>
      </div>

      {errorMsg ? (
        <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
          {errorMsg}
        </div>
      ) : null}

      <DataTable
        columns={columns}
        data={tuitions}
        keyExtractor={(t) => t.id}
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={refMonth}
              onChange={(e) => setRefMonth(e.target.value)}
              className="h-10 px-3 rounded-md border border-slate-300 text-sm bg-white"
              aria-label="Filtrar por mês"
            />
            <select
              value={filterCourseId}
              onChange={(e) => {
                setFilterCourseId(e.target.value);
                setFilterClassId('');
              }}
              className="h-10 px-3 rounded-md border border-slate-300 text-sm bg-white"
              aria-label="Filtrar por curso"
            >
              <option value="">Todos os Cursos</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.name}
                </option>
              ))}
            </select>
            <select
              value={filterClassId}
              onChange={(e) => setFilterClassId(e.target.value)}
              className="h-10 px-3 rounded-md border border-slate-300 text-sm bg-white"
              aria-label="Filtrar por turma"
            >
              <option value="">Todas as Turmas</option>
              {classes
                .filter((c) => !filterCourseId || c.courseId === filterCourseId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.course?.name ?? 'Curso'} — {c.name} ({c.academicYear})
                  </option>
                ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as WamirTuitionStatus | '')}
              className="h-10 px-3 rounded-md border border-slate-300 text-sm bg-white"
              aria-label="Filtrar por estado"
            >
              <option value="">Todos os Estados</option>
              <option value="PAID">Pago</option>
              <option value="PENDING">Pendente</option>
              <option value="OVERDUE">Em Atraso</option>
              <option value="EXEMPT">Isento</option>
            </select>
          </div>
        }
      />

      <Modal
        open={confirmAction?.type === 'pay'}
        onClose={() => setConfirmAction(null)}
        title="Confirmar Pagamento de Propina"
      >
        {confirmAction?.type === 'pay' ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Confirma o recebimento de{' '}
              <strong>{formatCurrencyMT(confirmAction.tuition.amount)}</strong> referente à
              propina <strong>{confirmAction.tuition.referenceMonth}</strong> de{' '}
              <strong>{confirmAction.tuition.student.fullName}</strong>?
            </p>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Método de Pagamento
              </label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="Numerário">Numerário</option>
                <option value="Transferência Bancária">Transferência Bancária</option>
                <option value="M-Pesa">M-Pesa</option>
                <option value="e-Mola">e-Mola</option>
                <option value="POS / Cartão">POS / Cartão</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirmAction(null)}>
                Cancelar
              </Button>
              <Button
                onClick={() => payMutation.mutate(confirmAction.tuition.id)}
                disabled={payMutation.isPending}
              >
                {payMutation.isPending ? 'A processar...' : 'Confirmar Pagamento'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmModal
        open={confirmAction?.type === 'exempt'}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction?.type === 'exempt') {
            exemptMutation.mutate(confirmAction.tuition.id);
          }
        }}
        title="Confirmar Isenção de Propina"
        message={
          confirmAction
            ? `Tem a certeza que pretende isentar a propina ${confirmAction.tuition.referenceMonth} (${formatCurrencyMT(confirmAction.tuition.amount)}) de ${confirmAction.tuition.student.fullName}?`
            : ''
        }
        confirmLabel="Confirmar Isenção"
        variant="danger"
        loading={exemptMutation.isPending}
      />
    </div>
  );
}
