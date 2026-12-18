import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Globe, Plus, Printer, Upload } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { ApiError, apiFetch, downloadAuthenticatedFile, uploadStorageFile } from '../../lib/api';
import { formatCurrencyMT, formatDateTimeMZ } from '../../utils/formatters';
import { WAMIR_PAYMENT_METHODS } from './wamir.utils';
import type {
  WamirClassItem,
  WamirCourseItem,
  WamirDocumentType,
  WamirStudentItem,
} from './wamir.types';

export function WamirEnrollmentsPage(): JSX.Element {
  const queryClient = useQueryClient();
  const [sourceTab, setSourceTab] = useState<'ALL' | 'INTERNAL' | 'PORTAL'>('ALL');
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [confirmEnrollOpen, setConfirmEnrollOpen] = useState(false);
  const [confirmActivateStudent, setConfirmActivateStudent] = useState<WamirStudentItem | null>(null);
  const [activationMethod, setActivationMethod] = useState<string>('Transferência Bancária');

  const [formError, setFormError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Dados do Aluno
  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [idDocumentType, setIdDocumentType] = useState<WamirDocumentType>('BI');
  const [idDocumentNumber, setIdDocumentNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [province, setProvince] = useState('Inhambane');
  const [city, setCity] = useState('Vilankulo');
  const [neighborhood, setNeighborhood] = useState('');
  const [email, setEmail] = useState('');
  const [academicLevel, setAcademicLevel] = useState('Médio');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [classId, setClassId] = useState('');
  const [idDocumentUrl, setIdDocumentUrl] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');

  // Dados do Encarregado
  const [guardianName, setGuardianName] = useState('');
  const [guardianDocType, setGuardianDocType] = useState<WamirDocumentType>('BI');
  const [guardianDocNumber, setGuardianDocNumber] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');

  // Pagamento
  const [payEnrollmentNow, setPayEnrollmentNow] = useState(true);
  const [payFirstTuitionNow, setPayFirstTuitionNow] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<string>('Numerário');
  const [isPortalForm, setIsPortalForm] = useState(false);

  const { data: students = [] } = useQuery({
    queryKey: ['wamir', 'students'],
    queryFn: () => apiFetch<WamirStudentItem[]>('/wamir/students'),
  });

  const { data: courses = [] } = useQuery({
    queryKey: ['wamir', 'courses'],
    queryFn: () => apiFetch<WamirCourseItem[]>('/wamir/courses'),
  });

  const { data: classes = [] } = useQuery({
    queryKey: ['wamir', 'classes'],
    queryFn: () => apiFetch<WamirClassItem[]>('/wamir/classes'),
  });

  const classesForForm = useMemo(() => {
    if (!selectedCourseId) return classes;
    return classes.filter((c) => c.courseId === selectedCourseId);
  }, [classes, selectedCourseId]);

  const selectedClassObj = useMemo(
    () => classes.find((c) => c.id === classId) ?? null,
    [classes, classId],
  );

  const enrollMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ student: WamirStudentItem }>(
        isPortalForm ? '/wamir/students/portal' : '/wamir/students',
        {
          method: 'POST',
          body: JSON.stringify({
            fullName,
            birthDate,
            idDocumentType,
            idDocumentNumber,
            idDocumentUrl,
            photoUrl,
            phone: phone || undefined,
            province: province || undefined,
            city: city || undefined,
            neighborhood: neighborhood || undefined,
            email: email || undefined,
            academicLevel,
            guardianName,
            guardianDocType,
            guardianDocNumber: guardianDocNumber || undefined,
            guardianPhone,
            guardianEmail: guardianEmail || undefined,
            classId,
            payEnrollmentNow: isPortalForm ? false : payEnrollmentNow,
            payFirstTuitionNow: isPortalForm ? false : payFirstTuitionNow,
            paymentMethod,
            enrollmentSource: isPortalForm ? 'PORTAL' : 'INTERNAL',
          }),
        },
      ),
    onSuccess: (res) => {
      setConfirmEnrollOpen(false);
      setModalOpen(false);
      setFormError(null);
      setActionNotice(
        res.student.status === 'ACTIVE'
          ? `Inscrição concluída e activada: ${res.student.fullName} (${res.student.studentCode}).`
          : `Inscrição registada como Inactiva/Pendente (${res.student.studentCode}). Confirme o pagamento para activar.`,
      );
      setFullName('');
      setBirthDate('');
      setIdDocumentNumber('');
      setPhone('');
      setNeighborhood('');
      setEmail('');
      setIdDocumentUrl('');
      setPhotoUrl('');
      setGuardianName('');
      setGuardianDocNumber('');
      setGuardianPhone('');
      setGuardianEmail('');
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
    },
    onError: (err) => {
      setConfirmEnrollOpen(false);
      setFormError(err instanceof ApiError ? err.message : 'Erro ao concluir inscrição.');
    },
  });

  const confirmPaymentMutation = useMutation({
    mutationFn: (student: WamirStudentItem) =>
      apiFetch(`/wamir/students/${student.id}/confirm-payment`, {
        method: 'POST',
        body: JSON.stringify({ paymentMethod: activationMethod }),
      }),
    onSuccess: () => {
      setConfirmActivateStudent(null);
      setActionNotice('Pagamento confirmado (250,00 MT + Mensalidade). Aluno activado com sucesso.');
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
    },
    onError: (err) => {
      setConfirmActivateStudent(null);
      setFormError(err instanceof ApiError ? err.message : 'Erro ao confirmar pagamento.');
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const src = s.enrollmentSource ?? 'INTERNAL';
      if (sourceTab !== 'ALL' && src !== sourceTab) return false;
      if (courseFilter && s.schoolClass?.courseId !== courseFilter) return false;
      if (classFilter && s.classId !== classFilter) return false;
      if (dateFilter && s.createdAt && !s.createdAt.startsWith(dateFilter)) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.idDocumentNumber.toLowerCase().includes(q) ||
        s.guardianName.toLowerCase().includes(q)
      );
    });
  }, [students, sourceTab, courseFilter, classFilter, dateFilter, search]);

  const columns: Array<ColumnDef<WamirStudentItem>> = [
    {
      key: 'code',
      header: 'ID Único',
      render: (s) => <span className="font-mono font-semibold text-slate-900 whitespace-nowrap">{s.studentCode}</span>,
    },
    {
      key: 'name',
      header: 'Aluno',
      render: (s) => (
        <div>
          <p className="font-medium text-slate-900">{s.fullName}</p>
          <p className="text-xs text-slate-500">{s.idDocumentType}: {s.idDocumentNumber}</p>
        </div>
      ),
    },
    {
      key: 'course',
      header: 'Curso / Turma',
      render: (s) => (
        <div>
          <p className="text-slate-900">{s.schoolClass?.course?.name ?? '—'}</p>
          <p className="text-xs text-slate-500">{s.schoolClass?.name ?? '—'}</p>
        </div>
      ),
    },
    {
      key: 'source',
      header: 'Origem / Data e Hora',
      render: (s) => (
        <div>
          <Badge variant={s.enrollmentSource === 'PORTAL' ? 'warning' : 'neutral'}>
            {s.enrollmentSource === 'PORTAL' ? 'Portal / Website' : 'Secretaria'}
          </Badge>
          <p className="text-[11px] text-slate-500 mt-0.5">{formatDateTimeMZ(s.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (s) => (
        <Badge variant={s.status === 'ACTIVE' ? 'success' : 'warning'}>
          {s.status === 'ACTIVE' ? 'Activo' : 'Inactivo / Pendente'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Acções',
      align: 'right',
      render: (s) => (
        <div className="inline-flex items-center gap-2">
          {s.status !== 'ACTIVE' ? (
            <Button
              variant="success"
              className="h-8 px-3 text-xs"
              onClick={() => {
                setActivationMethod(s.paymentMethod || 'Transferência Bancária');
                setConfirmActivateStudent(s);
              }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Pago / Confirmado</span>
            </Button>
          ) : null}
          <Button
            variant="primary"
            className="h-8 px-2.5 text-xs"
            onClick={() => void downloadAuthenticatedFile(`/wamir/students/${s.id}/card`)}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Crachá PDF</span>
          </Button>
        </div>
      ),
    },
  ];

  const handleUpload = async (file: File | null, target: 'doc' | 'photo') => {
    if (!file) return;
    setFormError(null);
    if (target === 'doc') setUploadingDoc(true);
    else setUploadingPhoto(true);
    try {
      const url = await uploadStorageFile(file, target === 'doc' ? 'wamir-docs' : 'wamir-photos');
      if (target === 'doc') setIdDocumentUrl(url);
      else setPhotoUrl(url);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Erro ao enviar ficheiro.');
    } finally {
      if (target === 'doc') setUploadingDoc(false);
      else setUploadingPhoto(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Faixa de Ações */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
        <div className="flex items-center gap-2">
          <Button
            variant={sourceTab === 'ALL' ? 'primary' : 'secondary'}
            className="h-9 text-xs"
            onClick={() => setSourceTab('ALL')}
          >
            Todas ({students.length})
          </Button>
          <Button
            variant={sourceTab === 'INTERNAL' ? 'primary' : 'secondary'}
            className="h-9 text-xs"
            onClick={() => setSourceTab('INTERNAL')}
          >
            Internas ({students.filter((s) => (s.enrollmentSource ?? 'INTERNAL') === 'INTERNAL').length})
          </Button>
          <Button
            variant={sourceTab === 'PORTAL' ? 'warning' : 'secondary'}
            className="h-9 text-xs"
            onClick={() => setSourceTab('PORTAL')}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Inscrições do Portal ({students.filter((s) => s.enrollmentSource === 'PORTAL').length})</span>
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="warning"
            onClick={() => {
              setIsPortalForm(true);
              setFormError(null);
              setModalOpen(true);
            }}
          >
            <Globe className="w-4 h-4" />
            <span>Simular Portal</span>
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              setIsPortalForm(false);
              setFormError(null);
              setModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" />
            <span>Nova Inscrição</span>
          </Button>
        </div>
      </div>

      {actionNotice ? (
        <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex justify-between">
          <span>{actionNotice}</span>
          <button type="button" className="text-xs underline" onClick={() => setActionNotice(null)}>Fechar</button>
        </div>
      ) : null}
      {formError && !modalOpen ? (
        <div className="p-3 rounded-md bg-red-50 border border-red-200 text-sm text-red-700">{formError}</div>
      ) : null}

      {/* Faixa de Filtros + Tabela */}
      <DataTable
        columns={columns}
        data={filtered}
        keyExtractor={(s) => s.id}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Pesquisar nome, ID único ou documento..."
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={courseFilter}
              onChange={(e) => {
                setCourseFilter(e.target.value);
                setClassFilter('');
              }}
              className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="">Todos os cursos</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="">Todas as turmas</option>
              {classes
                .filter((cl) => !courseFilter || cl.courseId === courseFilter)
                .map((cl) => (
                  <option key={cl.id} value={cl.id}>{cl.name}</option>
                ))}
            </select>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              title="Filtrar por data de inscrição"
            />
          </div>
        }
        emptyMessage="Nenhuma inscrição encontrada."
      />

      {/* Modal de Inscrição Completa */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isPortalForm ? 'Nova Inscrição via Portal / Website' : 'Nova Inscrição de Aluno'}
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-4">
          {formError ? (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 text-sm text-red-700">{formError}</div>
          ) : null}

          <div className="border-b border-slate-200 pb-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">1. Dados do Aluno</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Nome Completo do Aluno *</label>
                <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Data de Nascimento *</label>
                <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de Documento *</label>
                <select value={idDocumentType} onChange={(e) => setIdDocumentType(e.target.value as WamirDocumentType)} className="w-full h-9 px-3 rounded border border-slate-300 bg-white text-sm">
                  <option value="BI">BI</option>
                  <option value="CEDULA">Cédula Pessoal</option>
                  <option value="PASSPORT_DIRE">Passaporte / DIRE</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">N.º do Documento *</label>
                <input type="text" value={idDocumentNumber} onChange={(e) => setIdDocumentNumber(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Contacto Telefónico</label>
                <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" placeholder="84/85..." />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Província</label>
                <input type="text" value={province} onChange={(e) => setProvince(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Cidade / Distrito</label>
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
                <label className="block text-xs font-medium text-slate-700 mb-1">Curso *</label>
                <select
                  value={selectedCourseId}
                  onChange={(e) => {
                    setSelectedCourseId(e.target.value);
                    setClassId('');
                  }}
                  className="w-full h-9 px-3 rounded border border-slate-300 bg-white text-sm"
                >
                  <option value="">Seleccionar curso...</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({formatCurrencyMT(c.monthlyTuitionFee)}/mês)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Turma *</label>
                <select value={classId} onChange={(e) => setClassId(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 bg-white text-sm">
                  <option value="">Seleccionar turma...</option>
                  {classesForForm.map((cl) => (
                    <option key={cl.id} value={cl.id}>{cl.name} ({cl.academicYear})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Cópia BI / Cédula *</label>
                <label className="flex items-center gap-2 h-9 px-3 rounded border border-dashed border-slate-400 text-xs cursor-pointer hover:bg-slate-50">
                  <Upload className="w-3.5 h-3.5 text-blue-600" />
                  <span className="truncate">{uploadingDoc ? 'A enviar...' : idDocumentUrl ? 'Documento anexado' : 'Anexar BI/Cédula'}</span>
                  <input type="file" className="hidden" onChange={(e) => void handleUpload(e.target.files?.[0] ?? null, 'doc')} />
                </label>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Foto Tipo Passe *</label>
                <label className="flex items-center gap-2 h-9 px-3 rounded border border-dashed border-slate-400 text-xs cursor-pointer hover:bg-slate-50">
                  <Upload className="w-3.5 h-3.5 text-blue-600" />
                  <span className="truncate">{uploadingPhoto ? 'A enviar...' : photoUrl ? 'Foto anexada' : 'Anexar Fotografia'}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => void handleUpload(e.target.files?.[0] ?? null, 'photo')} />
                </label>
              </div>
            </div>
          </div>

          <div className="border-b border-slate-200 pb-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">2. Dados do Encarregado</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nome Completo *</label>
                <input type="text" value={guardianName} onChange={(e) => setGuardianName(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tipo Documento</label>
                <select value={guardianDocType} onChange={(e) => setGuardianDocType(e.target.value as WamirDocumentType)} className="w-full h-9 px-3 rounded border border-slate-300 bg-white text-sm">
                  <option value="BI">BI</option>
                  <option value="CEDULA">Cédula Pessoal</option>
                  <option value="PASSPORT_DIRE">Passaporte / DIRE</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">N.º Documento</label>
                <input type="text" value={guardianDocNumber} onChange={(e) => setGuardianDocNumber(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Contacto Telefónico *</label>
                <input type="text" value={guardianPhone} onChange={(e) => setGuardianPhone(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">E-mail (opcional)</label>
                <input type="email" value={guardianEmail} onChange={(e) => setGuardianEmail(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
              </div>
            </div>
          </div>

          {!isPortalForm ? (
            <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800">
                  <input type="checkbox" checked={payEnrollmentNow} onChange={(e) => setPayEnrollmentNow(e.target.checked)} />
                  <span>Cobrar taxa de inscrição agora (250,00 MT)</span>
                </label>
                <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800">
                  <input type="checkbox" checked={payFirstTuitionNow} onChange={(e) => setPayFirstTuitionNow(e.target.checked)} />
                  <span>
                    Cobrar 1.ª mensalidade ({selectedClassObj ? formatCurrencyMT(selectedClassObj.monthlyTuitionFee) : '0,00 MT'})
                  </span>
                </label>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Método de Pagamento</label>
                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="w-full md:w-64 h-9 px-3 rounded border border-slate-300 bg-white text-sm">
                  {WAMIR_PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
                {paymentMethod === 'Transferência Bancária' ? (
                  <p className="text-xs text-amber-700 mt-1">
                    Transferência bancária: o aluno ficará com estado Inactivo/Pendente até confirmação pela secretaria.
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="danger" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button
              variant="success"
              disabled={!fullName || !birthDate || !idDocumentNumber || !classId || !guardianName || !guardianPhone || !idDocumentUrl || !photoUrl}
              onClick={() => setConfirmEnrollOpen(true)}
            >
              Concluir Inscrição
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={confirmEnrollOpen}
        onClose={() => setConfirmEnrollOpen(false)}
        onConfirm={() => enrollMutation.mutate()}
        title="Confirmar Conclusão da Inscrição"
        message={`Confirma a inscrição de ${fullName}?`}
        confirmLabel="Confirmar e Concluir"
        variant="primary"
        loading={enrollMutation.isPending}
      />

      <ConfirmModal
        open={!!confirmActivateStudent}
        onClose={() => setConfirmActivateStudent(null)}
        onConfirm={() => {
          if (confirmActivateStudent) confirmPaymentMutation.mutate(confirmActivateStudent);
        }}
        title="Confirmar Pagamento e Activar Aluno"
        message={
          confirmActivateStudent
            ? `Confirma o recebimento da taxa de inscrição (250,00 MT) + mensalidade de ${confirmActivateStudent.fullName} (${confirmActivateStudent.studentCode}) via ${activationMethod}?`
            : ''
        }
        confirmLabel="Pago / Confirmado"
        variant="primary"
        loading={confirmPaymentMutation.isPending}
      />
    </div>
  );
}
