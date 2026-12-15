import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, FileText, MessageCircle, Upload } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Input } from '../../components/ui/Input';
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

function computeTuitionBreakdown(t: WamirTuitionItem): {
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

function buildWhatsAppReminderUrl(t: WamirTuitionItem): string {
  const digits = t.student.guardianPhone.replace(/\D/g, '');
  const intlPhone = digits.startsWith('258') ? digits : `258${digits}`;
  const { remaining } = computeTuitionBreakdown(t);
  const message =
    `Exmo(a). Sr(a). ${t.student.guardianName},\n\n` +
    `Lembramos que a propina referente ao mês ${t.referenceMonth} do(a) estudante *${t.student.fullName}* (${t.student.studentCode}) ` +
    `encontra-se com saldo pendente de *${formatCurrencyMT(remaining)}* (vencimento: ${formatDateMZ(t.dueDate)}).\n\n` +
    `Pode regularizar na Tesouraria da *Wamir International School* (Numerário, M-Pesa, e-Mola ou Transferência Bancária).\n` +
    `Com os melhores cumprimentos,\nTesouraria — Wamir International School`;
  return `https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`;
}

async function uploadProofFile(file: File): Promise<string> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await apiFetch<{ url: string }>('/storage/upload?folder=wamir-comprovativos', {
    method: 'POST',
    body: formData,
  });
  return res.url;
}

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
  const [payAmount, setPayAmount] = useState('');
  const [payFine, setPayFine] = useState('0.00');
  const [payReference, setPayReference] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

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
      apiFetch<{ created: number }>('/wamir/tuition/generate', {
        method: 'POST',
        body: JSON.stringify({
          referenceMonth: refMonth,
          dueDate: `${refMonth}-10`,
          classId: filterClassId || undefined,
        }),
      }),
    onSuccess: (res) => {
      setErrorMsg(null);
      setInfoMsg(`${res.created} propina(s) gerada(s) para ${refMonth} (bolsas aplicadas automaticamente).`);
      void queryClient.invalidateQueries({ queryKey: ['wamir', 'tuitions'] });
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const applyFinesMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ updated: number }>('/wamir/tuition/apply-fines', {
        method: 'POST',
        body: JSON.stringify({ finePercent: 10 }),
      }),
    onSuccess: (res) => {
      setErrorMsg(null);
      setInfoMsg(`Multa automática de 10% aplicada em ${res.updated} propina(s) vencida(s).`);
      void queryClient.invalidateQueries({ queryKey: ['wamir', 'tuitions'] });
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const payMutation = useMutation({
    mutationFn: async (tuitionId: string) => {
      let proofUrl: string | undefined;
      if (proofFile) {
        proofUrl = await uploadProofFile(proofFile);
      }
      return apiFetch(`/wamir/tuition/${tuitionId}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          paymentMethod: payMethod,
          paidAmount: payAmount || undefined,
          fineAmount: payFine || undefined,
          paymentReference: payReference.trim() || undefined,
          proofUrl,
        }),
      });
    },
    onSuccess: () => {
      setErrorMsg(null);
      setInfoMsg('Pagamento registado com sucesso e lançado no Caixa Diário.');
      setConfirmAction(null);
      setProofFile(null);
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
    },
    onError: (err) => {
      setConfirmAction(null);
      if (err instanceof ApiError || err instanceof Error) setErrorMsg(err.message);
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

  const openPayModal = (t: WamirTuitionItem): void => {
    const { fine, remaining } = computeTuitionBreakdown(t);
    setPayMethod('Numerário');
    setPayAmount(remaining.toFixed(2));
    setPayFine(fine.toFixed(2));
    setPayReference(t.paymentReference ?? '');
    setProofFile(null);
    setConfirmAction({ type: 'pay', tuition: t });
  };

  const columns: Array<ColumnDef<WamirTuitionItem>> = [
    {
      key: 'code',
      header: 'Código',
      render: (t) => <span className="font-medium whitespace-nowrap">{t.student.studentCode}</span>,
    },
    { key: 'student', header: 'Aluno', render: (t) => t.student.fullName },
    { key: 'course', header: 'Curso', render: (t) => t.student.schoolClass.course?.name ?? '—' },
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
      header: 'Valor / Saldo',
      align: 'right',
      render: (t) => {
        const { net, discount, fine, paid, remaining } = computeTuitionBreakdown(t);
        return (
          <div className="text-right whitespace-nowrap">
            <p className="font-semibold text-slate-900">{formatCurrencyMT(net)}</p>
            {discount > 0 ? (
              <p className="text-[11px] text-emerald-700">Bolsa: -{formatCurrencyMT(discount)}</p>
            ) : null}
            {fine > 0 ? (
              <p className="text-[11px] text-rose-600">Multa: +{formatCurrencyMT(fine)}</p>
            ) : null}
            {paid > 0 && remaining > 0 ? (
              <p className="text-[11px] text-[#1A2942] font-medium">
                Pago: {formatCurrencyMT(paid)} • Saldo: {formatCurrencyMT(remaining)}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Estado',
      render: (t) => {
        const cfg = STATUS_BADGE[t.status];
        const { paid, remaining } = computeTuitionBreakdown(t);
        return (
          <div className="flex flex-col gap-1 items-start">
            <Badge variant={cfg.variant}>{cfg.label}</Badge>
            {paid > 0 && remaining > 0 ? (
              <span className="text-[10px] font-semibold text-[#9A7A32] bg-[#B59449]/15 px-1.5 py-0.5 rounded">
                Parcial
              </span>
            ) : null}
          </div>
        );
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
              onClick={() => openPayModal(t)}
              disabled={payMutation.isPending}
            >
              Liquidar
            </Button>
            <a
              href={buildWhatsAppReminderUrl(t)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 text-xs font-medium whitespace-nowrap"
              title={`Enviar lembrete WhatsApp para ${t.student.guardianName}`}
            >
              <MessageCircle className="w-3.5 h-3.5" strokeWidth={2} />
              <span>WhatsApp</span>
            </a>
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
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1A2942] hover:underline whitespace-nowrap"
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
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1A2942] hover:underline whitespace-nowrap"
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
            Controlo mensal com bolsas/descontos, multas automáticas, pagamentos parciais e cobrança via WhatsApp.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => applyFinesMutation.mutate()}
            disabled={applyFinesMutation.isPending}
          >
            <AlertTriangle className="w-4 h-4 text-amber-600" strokeWidth={1.75} />
            Aplicar Multas (10%)
          </Button>
          <Button onClick={() => generateMutation.mutate()} disabled={generateMutation.isPending}>
            Gerar Propinas ({refMonth})
          </Button>
        </div>
      </div>

      {errorMsg ? (
        <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
          {errorMsg}
        </div>
      ) : null}

      {infoMsg ? (
        <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
          {infoMsg}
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
        title="Registar Pagamento de Propina (Total ou Parcial)"
      >
        {confirmAction?.type === 'pay' ? (
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
              <p>
                <strong>Aluno:</strong> {confirmAction.tuition.student.fullName} (
                {confirmAction.tuition.student.studentCode})
              </p>
              <p>
                <strong>Mês:</strong> {confirmAction.tuition.referenceMonth} •{' '}
                <strong>Saldo em dívida:</strong>{' '}
                <span className="font-bold text-[#1A2942]">
                  {formatCurrencyMT(computeTuitionBreakdown(confirmAction.tuition).remaining)}
                </span>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Valor a Pagar Agora (MT)"
                type="number"
                step="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                required
              />
              <Input
                label="Multa por Atraso (MT)"
                type="number"
                step="0.01"
                value={payFine}
                onChange={(e) => setPayFine(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  <option value="M-Pesa">M-Pesa</option>
                  <option value="e-Mola">e-Mola</option>
                  <option value="Transferência Bancária">Transferência Bancária</option>
                  <option value="POS / Cartão">POS / Cartão</option>
                </select>
              </div>
              <Input
                label="Ref. M-Pesa / e-Mola / Talão"
                placeholder="Ex.: MP261215.1234"
                value={payReference}
                onChange={(e) => setPayReference(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Comprovativo (Opcional — PDF ou Imagem)
              </label>
              <label className="flex items-center gap-2 px-3 py-2 rounded-md border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer text-xs text-slate-600">
                <Upload className="w-4 h-4 text-slate-500" strokeWidth={1.75} />
                <span className="truncate">
                  {proofFile ? proofFile.name : 'Anexar comprovativo de transferência / M-Pesa'}
                </span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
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
