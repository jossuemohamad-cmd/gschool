import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Package,
  Plus,
  ShoppingBag,
  Users,
  Wallet,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { ApiError, apiFetch } from '../../lib/api';
import { getUserPermissions } from '../../lib/rbac';
import { useAuth } from '../auth/AuthContext';
import { formatCurrencyMT } from '../../utils/formatters';
import type {
  WamirAttendanceItem,
  WamirAttendanceStatus,
  WamirClassItem,
  WamirInventoryItem,
  WamirStudentItem,
  WamirTrainerItem,
} from './wamir.types';
import { WAMIR_PAYMENT_METHODS } from './wamir.utils';

type OpsTab = 'attendance' | 'trainers' | 'inventory';

export function WamirSchoolOpsPage(): JSX.Element {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const perms = user ? getUserPermissions(user) : null;
  const canManageAttendance = perms?.canManageAttendance ?? true;
  const canManageCash = perms?.canManageCash ?? true;
  const [tab, setTab] = useState<OpsTab>(canManageAttendance ? 'attendance' : 'inventory');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // ---- Assiduidade state ----
  const [selectedClassId, setSelectedClassId] = useState('');
  const [attendanceDate, setAttendanceDate] = useState(new Date().toISOString().slice(0, 10));
  const [statusMap, setStatusMap] = useState<Record<string, WamirAttendanceStatus>>({});

  // ---- Formadores state ----
  const [trainerModalOpen, setTrainerModalOpen] = useState(false);
  const [trainerName, setTrainerName] = useState('');
  const [trainerPhone, setTrainerPhone] = useState('');
  const [trainerEmail, setTrainerEmail] = useState('');
  const [trainerSpecialty, setTrainerSpecialty] = useState('');
  const [trainerFee, setTrainerFee] = useState('15000.00');
  const [payTrainerTarget, setPayTrainerTarget] = useState<WamirTrainerItem | null>(null);
  const [payTrainerMonth, setPayTrainerMonth] = useState(new Date().toISOString().slice(0, 7));
  const [payTrainerMethod, setPayTrainerMethod] = useState('Transferência Bancária');
  const [payTrainerAmount, setPayTrainerAmount] = useState('');
  const [payTrainerRef, setPayTrainerRef] = useState('');

  // ---- Inventário state ----
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [invName, setInvName] = useState('');
  const [invCategory, setInvCategory] = useState('MANUAL');
  const [invPrice, setInvPrice] = useState('500.00');
  const [invStock, setInvStock] = useState('20');
  const [invMinStock, setInvMinStock] = useState('5');
  const [sellTarget, setSellTarget] = useState<WamirInventoryItem | null>(null);
  const [sellQty, setSellQty] = useState('1');
  const [sellStudentId, setSellStudentId] = useState('');
  const [sellMethod, setSellMethod] = useState('Numerário');
  const [sellRef, setSellRef] = useState('');

  const { data: classes = [] } = useQuery({
    queryKey: ['wamir', 'classes'],
    queryFn: () => apiFetch<WamirClassItem[]>('/wamir/classes'),
  });

  const { data: students = [] } = useQuery({
    queryKey: ['wamir', 'students'],
    queryFn: () => apiFetch<WamirStudentItem[]>('/wamir/students'),
  });

  const effectiveClassId = selectedClassId || classes[0]?.id || '';
  const classStudents = students.filter((s) => s.classId === effectiveClassId);

  const { data: attendanceData } = useQuery({
    queryKey: ['wamir', 'attendance', effectiveClassId, attendanceDate],
    queryFn: () =>
      apiFetch<{ records: WamirAttendanceItem[]; absenceCounts: Record<string, number> }>(
        `/wamir/ops/attendance?classId=${effectiveClassId}&date=${attendanceDate}`,
      ),
    enabled: Boolean(effectiveClassId),
  });

  useEffect(() => {
    const next: Record<string, WamirAttendanceStatus> = {};
    for (const s of classStudents) {
      next[s.id] = 'PRESENT';
    }
    if (attendanceData?.records) {
      for (const r of attendanceData.records) {
        next[r.studentId] = r.status;
      }
    }
    setStatusMap(next);
  }, [effectiveClassId, attendanceDate, attendanceData, students.length]);

  const { data: trainers = [] } = useQuery({
    queryKey: ['wamir', 'trainers'],
    queryFn: () => apiFetch<WamirTrainerItem[]>('/wamir/ops/trainers'),
  });

  const { data: inventory = [] } = useQuery({
    queryKey: ['wamir', 'inventory'],
    queryFn: () => apiFetch<WamirInventoryItem[]>('/wamir/ops/inventory'),
  });

  const saveAttendanceMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ saved: number }>('/wamir/ops/attendance/batch', {
        method: 'POST',
        body: JSON.stringify({
          classId: effectiveClassId,
          date: attendanceDate,
          records: classStudents.map((s) => ({
            studentId: s.id,
            status: statusMap[s.id] ?? 'PRESENT',
          })),
        }),
      }),
    onSuccess: (res) => {
      setErrorMsg(null);
      setInfoMsg(`Chamada registada com sucesso (${res.saved} aluno(s)).`);
      void queryClient.invalidateQueries({ queryKey: ['wamir', 'attendance'] });
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const createTrainerMutation = useMutation({
    mutationFn: () =>
      apiFetch('/wamir/ops/trainers', {
        method: 'POST',
        body: JSON.stringify({
          fullName: trainerName,
          phone: trainerPhone,
          email: trainerEmail || undefined,
          specialty: trainerSpecialty,
          monthlyFee: trainerFee,
        }),
      }),
    onSuccess: () => {
      setTrainerModalOpen(false);
      setTrainerName('');
      setTrainerPhone('');
      setTrainerEmail('');
      setTrainerSpecialty('');
      setErrorMsg(null);
      setInfoMsg('Formador registado com sucesso.');
      void queryClient.invalidateQueries({ queryKey: ['wamir', 'trainers'] });
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const payTrainerMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/wamir/ops/trainers/${payTrainerTarget!.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          referenceMonth: payTrainerMonth,
          paymentMethod: payTrainerMethod,
          amount: payTrainerAmount || undefined,
          paymentReference: payTrainerRef.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      setPayTrainerTarget(null);
      setErrorMsg(null);
      setInfoMsg('Honorários pagos e lançados na Tesouraria.');
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
    },
    onError: (err) => {
      setPayTrainerTarget(null);
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const createInvMutation = useMutation({
    mutationFn: () =>
      apiFetch('/wamir/ops/inventory', {
        method: 'POST',
        body: JSON.stringify({
          name: invName,
          category: invCategory,
          unitPrice: invPrice,
          stockQty: Number.parseInt(invStock, 10),
          minStock: Number.parseInt(invMinStock, 10),
        }),
      }),
    onSuccess: () => {
      setInvModalOpen(false);
      setInvName('');
      setErrorMsg(null);
      setInfoMsg('Artigo adicionado ao inventário.');
      void queryClient.invalidateQueries({ queryKey: ['wamir', 'inventory'] });
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const sellInvMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/wamir/ops/inventory/${sellTarget!.id}/sell`, {
        method: 'POST',
        body: JSON.stringify({
          quantity: Number.parseInt(sellQty, 10),
          paymentMethod: sellMethod,
          studentId: sellStudentId || undefined,
          paymentReference: sellRef.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      setSellTarget(null);
      setErrorMsg(null);
      setInfoMsg('Venda registada com baixa automática no stock e recibo emitido no Caixa.');
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
    },
    onError: (err) => {
      setSellTarget(null);
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const trainerColumns: Array<ColumnDef<WamirTrainerItem>> = [
    {
      key: 'code',
      header: 'Código',
      render: (t) => <span className="font-medium whitespace-nowrap">{t.trainerCode}</span>,
    },
    { key: 'name', header: 'Formador', render: (t) => t.fullName },
    { key: 'specialty', header: 'Especialidade', render: (t) => t.specialty },
    { key: 'phone', header: 'Telefone', render: (t) => <span className="whitespace-nowrap">{t.phone}</span> },
    {
      key: 'fee',
      header: 'Honorário Mensal',
      align: 'right',
      render: (t) => <span className="font-semibold">{formatCurrencyMT(t.monthlyFee)}</span>,
    },
    {
      key: 'actions',
      header: 'Acções',
      render: (t) =>
        canManageCash ? (
          <Button
            className="h-8 px-2.5 text-xs"
            onClick={() => {
              setPayTrainerTarget(t);
              setPayTrainerAmount(t.monthlyFee);
              setPayTrainerRef('');
            }}
          >
            <Wallet className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Pagar Honorários</span>
          </Button>
        ) : (
          <span className="text-xs text-slate-400">Só Tesouraria</span>
        ),
    },
  ];

  const invColumns: Array<ColumnDef<WamirInventoryItem>> = [
    {
      key: 'sku',
      header: 'Código',
      render: (i) => <span className="font-medium whitespace-nowrap">{i.sku}</span>,
    },
    { key: 'name', header: 'Artigo', render: (i) => i.name },
    { key: 'cat', header: 'Categoria', render: (i) => <Badge variant="neutral">{i.category}</Badge> },
    {
      key: 'price',
      header: 'Preço Unit.',
      align: 'right',
      render: (i) => formatCurrencyMT(i.unitPrice),
    },
    {
      key: 'stock',
      header: 'Stock',
      align: 'right',
      render: (i) => (
        <div className="inline-flex items-center gap-1.5">
          <span className="font-semibold tabular-nums">{i.stockQty}</span>
          {i.stockQty <= i.minStock ? (
            <Badge variant="error">Baixo</Badge>
          ) : (
            <Badge variant="success">OK</Badge>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Acções',
      render: (i) => (
        <Button
          className="h-8 px-2.5 text-xs"
          disabled={i.stockQty <= 0}
          onClick={() => {
            setSellTarget(i);
            setSellQty('1');
            setSellStudentId('');
            setSellRef('');
          }}
        >
          <ShoppingBag className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Vender</span>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-xs sm:text-sm text-slate-500">
          Controlo de assiduidade por turma, gestão de formadores e inventário de material didático e uniformes.
        </p>

        <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-medium self-start">
          {(
            [
              ...(canManageAttendance
                ? [{ id: 'attendance' as const, label: 'Assiduidade', icon: ClipboardCheck }]
                : []),
              { id: 'trainers' as const, label: 'Formadores', icon: Users },
              { id: 'inventory' as const, label: 'Material & Stock', icon: Package },
            ]
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  active
                    ? 'bg-[#1A2942] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{item.label}</span>
              </button>
            );
          })}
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

      {/* ABA 1: ASSIDUIDADE */}
      {tab === 'attendance' ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Turma</label>
                <select
                  value={effectiveClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm min-w-[240px]"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.course?.name ?? 'Curso'} — {c.name} ({c.shift ?? c.academicYear})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Data</label>
                <input
                  type="date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
                />
              </div>
            </div>

            <Button
              onClick={() => saveAttendanceMutation.mutate()}
              disabled={saveAttendanceMutation.isPending || classStudents.length === 0}
            >
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
              <span>
                {saveAttendanceMutation.isPending ? 'A guardar...' : 'Guardar Chamada'}
              </span>
            </Button>
          </div>

          {classStudents.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Nenhum aluno matriculado nesta turma.
            </p>
          ) : (
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
              {classStudents.map((s) => {
                const st = statusMap[s.id] ?? 'PRESENT';
                const absences = attendanceData?.absenceCounts?.[s.id] ?? 0;
                return (
                  <div
                    key={s.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xs font-semibold text-[#1A2942] whitespace-nowrap">
                        {s.studentCode}
                      </span>
                      <span className="text-sm font-medium text-slate-800 truncate">
                        {s.fullName}
                      </span>
                      {absences >= 3 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-semibold whitespace-nowrap">
                          <AlertTriangle className="w-3 h-3" />
                          {absences} faltas
                        </span>
                      ) : absences > 0 ? (
                        <span className="text-[11px] text-slate-400 whitespace-nowrap">
                          ({absences} falta(s))
                        </span>
                      ) : null}
                    </div>

                    <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium self-start sm:self-auto">
                      {(
                        [
                          { val: 'PRESENT', label: 'Presente', activeCls: 'bg-emerald-600 text-white' },
                          { val: 'ABSENT', label: 'Falta', activeCls: 'bg-rose-600 text-white' },
                          { val: 'JUSTIFIED', label: 'Justificada', activeCls: 'bg-amber-500 text-white' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => setStatusMap((prev) => ({ ...prev, [s.id]: opt.val }))}
                          className={`px-3 py-1 rounded-md transition-colors ${
                            st === opt.val ? opt.activeCls : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* ABA 2: FORMADORES */}
      {tab === 'trainers' ? (
        <div className="space-y-3">
          <div className="flex justify-end">
            <Button onClick={() => setTrainerModalOpen(true)}>
              <Plus className="w-4 h-4" strokeWidth={1.75} />
              <span>Novo Formador</span>
            </Button>
          </div>
          <DataTable columns={trainerColumns} data={trainers} keyExtractor={(t) => t.id} />
        </div>
      ) : null}

      {/* ABA 3: INVENTÁRIO */}
      {tab === 'inventory' ? (
        <div className="space-y-3">
          <div className="flex justify-end">
            <Button onClick={() => setInvModalOpen(true)}>
              <Plus className="w-4 h-4" strokeWidth={1.75} />
              <span>Novo Artigo / Material</span>
            </Button>
          </div>
          <DataTable columns={invColumns} data={inventory} keyExtractor={(i) => i.id} />
        </div>
      ) : null}

      {/* Modal Novo Formador */}
      <Modal
        open={trainerModalOpen}
        onClose={() => setTrainerModalOpen(false)}
        title="Registar Formador / Docente"
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            createTrainerMutation.mutate();
          }}
          className="space-y-3"
        >
          <Input
            label="Nome Completo"
            placeholder="Ex.: Eng. Paulo Sitoe"
            value={trainerName}
            onChange={(e) => setTrainerName(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Telefone"
              placeholder="Ex.: 84 555 1234"
              value={trainerPhone}
              onChange={(e) => setTrainerPhone(e.target.value)}
              required
            />
            <Input
              label="E-mail (Opcional)"
              type="email"
              value={trainerEmail}
              onChange={(e) => setTrainerEmail(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Especialidade / Curso"
              placeholder="Ex.: Eletricidade Instaladora"
              value={trainerSpecialty}
              onChange={(e) => setTrainerSpecialty(e.target.value)}
              required
            />
            <Input
              label="Honorário Mensal (MT)"
              type="number"
              step="0.01"
              value={trainerFee}
              onChange={(e) => setTrainerFee(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={() => setTrainerModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={createTrainerMutation.isPending}>
              Guardar Formador
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Pagar Formador */}
      <Modal
        open={Boolean(payTrainerTarget)}
        onClose={() => setPayTrainerTarget(null)}
        title={`Pagar Honorários — ${payTrainerTarget?.fullName ?? ''}`}
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            payTrainerMutation.mutate();
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Mês de Referência"
              type="month"
              value={payTrainerMonth}
              onChange={(e) => setPayTrainerMonth(e.target.value)}
              required
            />
            <Input
              label="Valor (MT)"
              type="number"
              step="0.01"
              value={payTrainerAmount}
              onChange={(e) => setPayTrainerAmount(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Método</label>
              <select
                value={payTrainerMethod}
                onChange={(e) => setPayTrainerMethod(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                {WAMIR_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Referência (Opcional)"
              value={payTrainerRef}
              onChange={(e) => setPayTrainerRef(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={() => setPayTrainerTarget(null)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={payTrainerMutation.isPending}>
              Confirmar Pagamento
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Novo Artigo */}
      <Modal
        open={invModalOpen}
        onClose={() => setInvModalOpen(false)}
        title="Adicionar Material Didático / Uniforme"
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            createInvMutation.mutate();
          }}
          className="space-y-3"
        >
          <Input
            label="Nome do Artigo"
            placeholder="Ex.: Manual de Informática / Bata de Culinária"
            value={invName}
            onChange={(e) => setInvName(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Categoria</label>
              <select
                value={invCategory}
                onChange={(e) => setInvCategory(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="MANUAL">Manual Didático</option>
                <option value="UNIFORME">Uniforme / Bata</option>
                <option value="KIT_PRATICO">Kit Prático</option>
                <option value="OUTRO">Outro</option>
              </select>
            </div>
            <Input
              label="Preço Unitário (MT)"
              type="number"
              step="0.01"
              value={invPrice}
              onChange={(e) => setInvPrice(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Quantidade Inicial"
              type="number"
              min="0"
              value={invStock}
              onChange={(e) => setInvStock(e.target.value)}
              required
            />
            <Input
              label="Stock Mínimo (Alerta)"
              type="number"
              min="0"
              value={invMinStock}
              onChange={(e) => setInvMinStock(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={() => setInvModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={createInvMutation.isPending}>
              Guardar Artigo
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Vender Artigo */}
      <Modal
        open={Boolean(sellTarget)}
        onClose={() => setSellTarget(null)}
        title={`Vender Artigo — ${sellTarget?.name ?? ''}`}
      >
        {sellTarget ? (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              sellInvMutation.mutate();
            }}
            className="space-y-3"
          >
            <p className="text-xs text-slate-600">
              Preço unitário: <strong>{formatCurrencyMT(sellTarget.unitPrice)}</strong> • Stock
              disponível: <strong>{sellTarget.stockQty}</strong>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Quantidade"
                type="number"
                min="1"
                max={sellTarget.stockQty}
                value={sellQty}
                onChange={(e) => setSellQty(e.target.value)}
                required
              />
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Método</label>
                <select
                  value={sellMethod}
                  onChange={(e) => setSellMethod(e.target.value)}
                  className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
                >
                  {WAMIR_PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Aluno (Opcional)
              </label>
              <select
                value={sellStudentId}
                onChange={(e) => setSellStudentId(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="">Venda avulsa (sem aluno associado)</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.studentCode} — {s.fullName}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Referência Pagamento (Opcional)"
              value={sellRef}
              onChange={(e) => setSellRef(e.target.value)}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" type="button" onClick={() => setSellTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={sellInvMutation.isPending}>
                Confirmar Venda ({formatCurrencyMT(Number(sellTarget.unitPrice) * (Number(sellQty) || 1))})
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
