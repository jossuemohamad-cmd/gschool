import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { FileUploadPreview } from '../../components/ui/FileUploadPreview';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { apiFetch, downloadAuthenticatedFile } from '../../lib/api';
import { formatDateMZ } from '../../utils/formatters';
import type { ReiEmployeeItem } from './rei.types';

interface TrainingItem {
  id: string;
  courseName: string;
  completionDate: string;
  grade: string | null;
  certificateUrl?: string | null;
  employee: { employeeCode: string; fullName: string };
}

interface CompanyDocumentItem {
  id: string;
  title: string;
  category: string;
  fileUrl: string;
  expiryDate: string | null;
}

export function ReiTrainingArchivePage(): JSX.Element {
  const queryClient = useQueryClient();
  const [trModalOpen, setTrModalOpen] = useState(false);
  const [docModalOpen, setDocModalOpen] = useState(false);

  // Training
  const [employeeId, setEmployeeId] = useState('');
  const [courseName, setCourseName] = useState('');
  const [completionDate, setCompletionDate] = useState('');
  const [grade, setGrade] = useState('');
  const [certFile, setCertFile] = useState<File | null>(null);

  // Document
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('Alvará');
  const [docExpiry, setDocExpiry] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);

  const { data: trainings = [] } = useQuery({
    queryKey: ['rei', 'training'],
    queryFn: () => apiFetch<TrainingItem[]>('/rei/training'),
  });

  const { data: docs = [] } = useQuery({
    queryKey: ['rei', 'archive'],
    queryFn: () => apiFetch<CompanyDocumentItem[]>('/rei/archive'),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['rei', 'employees'],
    queryFn: () => apiFetch<ReiEmployeeItem[]>('/rei/hr/employees'),
  });

  const trMutation = useMutation({
    mutationFn: async () => {
      let certificateUrl: string | undefined;
      if (certFile) {
        const fd = new FormData();
        fd.append('file', certFile);
        const uploaded = await apiFetch<{ url: string }>('/storage/upload?folder=certificados', {
          method: 'POST',
          body: fd,
        });
        certificateUrl = uploaded.url;
      }

      return apiFetch('/rei/training', {
        method: 'POST',
        body: JSON.stringify({
          employeeId,
          courseName,
          completionDate,
          grade: grade || undefined,
          certificateUrl,
        }),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei', 'training'] });
      setTrModalOpen(false);
      setCourseName('');
      setGrade('');
      setCertFile(null);
    },
  });

  const docMutation = useMutation({
    mutationFn: async () => {
      if (!docFile) throw new Error('Seleccione o ficheiro do documento.');
      const fd = new FormData();
      fd.append('file', docFile);
      const uploaded = await apiFetch<{ url: string }>('/storage/upload?folder=arquivo', {
        method: 'POST',
        body: fd,
      });

      return apiFetch('/rei/archive', {
        method: 'POST',
        body: JSON.stringify({
          title: docTitle,
          category: docCategory,
          fileUrl: uploaded.url,
          expiryDate: docExpiry || undefined,
        }),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei', 'archive'] });
      setDocModalOpen(false);
      setDocTitle('');
      setDocFile(null);
    },
  });

  const trColumns: Array<ColumnDef<TrainingItem>> = [
    { key: 'emp', header: 'Funcionário', render: (t) => `${t.employee.employeeCode} — ${t.employee.fullName}` },
    { key: 'course', header: 'Curso / Formação', render: (t) => t.courseName },
    { key: 'date', header: 'Conclusão', render: (t) => formatDateMZ(t.completionDate) },
    { key: 'grade', header: 'Avaliação', render: (t) => t.grade ?? '—' },
    {
      key: 'cert',
      header: 'Certificado',
      render: (t) =>
        t.certificateUrl ? (
          <button
            type="button"
            onClick={() => void downloadAuthenticatedFile(t.certificateUrl!)}
            className="text-xs font-medium text-blue-900 hover:underline"
          >
            Abrir PDF
          </button>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
  ];

  const docColumns: Array<ColumnDef<CompanyDocumentItem>> = [
    { key: 'title', header: 'Documento', render: (d) => <span className="font-medium">{d.title}</span> },
    { key: 'cat', header: 'Categoria', render: (d) => d.category },
    { key: 'exp', header: 'Validade', render: (d) => formatDateMZ(d.expiryDate) },
    {
      key: 'link',
      header: 'Ficheiro',
      render: (d) => (
        <button
          type="button"
          onClick={() => void downloadAuthenticatedFile(d.fileUrl)}
          className="text-xs font-medium text-blue-900 hover:underline"
        >
          Abrir
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Formação &amp; Arquivo Documental
          </h2>
          <p className="text-xs text-slate-500">
            Certificados de formação e documentos institucionais (alvarás, licenças, certidões).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setDocModalOpen(true)}>
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Arquivar Documento</span>
          </Button>
          <Button
            onClick={() => {
              setEmployeeId(employees[0]?.id ?? '');
              setTrModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Registar Formação</span>
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-900">Formações Realizadas</h3>
        <DataTable columns={trColumns} data={trainings} keyExtractor={(t) => t.id} />
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-900">Arquivo Digital Corporativo</h3>
        <DataTable columns={docColumns} data={docs} keyExtractor={(d) => d.id} />
      </div>

      <Modal open={trModalOpen} onClose={() => setTrModalOpen(false)} title="Registar Formação">
        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            trMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Funcionário</label>
            <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} required className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm">
              <option value="">Seleccionar...</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.employeeCode} — {emp.fullName}</option>
              ))}
            </select>
          </div>
          <Input label="Nome do Curso" placeholder="Ex.: Segurança Bancária e Controlo de Acessos" value={courseName} onChange={(e) => setCourseName(e.target.value)} required />
          <Input label="Data de Conclusão" type="date" value={completionDate} onChange={(e) => setCompletionDate(e.target.value)} required />
          <Input label="Avaliação / Nota (Opcional)" placeholder="Ex.: Aprovado (18 valores)" value={grade} onChange={(e) => setGrade(e.target.value)} />
          <FileUploadPreview label="Certificado (Opcional)" value={certFile} onChange={setCertFile} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setTrModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={trMutation.isPending}>Guardar</Button>
          </div>
        </form>
      </Modal>

      <Modal open={docModalOpen} onClose={() => setDocModalOpen(false)} title="Arquivar Documento Institucional">
        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            docMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input label="Título do Documento" placeholder="Ex.: Alvará Comercial 2026" value={docTitle} onChange={(e) => setDocTitle(e.target.value)} required />
          <Input label="Categoria (ex.: Alvará, Certidão, Licença)" placeholder="Ex.: Alvará" value={docCategory} onChange={(e) => setDocCategory(e.target.value)} required />
          <Input label="Data de Validade (Opcional)" type="date" value={docExpiry} onChange={(e) => setDocExpiry(e.target.value)} />
          <FileUploadPreview label="Ficheiro Digitalizado" value={docFile} onChange={setDocFile} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDocModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={docMutation.isPending}>Arquivar</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
