import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, CreditCard, FileText, History, Pencil, Plus, Users } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { FileUploadPreview } from '../../components/ui/FileUploadPreview';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { ApiError, apiFetch, downloadAuthenticatedFile } from '../../lib/api';
import { formatCurrencyMT, formatDateMZ } from '../../utils/formatters';
import type {
  WamirClassItem,
  WamirCourseItem,
  WamirDocumentType,
  WamirStudentItem,
  WamirTransactionItem,
  WamirTuitionItem,
} from './wamir.types';

interface StudentFinancialDetail extends WamirStudentItem {
  tuitions: WamirTuitionItem[];
  transactions: WamirTransactionItem[];
}

interface GuardianStatementResponse {
  query: string;
  students: StudentFinancialDetail[];
  summary: {
    totalStudents: number;
    totalPaid: string;
    totalOutstanding: string;
  };
}

const TUITION_STATUS_LABEL: Record<string, string> = {
  PAID: 'Pago',
  PENDING: 'Pendente',
  OVERDUE: 'Em Atraso',
  EXEMPT: 'Isento',
};

async function uploadWamirFile(file: File, folder: string): Promise<string> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await apiFetch<{ url: string }>(`/storage/upload?folder=${folder}`, {
    method: 'POST',
    body: formData,
  });
  return res.url;
}

