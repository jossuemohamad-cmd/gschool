import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Pencil, Plus } from 'lucide-react';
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

export function WamirTuitionPage(): JSX.Element {
  const queryClient = useQueryClient();
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<WamirCourseItem | null>(null);
  const [courseName, setCourseName] = useState('');
  const [courseFee, setCourseFee] = useState('1550.00');
  const [courseDuration, setCourseDuration] = useState('');

  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<WamirClassItem | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [className, setClassName] = useState('');
  const [classShift, setClassShift] = useState('Manhã');
  const [academicYear, setAcademicYear] = useState(String(new Date().getFullYear()));
  const [monthlyFee, setMonthlyFee] = useState('');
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

  const saveCourseMutation = useMutation({
    mutationFn: () =>
      editingCourse
        ? apiFetch(`/wamir/courses/${editingCourse.id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              name: courseName,
              monthlyTuitionFee: courseFee,
              durationMonths: courseDuration ? Number.parseInt(courseDuration, 10) : null,
            }),
          })
        : apiFetch('/wamir/courses', {
            method: 'POST',
            body: JSON.stringify({
              name: courseName,
              monthlyTuitionFee: courseFee,
              durationMonths: courseDuration ? Number.parseInt(courseDuration, 10) : undefined,
            }),
          }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
      setCourseModalOpen(false);
      setEditingCourse(null);
      setCourseName('');
      setCourseDuration('');
      setErrorMsg(null);
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const createClassMutation = useMutation({
    mutationFn: () =>
      apiFetch('/wamir/classes', {
        method: 'POST',
        body: JSON.stringify({
          courseId: selectedCourseId,
          name: className,
          shift: classShift || undefined,
          academicYear: Number.parseInt(academicYear, 10),
          monthlyTuitionFee: monthlyFee || undefined,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
      setClassModalOpen(false);
      setClassName('');
      setMonthlyFee('');
      setErrorMsg(null);
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const updateClassMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/wamir/classes/${editingClass!.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          courseId: selectedCourseId,
          name: className,
          shift: classShift || null,
          academicYear: Number.parseInt(academicYear, 10),
          monthlyTuitionFee: monthlyFee || undefined,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
      setEditingClass(null);
      setClassName('');
      setErrorMsg(null);
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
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
    { key: 'student', header: 'Aluno', render: (t) => `${t.student.studentCode} — ${t.student.fullName}` },
    { key: 'course', header: 'Curso', render: (t) => t.student.schoolClass.course?.name ?? '—' },
    {
      key: 'class',
      header: 'Turma',
      render: (t) =>
        `${t.student.schoolClass.name}${t.student.schoolClass.shift ? ` (${t.student.schoolClass.shift})` : ''}`,
    },
    { key: 'month', header: 'Mês', render: (t) => t.referenceMonth },
    { key: 'due', header: 'Vencimento', render: (t) => formatDateMZ(t.dueDate) },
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
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline"
            >
              <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Factura</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400">
              {t.paidDate ? `Pago em ${formatDateMZ(t.paidDate)}` : 'Isento'}
            </span>
            <button
              type="button"
              onClick={() =>
                void downloadAuthenticatedFile(`/wamir/tuition/${t.id}/invoice`)
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:underline"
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
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline"
              >
                <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Recibo</span>
              </button>
            ) : null}
          </div>
        ),
    },
  ];

  function handleCreateClass(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    createClassMutation.mutate();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Cursos, Turmas &amp; Propinas</h2>
          <p className="text-xs text-slate-500">
            {courses.length} curso(s) e {classes.length} turma(s) registada(s). A cobrança exige Caixa Diário aberto.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setEditingCourse(null);
              setCourseName('');
              setCourseFee('1550.00');
              setCourseDuration('');
              setErrorMsg(null);
              setCourseModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Novo Curso</span>
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              const firstCourse = courses[0];
              setEditingClass(null);
              setSelectedCourseId(firstCourse?.id ?? '');
              setClassName('');
              setClassShift('Manhã');
              setAcademicYear(String(new Date().getFullYear()));
              setMonthlyFee(firstCourse?.monthlyTuitionFee ?? '');
              setErrorMsg(null);
              setClassModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Nova Turma</span>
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
            Cursos ({courses.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {courses.map((course) => (
              <div
                key={course.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-slate-200 bg-slate-50 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 truncate">{course.name}</p>
                  <p className="text-slate-500 tabular-nums">
                    {formatCurrencyMT(course.monthlyTuitionFee)}/mês • {course._count?.classes ?? 0} turma(s)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCourse(course);
                    setCourseName(course.name);
                    setCourseFee(course.monthlyTuitionFee);
                    setCourseDuration(course.durationMonths ? String(course.durationMonths) : '');
                    setErrorMsg(null);
                  }}
                  className="p-1.5 text-slate-500 hover:text-blue-900 rounded hover:bg-slate-200 shrink-0"
                  title="Editar curso"
                >
                  <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
            Turmas ({classes.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {classes.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-slate-200 bg-slate-50 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 truncate">
                    {c.course?.name ?? 'Curso'} — {c.name}
                  </p>
                  <p className="text-slate-500 tabular-nums">
                    {c.shift ? `${c.shift} • ` : ''}{c.academicYear} • {formatCurrencyMT(c.monthlyTuitionFee)}/mês
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingClass(c);
                    setSelectedCourseId(c.courseId);
                    setClassName(c.name);
                    setClassShift(c.shift ?? 'Manhã');
                    setAcademicYear(String(c.academicYear));
                    setMonthlyFee(c.monthlyTuitionFee);
                    setErrorMsg(null);
                  }}
                  className="p-1.5 text-slate-500 hover:text-blue-900 rounded hover:bg-slate-200 shrink-0"
                  title="Editar turma"
                >
                  <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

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
        open={courseModalOpen || Boolean(editingCourse)}
        onClose={() => {
          setCourseModalOpen(false);
          setEditingCourse(null);
          setErrorMsg(null);
        }}
        title={editingCourse ? 'Editar Curso' : 'Criar Novo Curso'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveCourseMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            label="Nome do Curso"
            placeholder="Ex.: Informática"
            value={courseName}
            onChange={(e) => setCourseName(e.target.value)}
            required
          />
          <Input
            label="Propina Mensal Padrão (MT)"
            type="number"
            step="0.01"
            placeholder="Ex.: 1550.00"
            value={courseFee}
            onChange={(e) => setCourseFee(e.target.value)}
            required
          />
          <Input
            label="Duração em Meses (Opcional)"
            type="number"
            min={1}
            max={120}
            placeholder="Ex.: 6"
            value={courseDuration}
            onChange={(e) => setCourseDuration(e.target.value)}
          />
          {errorMsg ? (
            <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setCourseModalOpen(false);
                setEditingCourse(null);
                setErrorMsg(null);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={saveCourseMutation.isPending}>
              Guardar Curso
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={classModalOpen || Boolean(editingClass)}
        onClose={() => {
          setClassModalOpen(false);
          setEditingClass(null);
          setErrorMsg(null);
        }}
        title={editingClass ? 'Editar Turma' : 'Criar Nova Turma'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (editingClass) {
              updateClassMutation.mutate();
            } else {
              handleCreateClass(e);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Curso</label>
            <select
              value={selectedCourseId}
              onChange={(e) => {
                const nextCourseId = e.target.value;
                setSelectedCourseId(nextCourseId);
                const found = courses.find((cr) => cr.id === nextCourseId);
                if (found && !editingClass) {
                  setMonthlyFee(found.monthlyTuitionFee);
                }
              }}
              required
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="">Seleccionar curso...</option>
              {courses.map((cr) => (
                <option key={cr.id} value={cr.id}>
                  {cr.name} ({formatCurrencyMT(cr.monthlyTuitionFee)}/mês)
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Nome da Turma (ex.: Turma A)"
              placeholder="Ex.: Turma A"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              required
            />
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Turno</label>
              <select
                value={classShift}
                onChange={(e) => setClassShift(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="Manhã">Manhã</option>
                <option value="Tarde">Tarde</option>
                <option value="Noite">Noite</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Ano Lectivo"
              type="number"
              placeholder="Ex.: 2026"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              required
            />
            <Input
              label="Propina Mensal (MT) — herdada do curso"
              type="number"
              step="0.01"
              placeholder="Herdada do curso"
              value={monthlyFee}
              onChange={(e) => setMonthlyFee(e.target.value)}
            />
          </div>
          {errorMsg ? (
            <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setClassModalOpen(false);
                setEditingClass(null);
                setErrorMsg(null);
              }}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={createClassMutation.isPending || updateClassMutation.isPending}
            >
              Guardar Turma
            </Button>
          </div>
        </form>
      </Modal>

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
