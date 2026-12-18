import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DollarSign, Plus, Upload } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { ApiError, apiFetch, uploadStorageFile } from '../../lib/api';
import { formatCurrencyMT, formatDateTimeMZ } from '../../utils/formatters';
import { WAMIR_PAYMENT_METHODS } from './wamir.utils';
import type { WamirCourseItem, WamirDocumentType, WamirTrainerItem } from './wamir.types';

export function WamirHrPage(): JSX.Element {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [payingStaff, setPayingStaff] = useState<WamirTrainerItem | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [roleTitle, setRoleTitle] = useState('Formador');
  const [customRoleInput, setCustomRoleInput] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [docType, setDocType] = useState<WamirDocumentType>('BI');
  const [docNumber, setDocNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [province, setProvince] = useState('Inhambane');
  const [city, setCity] = useState('Vilankulo');
  const [neighborhood, setNeighborhood] = useState('');
  const [email, setEmail] = useState('');
  const [academicLevel, setAcademicLevel] = useState('Superior');
  const [idDocumentUrl, setIdDocumentUrl] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [salaryType, setSalaryType] = useState<'FIXED' | 'HOURLY'>('FIXED');
  const [monthlyFee, setMonthlyFee] = useState('15000');

  const [payRefMonth, setPayRefMonth] = useState(new Date().toISOString().slice(0, 7));
  const [payMethod, setPayMethod] = useState<string>('Transferência Bancária');
  const [payAmount, setPayAmount] = useState('');

  const { data: staff = [] } = useQuery({
    queryKey: ['wamir', 'trainers'],
    queryFn: () => apiFetch<WamirTrainerItem[]>('/wamir/ops/trainers'),
  });

  const { data: courses = [] } = useQuery({
    queryKey: ['wamir', 'courses'],
    queryFn: () => apiFetch<WamirCourseItem[]>('/wamir/courses'),
  });

  const dynamicRoles = useMemo(() => {
    const set = new Set<string>(['Formador', 'Secretaria', 'Contabilista', 'Segurança', 'Limpeza']);
    staff.forEach((s) => {
      if (s.roleTitle) set.add(s.roleTitle);
    });
    if (customRoleInput.trim()) set.add(customRoleInput.trim());
    return Array.from(set);
  }, [staff, customRoleInput]);

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/wamir/ops/trainers', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          roleTitle: customRoleInput.trim() || roleTitle,
          specialty: (customRoleInput.trim() || roleTitle) === 'Formador' ? specialty || 'Geral' : customRoleInput.trim() || roleTitle,
          docType,
          docNumber,
          idDocumentUrl,
          photoUrl,
          phone,
          province,
          city,
          neighborhood,
          email: email || undefined,
          academicLevel,
          salaryType,
          monthlyFee,
        }),
      }),
    onSuccess: () => {
      setConfirmSaveOpen(false);
      setModalOpen(false);
      setNotice('Colaborador cadastrado com sucesso.');
      setFullName('');
      setDocNumber('');
      setPhone('');
      setNeighborhood('');
      setEmail('');
      setIdDocumentUrl('');
      setPhotoUrl('');
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
    },
    onError: (err) => {
      setConfirmSaveOpen(false);
      setErrorMsg(err instanceof ApiError ? err.message : 'Erro ao cadastrar colaborador.');
    },
  });

  const payMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/wamir/ops/trainers/${payingStaff?.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          referenceMonth: payRefMonth,
          paymentMethod: payMethod,
          amount: payAmount || payingStaff?.monthlyFee,
        }),
      }),
    onSuccess: () => {
      setPayingStaff(null);
      setNotice('Salário/honorário pago e registado no Fluxo de Caixa.');
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Erro ao pagar colaborador.'),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter((s) => {
      if (roleFilter && (s.roleTitle ?? 'Formador') !== roleFilter) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.trainerCode.toLowerCase().includes(q) ||
        s.specialty.toLowerCase().includes(q)
      );
    });
  }, [staff, roleFilter, search]);

  const columns: Array<ColumnDef<WamirTrainerItem>> = [
    { key: 'code', header: 'Código', render: (s) => <span className="font-mono font-semibold whitespace-nowrap">{s.trainerCode}</span> },
    {
      key: 'name',
      header: 'Colaborador',
      render: (s) => (
        <div>
          <p className="font-medium text-slate-900">{s.fullName}</p>
          <p className="text-xs text-slate-500">{s.phone} {s.docNumber ? `• ${s.docType ?? 'BI'}: ${s.docNumber}` : ''}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Cargo / Especialidade',
      render: (s) => (
        <div>
          <Badge variant="neutral">{s.roleTitle ?? 'Formador'}</Badge>
          <p className="text-xs text-slate-600 mt-0.5">{s.specialty}</p>
        </div>
      ),
    },
    {
      key: 'salary',
      header: 'Salário / Tipo',
      align: 'right',
      render: (s) => (
        <div>
          <p className="font-semibold text-slate-900">{formatCurrencyMT(s.monthlyFee)}</p>
          <p className="text-[11px] text-slate-500">{s.salaryType === 'HOURLY' ? 'Por Hora' : 'Fixo Mensal'}</p>
        </div>
      ),
    },
    {
      key: 'created',
      header: 'Data / Hora Registo',
      render: (s) => <span className="text-xs text-slate-600">{formatDateTimeMZ(s.createdAt)}</span>,
    },
    {
      key: 'actions',
      header: 'Acções',
      align: 'right',
      render: (s) => (
        <Button
          variant="success"
          className="h-8 px-3 text-xs"
          onClick={() => {
            setPayingStaff(s);
            setPayAmount(s.monthlyFee);
          }}
        >
          <DollarSign className="w-3.5 h-3.5" />
          <span>Pagar Salário</span>
        </Button>
      ),
    },
  ];

  const handleUpload = async (file: File | null, target: 'doc' | 'photo') => {
    if (!file) return;
    const url = await uploadStorageFile(file, target === 'doc' ? 'wamir-rh-docs' : 'wamir-rh-photos');
    if (target === 'doc') setIdDocumentUrl(url);
    else setPhotoUrl(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
        <p className="text-sm text-slate-600">Gestão de Formadores e Funcionários da Wamir</p>
        <Button variant="primary" onClick={() => { setErrorMsg(null); setModalOpen(true); }}>
          <Plus className="w-4 h-4" />
          <span>Novo Colaborador / Formador</span>
        </Button>
      </div>

      {notice ? <div className="p-3 rounded bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{notice}</div> : null}
      {errorMsg && !modalOpen ? <div className="p-3 rounded bg-red-50 border border-red-200 text-sm text-red-700">{errorMsg}</div> : null}

      <DataTable
        columns={columns}
        data={filtered}
        keyExtractor={(s) => s.id}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Pesquisar nome, código ou especialidade..."
        filters={
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm">
            <option value="">Todos os cargos</option>
            {dynamicRoles.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Cadastrar Formador / Funcionário" maxWidthClass="max-w-3xl">
        <div className="space-y-4">
          {errorMsg ? <div className="p-3 rounded bg-red-50 border border-red-200 text-sm text-red-700">{errorMsg}</div> : null}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Nome Completo *</label>
              <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Cargo *</label>
              <select value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 bg-white text-sm">
                {dynamicRoles.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Outro Cargo (dinâmico)</label>
              <input type="text" value={customRoleInput} onChange={(e) => setCustomRoleInput(e.target.value)} placeholder="Opcional: novo cargo" className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
            </div>
            {(customRoleInput.trim() || roleTitle) === 'Formador' ? (
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Especialidade / Curso *</label>
                <input list="wamir-courses-list" value={specialty} onChange={(e) => setSpecialty(e.target.value)} placeholder="Ex.: Culinária, Informática..." className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
                <datalist id="wamir-courses-list">
                  {courses.map((c) => <option key={c.id} value={c.name} />)}
                </datalist>
              </div>
            ) : null}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipo Documento *</label>
              <select value={docType} onChange={(e) => setDocType(e.target.value as WamirDocumentType)} className="w-full h-9 px-3 rounded border border-slate-300 bg-white text-sm">
                <option value="BI">BI</option>
                <option value="CEDULA">Cédula Pessoal</option>
                <option value="PASSPORT_DIRE">Passaporte / DIRE</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">N.º Documento *</label>
              <input type="text" value={docNumber} onChange={(e) => setDocNumber(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contacto Telefónico *</label>
              <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Província</label>
              <input type="text" value={province} onChange={(e) => setProvince(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Cidade</label>
              <input type="text" value={city} onChange={(e) => setCity(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Bairro</label>
              <input type="text" value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">E-mail (opcional)</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nível Académico</label>
              <select value={academicLevel} onChange={(e) => setAcademicLevel(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 bg-white text-sm">
                <option value="Médio">Médio</option>
                <option value="Superior">Superior</option>
                <option value="Equivalente">Equivalente</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de Salário *</label>
              <select value={salaryType} onChange={(e) => setSalaryType(e.target.value as 'FIXED' | 'HOURLY')} className="w-full h-9 px-3 rounded border border-slate-300 bg-white text-sm">
                <option value="FIXED">Fixo Mensal</option>
                <option value="HOURLY">Por Hora</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Valor ({salaryType === 'HOURLY' ? 'MT/hora' : 'MT/mês'}) *</label>
              <input type="number" value={monthlyFee} onChange={(e) => setMonthlyFee(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Cópia BI / Cédula *</label>
              <label className="flex items-center gap-2 h-9 px-3 rounded border border-dashed border-slate-400 text-xs cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-blue-600" />
                <span>{idDocumentUrl ? 'Documento anexado' : 'Anexar BI/Cédula'}</span>
                <input type="file" className="hidden" onChange={(e) => void handleUpload(e.target.files?.[0] ?? null, 'doc')} />
              </label>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fotografia Tipo Passe *</label>
              <label className="flex items-center gap-2 h-9 px-3 rounded border border-dashed border-slate-400 text-xs cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-blue-600" />
                <span>{photoUrl ? 'Foto anexada' : 'Anexar Fotografia'}</span>
                <input type="file" accept="image/*" className="hidden" onChange={(e) => void handleUpload(e.target.files?.[0] ?? null, 'photo')} />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="danger" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button variant="success" disabled={!fullName || !phone || !docNumber || !idDocumentUrl || !photoUrl} onClick={() => setConfirmSaveOpen(true)}>
              Guardar Colaborador
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={confirmSaveOpen}
        onClose={() => setConfirmSaveOpen(false)}
        onConfirm={() => createMutation.mutate()}
        title="Confirmar Cadastro de RH"
        message={`Confirma o cadastro de ${fullName}?`}
        confirmLabel="Guardar"
        variant="primary"
        loading={createMutation.isPending}
      />

      <Modal open={!!payingStaff} onClose={() => setPayingStaff(null)} title="Pagar Salário / Honorário" maxWidthClass="max-w-md">
        <div className="space-y-3">
          <p className="text-sm text-slate-700">Colaborador: <strong>{payingStaff?.fullName}</strong></p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Mês de Referência</label>
            <input type="month" value={payRefMonth} onChange={(e) => setPayRefMonth(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Método de Pagamento</label>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 bg-white text-sm">
              {WAMIR_PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Valor (MT)</label>
            <input type="number" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="danger" onClick={() => setPayingStaff(null)}>Cancelar</Button>
            <Button variant="success" onClick={() => payMutation.mutate()} disabled={payMutation.isPending}>
              Confirmar Pagamento
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