export function WamirStudentsPage(): JSX.Element {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [filterCourseId, setFilterCourseId] = useState('');
  const [filterClassId, setFilterClassId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<WamirStudentItem | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editGuardianName, setEditGuardianName] = useState('');
  const [editGuardianPhone, setEditGuardianPhone] = useState('');
  const [editCourseId, setEditCourseId] = useState('');
  const [editClassId, setEditClassId] = useState('');
  const [editDiscountPercent, setEditDiscountPercent] = useState('0');
  const [editDiscountReason, setEditDiscountReason] = useState('');
  const [docsStudent, setDocsStudent] = useState<WamirStudentItem | null>(null);
  const [docErrorMsg, setDocErrorMsg] = useState<string | null>(null);
  const [confirmPayStudent, setConfirmPayStudent] = useState<WamirStudentItem | null>(null);
  const [enrollPayMethod, setEnrollPayMethod] = useState('Numerário');
  const [historyStudent, setHistoryStudent] = useState<StudentFinancialDetail | null>(null);
  const [guardianModalOpen, setGuardianModalOpen] = useState(false);
  const [guardianQuery, setGuardianQuery] = useState('');
  const [guardianStatement, setGuardianStatement] = useState<GuardianStatementResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form state
  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [idDocumentType, setIdDocumentType] = useState<WamirDocumentType>('BI');
  const [idDocumentNumber, setIdDocumentNumber] = useState('');
  const [idDocumentFile, setIdDocumentFile] = useState<File | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [courseId, setCourseId] = useState('');
  const [classId, setClassId] = useState('');
  const [payNow, setPayNow] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState('Numerário');

  const { data: students = [] } = useQuery({
    queryKey: ['wamir', 'students', search, filterCourseId, filterClassId],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (filterCourseId) params.set('courseId', filterCourseId);
      if (filterClassId) params.set('classId', filterClassId);
      const qs = params.toString();
      return apiFetch<WamirStudentItem[]>(`/wamir/students${qs ? `?${qs}` : ''}`);
    },
  });

  const { data: courses = [] } = useQuery({
    queryKey: ['wamir', 'courses'],
    queryFn: () => apiFetch<WamirCourseItem[]>('/wamir/courses'),
  });

  const { data: classes = [] } = useQuery({
    queryKey: ['wamir', 'classes'],
    queryFn: () => apiFetch<WamirClassItem[]>('/wamir/classes'),
  });

  const enrollMutation = useMutation({
    mutationFn: async () => {
      if (!idDocumentFile || !photoFile) {
        throw new Error(
          'É obrigatório carregar a cópia do BI/Cédula e a fotografia tipo passe.',
        );
      }
      const [idDocumentUrl, photoUrl] = await Promise.all([
        uploadWamirFile(idDocumentFile, 'wamir-docs'),
        uploadWamirFile(photoFile, 'wamir-fotos'),
      ]);

      return apiFetch('/wamir/students', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          birthDate,
          idDocumentType,
          idDocumentNumber,
          idDocumentUrl,
          photoUrl,
          guardianName,
          guardianPhone,
          guardianEmail: guardianEmail || undefined,
          classId,
          payEnrollmentNow: payNow,
          paymentMethod,
        }),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
      setModalOpen(false);
      setFullName('');
      setBirthDate('');
      setIdDocumentNumber('');
      setIdDocumentFile(null);
      setPhotoFile(null);
      setGuardianName('');
      setGuardianPhone('');
      setGuardianEmail('');
      setErrorMsg(null);
    },
    onError: (err) => {
      if (err instanceof ApiError || err instanceof Error) {
        setErrorMsg(err.message);
      }
    },
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/wamir/students/${editingStudent!.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: editFullName,
          guardianName: editGuardianName,
          guardianPhone: editGuardianPhone,
          classId: editClassId,
          discountPercent: Number.parseFloat(editDiscountPercent || '0'),
          discountReason: editDiscountReason.trim() || undefined,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['wamir', 'students'] });
      setEditingStudent(null);
    },
  });

  const payEnrollmentMutation = useMutation({
    mutationFn: (studentId: string) =>
      apiFetch(`/wamir/students/${studentId}/pay-enrollment`, {
        method: 'POST',
        body: JSON.stringify({ paymentMethod: enrollPayMethod }),
      }),
    onSuccess: () => {
      setConfirmPayStudent(null);
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
    },
    onError: (err) => {
      setConfirmPayStudent(null);
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const guardianStatementMutation = useMutation({
    mutationFn: (q: string) =>
      apiFetch<GuardianStatementResponse>(
        `/wamir/students/guardian-statement?search=${encodeURIComponent(q)}`,
      ),
    onSuccess: (res) => {
      setGuardianStatement(res);
      setErrorMsg(null);
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  function handleSubmit(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    setErrorMsg(null);
    enrollMutation.mutate();
  }

  const columns: Array<ColumnDef<WamirStudentItem>> = [
    { key: 'code', header: 'Código', render: (s) => <span className="font-medium whitespace-nowrap">{s.studentCode}</span> },
    {
      key: 'name',
      header: 'Aluno',
      render: (s) => (
        <div>
          <span className="font-medium text-slate-900">{s.fullName}</span>
          {Number.parseFloat(s.discountPercent ?? '0') > 0 ? (
            <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#B59449]/15 text-[#9A7A32]">
              Bolsa {Number.parseFloat(s.discountPercent ?? '0')}%
            </span>
          ) : null}
        </div>
      ),
    },
    { key: 'course', header: 'Curso', render: (s) => s.schoolClass.course?.name ?? '—' },
    {
      key: 'class',
      header: 'Turma',
      render: (s) => `${s.schoolClass.name}${s.schoolClass.shift ? ` (${s.schoolClass.shift})` : ''}`,
    },
    { key: 'birth', header: 'Nascimento', render: (s) => formatDateMZ(s.birthDate) },
    {
      key: 'guardian',
      header: 'Encarregado',
      render: (s) => `${s.guardianName} (${s.guardianPhone})`,
    },
    {
      key: 'fee',
      header: 'Inscrição (250 MT)',
      render: (s) =>
        s.enrollmentFeePaid ? (
          <Badge variant="success">Paga</Badge>
        ) : (
          <div className="flex items-center gap-2">
            <Badge variant="warning">Pendente</Badge>
            <Button
              className="h-7 px-2 text-xs"
              onClick={() => setConfirmPayStudent(s)}
            >
              Pagar
            </Button>
          </div>
        ),
    },
    {
      key: 'history',
      header: 'Acções',
      render: (s) => (
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            className="h-8 px-2.5 text-xs"
            onClick={() => {
              setEditingStudent(s);
              setEditFullName(s.fullName);
              setEditGuardianName(s.guardianName);
              setEditGuardianPhone(s.guardianPhone);
              setEditCourseId(s.schoolClass.courseId);
              setEditClassId(s.classId);
              setEditDiscountPercent(String(Number.parseFloat(s.discountPercent ?? '0')));
              setEditDiscountReason(s.discountReason ?? '');
            }}
          >
            <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Editar</span>
          </Button>
          <Button
            variant="secondary"
            className="h-8 px-2.5 text-xs"
            onClick={() => {
              setDocErrorMsg(null);
              setDocsStudent(s);
            }}
          >
            <Award className="w-3.5 h-3.5 text-[#9A7A32]" strokeWidth={1.75} />
            <span>Docs</span>
          </Button>
          <Button
            variant="secondary"
            className="h-8 px-2.5 text-xs"
            onClick={() => {
              void apiFetch<StudentFinancialDetail>(`/wamir/students/${s.id}`).then(
                setHistoryStudent,
              );
            }}
          >
            <History className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Extracto</span>
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Alunos &amp; Inscrições</h2>
          <p className="text-xs text-slate-500">
            Inscrição requer BI/Cédula + Foto tipo passe e taxa de {formatCurrencyMT(250)}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setGuardianModalOpen(true);
              setGuardianStatement(null);
            }}
          >
            <Users className="w-4 h-4" strokeWidth={1.75} />
            <span>Extracto por Encarregado</span>
          </Button>
          <Button
            onClick={() => {
              const firstCourseId = courses[0]?.id ?? '';
              setCourseId(firstCourseId);
              const firstClass = classes.find((c) => !firstCourseId || c.courseId === firstCourseId);
              setClassId(firstClass?.id ?? '');
              setModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Nova Inscrição</span>
          </Button>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={students}
        keyExtractor={(s) => s.id}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Pesquisar por aluno, código ou encarregado..."
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterCourseId}
              onChange={(e) => {
                setFilterCourseId(e.target.value);
                setFilterClassId('');
              }}
              className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
              aria-label="Filtrar por curso"
            >
              <option value="">Todos os Cursos</option>
              {courses.map((cr) => (
                <option key={cr.id} value={cr.id}>
                  {cr.name}
                </option>
              ))}
            </select>
            <select
              value={filterClassId}
              onChange={(e) => setFilterClassId(e.target.value)}
              className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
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
          </div>
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Nova Inscrição de Aluno"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg ? (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Nome Completo do Aluno"
              placeholder="Ex.: Ana Mucavel"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
            <Input
              label="Data de Nascimento"
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Tipo de Documento
              </label>
              <select
                value={idDocumentType}
                onChange={(e) => setIdDocumentType(e.target.value as WamirDocumentType)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
              >
                <option value="BI">BI</option>
                <option value="CEDULA">Cédula Pessoal</option>
              </select>
            </div>
            <Input
              label="N.º do Documento"
              placeholder="Ex.: 110100123456A"
              value={idDocumentNumber}
              onChange={(e) => setIdDocumentNumber(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Curso</label>
              <select
                value={courseId}
                onChange={(e) => {
                  const nextCourseId = e.target.value;
                  setCourseId(nextCourseId);
                  const matching = classes.filter((c) => c.courseId === nextCourseId);
                  setClassId(matching[0]?.id ?? '');
                }}
                required
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
              >
                <option value="">Seleccionar curso...</option>
                {courses.map((cr) => (
                  <option key={cr.id} value={cr.id}>
                    {cr.name} — {formatCurrencyMT(cr.monthlyTuitionFee)}/mês
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Turma</label>
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
              >
                <option value="">Seleccionar turma...</option>
                {classes
                  .filter((c) => !courseId || c.courseId === courseId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}{c.shift ? ` (${c.shift})` : ''} — {c.academicYear}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FileUploadPreview
              label="Cópia de BI ou Cédula (Obrigatório)"
              value={idDocumentFile}
              onChange={setIdDocumentFile}
            />
            <FileUploadPreview
              label="Fotografia Tipo Passe (Obrigatório)"
              accept="image/*"
              value={photoFile}
              onChange={setPhotoFile}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Encarregado de Educação"
              placeholder="Ex.: Carlos Mucavel"
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
              required
            />
            <Input
              label="Contacto Telefónico"
              placeholder="Ex.: 84 123 4567"
              value={guardianPhone}
              onChange={(e) => setGuardianPhone(e.target.value)}
              required
            />
            <Input
              label="E-mail (Opcional)"
              type="email"
              placeholder="Ex.: encarregado@email.mz"
              value={guardianEmail}
              onChange={(e) => setGuardianEmail(e.target.value)}
            />
          </div>

          <div className="p-3 rounded-md bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm text-slate-800">
              <input
                type="checkbox"
                checked={payNow}
                onChange={(e) => setPayNow(e.target.checked)}
              />
              <span>Cobrar taxa de inscrição agora ({formatCurrencyMT(250)})</span>
            </label>
            {payNow ? (
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="h-9 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="Numerário">Numerário</option>
                <option value="M-Pesa">M-Pesa</option>
                <option value="e-Mola">e-Mola</option>
                <option value="Transferência">Transferência</option>
              </select>
            ) : null}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={enrollMutation.isPending}>
              {enrollMutation.isPending ? 'A guardar...' : 'Concluir Inscrição'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(historyStudent)}
        onClose={() => setHistoryStudent(null)}
        title={`Extracto Financeiro — ${historyStudent?.fullName ?? ''}`}
        maxWidthClass="max-w-2xl"
      >
        {historyStudent ? (
          <div className="space-y-4 text-sm">
            <div className="p-3 rounded-md bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div><strong>Código:</strong> {historyStudent.studentCode}</div>
              <div><strong>Curso:</strong> {historyStudent.schoolClass.course?.name ?? '—'}</div>
              <div><strong>Turma:</strong> {historyStudent.schoolClass.name}{historyStudent.schoolClass.shift ? ` (${historyStudent.schoolClass.shift})` : ''}</div>
              <div><strong>Encarregado:</strong> {historyStudent.guardianName}</div>
              <div><strong>Contacto:</strong> {historyStudent.guardianPhone}</div>
              <div className="sm:col-span-2 flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => void downloadAuthenticatedFile(historyStudent.idDocumentUrl)}
                  className="inline-flex items-center gap-1 text-blue-900 font-medium hover:underline"
                >
                  <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Abrir {historyStudent.idDocumentType} ({historyStudent.idDocumentNumber})</span>
                </button>
                <button
                  type="button"
                  onClick={() => void downloadAuthenticatedFile(historyStudent.photoUrl)}
                  className="inline-flex items-center gap-1 text-blue-900 font-medium hover:underline"
                >
                  <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Abrir Foto Tipo Passe</span>
                </button>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Propinas ({historyStudent.tuitions.length})
              </h4>
              {historyStudent.tuitions.length === 0 ? (
                <p className="text-xs text-slate-500">Sem propinas geradas.</p>
              ) : (
                <div className="border border-slate-200 rounded-md divide-y divide-slate-200">
                  {historyStudent.tuitions.map((t) => (
                    <div key={t.id} className="px-3 py-2 flex items-center justify-between text-xs">
                      <span>{t.referenceMonth} — Venc: {formatDateMZ(t.dueDate)}</span>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums font-medium">{formatCurrencyMT(t.amount)}</span>
                        <Badge variant={t.status === 'PAID' ? 'success' : t.status === 'OVERDUE' ? 'error' : t.status === 'EXEMPT' ? 'neutral' : 'warning'}>
                          {TUITION_STATUS_LABEL[t.status] ?? t.status}
                        </Badge>
                        <button
                          type="button"
                          onClick={() =>
                            void downloadAuthenticatedFile(`/wamir/tuition/${t.id}/invoice`)
                          }
                          className="inline-flex items-center gap-1 text-slate-700 hover:underline"
                        >
                          <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>Factura</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Pagamentos &amp; Recibos ({historyStudent.transactions.length})
              </h4>
              {historyStudent.transactions.length === 0 ? (
                <p className="text-xs text-slate-500">Sem pagamentos registados.</p>
              ) : (
                <div className="border border-slate-200 rounded-md divide-y divide-slate-200">
                  {historyStudent.transactions.map((tx) => (
                    <div key={tx.id} className="px-3 py-2 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-medium">{tx.receiptNumber}</span> — {tx.description} ({formatDateMZ(tx.createdAt)})
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="tabular-nums font-semibold">{formatCurrencyMT(tx.amount)}</span>
                        <button
                          type="button"
                          onClick={() =>
                            void downloadAuthenticatedFile(
                              `/wamir/treasury/transactions/${tx.id}/receipt`,
                            )
                          }
                          className="inline-flex items-center gap-1 text-blue-900 hover:underline"
                        >
                          <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>PDF</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setHistoryStudent(null)}>Fechar</Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(editingStudent)}
        onClose={() => setEditingStudent(null)}
        title={`Editar Aluno — ${editingStudent?.studentCode ?? ''}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input label="Nome Completo" placeholder="Ex.: Ana Mucavel" value={editFullName} onChange={(e) => setEditFullName(e.target.value)} required />
          <Input label="Encarregado de Educação" placeholder="Ex.: Carlos Mucavel" value={editGuardianName} onChange={(e) => setEditGuardianName(e.target.value)} required />
          <Input label="Contacto Telefónico" placeholder="Ex.: 84 123 4567" value={editGuardianPhone} onChange={(e) => setEditGuardianPhone(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Curso</label>
              <select
                value={editCourseId}
                onChange={(e) => {
                  const nextCourseId = e.target.value;
                  setEditCourseId(nextCourseId);
                  const matching = classes.filter((c) => c.courseId === nextCourseId);
                  setEditClassId(matching[0]?.id ?? '');
                }}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                {courses.map((cr) => (
                  <option key={cr.id} value={cr.id}>{cr.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Turma</label>
              <select value={editClassId} onChange={(e) => setEditClassId(e.target.value)} className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm">
                {classes
                  .filter((c) => !editCourseId || c.courseId === editCourseId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>{c.name}{c.shift ? ` (${c.shift})` : ''} ({c.academicYear})</option>
                  ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Bolsa / Desconto (%)"
              type="number"
              min="0"
              max="100"
              step="1"
              value={editDiscountPercent}
              onChange={(e) => setEditDiscountPercent(e.target.value)}
            />
            <Input
              label="Motivo do Desconto"
              placeholder="Ex.: Bolsa de Mérito / Irmãos"
              value={editDiscountReason}
              onChange={(e) => setEditDiscountReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditingStudent(null)}>Cancelar</Button>
            <Button type="submit" disabled={updateMutation.isPending}>Guardar Alterações</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(docsStudent)}
        onClose={() => setDocsStudent(null)}
        title={`Documentos Oficiais — ${docsStudent?.fullName ?? ''}`}
      >
        {docsStudent ? (
          <div className="space-y-3">
            <p className="text-xs text-slate-500">
              Emissão imediata em PDF A4 timbrado com logótipo oficial da Wamir International School.
            </p>
            {docErrorMsg ? (
              <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
                {docErrorMsg}
              </div>
            ) : null}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setDocErrorMsg(null);
                  void downloadAuthenticatedFile(
                    `/wamir/students/${docsStudent.id}/card`,
                    `cartao-${docsStudent.studentCode}.pdf`,
                  ).catch((err: unknown) =>
                    setDocErrorMsg(err instanceof Error ? err.message : 'Erro ao gerar cartão.'),
                  );
                }}
                className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 hover:border-[#1A2942] hover:bg-[#F7F9FC] text-left transition-colors"
              >
                <span className="w-9 h-9 rounded-lg bg-[#1A2942]/10 text-[#1A2942] flex items-center justify-center shrink-0">
                  <CreditCard className="w-4 h-4" strokeWidth={1.75} />
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-900">Cartão de Estudante</p>
                  <p className="text-[11px] text-slate-500">Identificação + Código QR</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDocErrorMsg(null);
                  void downloadAuthenticatedFile(
                    `/wamir/students/${docsStudent.id}/document?type=FREQUENCY`,
                    `declaracao-frequencia-${docsStudent.studentCode}.pdf`,
                  ).catch((err: unknown) =>
                    setDocErrorMsg(err instanceof Error ? err.message : 'Erro ao gerar declaração.'),
                  );
                }}
                className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 hover:border-[#1A2942] hover:bg-[#F7F9FC] text-left transition-colors"
              >
                <span className="w-9 h-9 rounded-lg bg-[#B59449]/15 text-[#9A7A32] flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" strokeWidth={1.75} />
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-900">Declaração de Frequência</p>
                  <p className="text-[11px] text-slate-500">Comprovativo de matrícula</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDocErrorMsg(null);
                  void downloadAuthenticatedFile(
                    `/wamir/students/${docsStudent.id}/document?type=INTERNSHIP`,
                    `declaracao-estagio-${docsStudent.studentCode}.pdf`,
                  ).catch((err: unknown) =>
                    setDocErrorMsg(err instanceof Error ? err.message : 'Erro ao gerar declaração.'),
                  );
                }}
                className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 hover:border-[#1A2942] hover:bg-[#F7F9FC] text-left transition-colors"
              >
                <span className="w-9 h-9 rounded-lg bg-[#1A2942]/10 text-[#1A2942] flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" strokeWidth={1.75} />
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-900">Declaração para Estágio</p>
                  <p className="text-[11px] text-slate-500">Estágio técnico-profissional</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDocErrorMsg(null);
                  void downloadAuthenticatedFile(
                    `/wamir/students/${docsStudent.id}/document?type=CERTIFICATE`,
                    `certificado-${docsStudent.studentCode}.pdf`,
                  ).catch((err: unknown) =>
                    setDocErrorMsg(err instanceof Error ? err.message : 'Erro ao gerar certificado.'),
                  );
                }}
                className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 hover:border-[#B59449] hover:bg-[#FDF8EC] text-left transition-colors"
              >
                <span className="w-9 h-9 rounded-lg bg-[#B59449]/20 text-[#9A7A32] flex items-center justify-center shrink-0">
                  <Award className="w-4 h-4" strokeWidth={1.75} />
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-900">Certificado de Conclusão</p>
                  <p className="text-[11px] text-slate-500">Valida propinas em dia</p>
                </div>
              </button>
            </div>
            <div className="flex justify-end pt-2">
              <Button variant="secondary" onClick={() => setDocsStudent(null)}>
                Fechar
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={guardianModalOpen}
        onClose={() => setGuardianModalOpen(false)}
        title="Extracto Consolidado por Encarregado de Educação"
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (guardianQuery.trim()) {
                guardianStatementMutation.mutate(guardianQuery.trim());
              }
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={guardianQuery}
              onChange={(e) => setGuardianQuery(e.target.value)}
              placeholder="Nome, telefone ou email do encarregado..."
              className="flex-1 h-10 px-3 rounded-md border border-slate-300 text-sm"
              required
            />
            <Button type="submit" disabled={guardianStatementMutation.isPending}>
              {guardianStatementMutation.isPending ? 'A procurar...' : 'Consultar'}
            </Button>
          </form>

          {guardianStatement ? (
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-md bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div><strong>Educandos:</strong> {guardianStatement.summary.totalStudents}</div>
                <div><strong>Total Pago:</strong> {formatCurrencyMT(guardianStatement.summary.totalPaid)}</div>
                <div><strong>Em Aberto:</strong> {formatCurrencyMT(guardianStatement.summary.totalOutstanding)}</div>
              </div>
              {guardianStatement.students.length === 0 ? (
                <p className="text-slate-500">Nenhum aluno encontrado para este encarregado.</p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {guardianStatement.students.map((st) => (
                    <div key={st.id} className="p-3 border border-slate-200 rounded-md space-y-1.5">
                      <div className="font-semibold text-slate-900">
                        {st.studentCode} — {st.fullName} ({st.schoolClass.name})
                      </div>
                      <div className="text-slate-500">
                        Encarregado: {st.guardianName} ({st.guardianPhone})
                      </div>
                      <div className="text-slate-700">
                        Propinas em aberto:{' '}
                        {st.tuitions.filter((t) => t.status === 'PENDING' || t.status === 'OVERDUE').length}{' '}
                        | Pagamentos registados: {st.transactions.length}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setGuardianModalOpen(false)}>
              Fechar
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(confirmPayStudent)}
        onClose={() => setConfirmPayStudent(null)}
        title="Liquidar Taxa de Inscrição"
      >
        {confirmPayStudent ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Confirma o pagamento da taxa de inscrição ({formatCurrencyMT(250)}) de{' '}
              <strong>{confirmPayStudent.fullName}</strong> ({confirmPayStudent.studentCode})?
            </p>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Método de Pagamento
              </label>
              <select
                value={enrollPayMethod}
                onChange={(e) => setEnrollPayMethod(e.target.value)}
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
              <Button variant="secondary" onClick={() => setConfirmPayStudent(null)}>
                Cancelar
              </Button>
              <Button
                onClick={() => payEnrollmentMutation.mutate(confirmPayStudent.id)}
                disabled={payEnrollmentMutation.isPending}
              >
                {payEnrollmentMutation.isPending ? 'A processar...' : 'Confirmar Pagamento (250 MT)'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
