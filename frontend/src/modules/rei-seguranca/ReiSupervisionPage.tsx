import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { FileUploadPreview } from '../../components/ui/FileUploadPreview';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { apiFetch, downloadAuthenticatedFile } from '../../lib/api';
import { formatDateMZ } from '../../utils/formatters';
import type { ReiEmployeeItem, ReiSecurityPostItem } from './rei.types';

type IncidentSeverity = 'BAIXA' | 'MEDIA' | 'ALTA' | 'CRITICA';

interface SupervisionVisitItem {
  id: string;
  visitDate: string;
  notes: string;
  photosUrls: string[];
  post: { name: string };
  supervisor: { employeeCode: string; fullName: string };
}

interface IncidentItem {
  id: string;
  occurredAt: string;
  description: string;
  severity: IncidentSeverity;
  correctiveActions: string;
  reportedBy: string;
  post: { name: string };
}

export function ReiSupervisionPage(): JSX.Element {
  const queryClient = useQueryClient();
  const [visitModalOpen, setVisitModalOpen] = useState(false);
  const [incModalOpen, setIncModalOpen] = useState(false);

  // Visit form
  const [postId, setPostId] = useState('');
  const [supervisorId, setSupervisorId] = useState('');
  const [visitDate, setVisitDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  // Incident form
  const [incPostId, setIncPostId] = useState('');
  const [occurredAt, setOccurredAt] = useState(new Date().toISOString().slice(0, 16));
  const [severity, setSeverity] = useState<IncidentSeverity>('MEDIA');
  const [description, setDescription] = useState('');
  const [correctiveActions, setCorrectiveActions] = useState('');
  const [reportedBy, setReportedBy] = useState('');

  const { data: visits = [] } = useQuery({
    queryKey: ['rei', 'supervision'],
    queryFn: () => apiFetch<SupervisionVisitItem[]>('/rei/supervision'),
  });

  const { data: incidents = [] } = useQuery({
    queryKey: ['rei', 'incidents'],
    queryFn: () => apiFetch<IncidentItem[]>('/rei/incidents'),
  });

  const { data: posts = [] } = useQuery({
    queryKey: ['rei', 'posts'],
    queryFn: () => apiFetch<ReiSecurityPostItem[]>('/rei/operations/posts'),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['rei', 'employees'],
    queryFn: () => apiFetch<ReiEmployeeItem[]>('/rei/hr/employees'),
  });

  const visitMutation = useMutation({
    mutationFn: async () => {
      const photosUrls: string[] = [];
      if (photoFile) {
        const fd = new FormData();
        fd.append('file', photoFile);
        const uploaded = await apiFetch<{ url: string }>('/storage/upload?folder=supervisao', {
          method: 'POST',
          body: fd,
        });
        photosUrls.push(uploaded.url);
      }

      return apiFetch('/rei/supervision', {
        method: 'POST',
        body: JSON.stringify({
          postId,
          supervisorId,
          visitDate,
          notes,
          photosUrls,
        }),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei', 'supervision'] });
      setVisitModalOpen(false);
      setNotes('');
      setPhotoFile(null);
    },
  });

  const incMutation = useMutation({
    mutationFn: () =>
      apiFetch('/rei/incidents', {
        method: 'POST',
        body: JSON.stringify({
          postId: incPostId,
          occurredAt,
          severity,
          description,
          correctiveActions,
          reportedBy,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei'] });
      setIncModalOpen(false);
      setDescription('');
      setCorrectiveActions('');
    },
  });

  const visitColumns: Array<ColumnDef<SupervisionVisitItem>> = [
    { key: 'date', header: 'Data', render: (v) => formatDateMZ(v.visitDate) },
    { key: 'post', header: 'Posto', render: (v) => v.post.name },
    { key: 'sup', header: 'Supervisor', render: (v) => `${v.supervisor.employeeCode} — ${v.supervisor.fullName}` },
    { key: 'notes', header: 'Relatório', render: (v) => v.notes },
    {
      key: 'photos',
      header: 'Evidências',
      render: (v) =>
        v.photosUrls && v.photosUrls.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {v.photosUrls.map((url, idx) => (
              <button
                key={url}
                type="button"
                onClick={() => void downloadAuthenticatedFile(url)}
                className="text-xs font-medium text-blue-900 hover:underline"
              >
                Foto {idx + 1}
              </button>
            ))}
          </div>
        ) : (
          <span className="text-xs text-slate-400">Sem fotos</span>
        ),
    },
  ];

  const incColumns: Array<ColumnDef<IncidentItem>> = [
    { key: 'date', header: 'Data', render: (i) => formatDateMZ(i.occurredAt) },
    { key: 'post', header: 'Posto', render: (i) => i.post.name },
    {
      key: 'sev',
      header: 'Gravidade',
      render: (i) => (
        <Badge
          variant={
            i.severity === 'CRITICA' || i.severity === 'ALTA'
              ? 'error'
              : i.severity === 'MEDIA'
                ? 'warning'
                : 'neutral'
          }
        >
          {i.severity}
        </Badge>
      ),
    },
    { key: 'desc', header: 'Descrição', render: (i) => i.description },
    { key: 'actions', header: 'Medidas Correctivas', render: (i) => i.correctiveActions },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Supervisão &amp; Ocorrências em Campo
          </h2>
          <p className="text-xs text-slate-500">
            Optimizado para registo rápido via telemóvel ou tablet pelos supervisores.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setIncPostId(posts[0]?.id ?? '');
              setIncModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Registar Ocorrência</span>
          </Button>
          <Button
            onClick={() => {
              setPostId(posts[0]?.id ?? '');
              setSupervisorId(employees[0]?.id ?? '');
              setVisitModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Nova Visita de Supervisão</span>
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-900">Visitas de Fiscalização</h3>
        <DataTable columns={visitColumns} data={visits} keyExtractor={(v) => v.id} />
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-900">Registo de Ocorrências</h3>
        <DataTable
          columns={incColumns}
          data={incidents}
          keyExtractor={(i) => i.id}
          onExportPdf={() => void downloadAuthenticatedFile('/rei/finance/reports/incidents?format=pdf')}
          onExportExcel={() =>
            void downloadAuthenticatedFile(
              '/rei/finance/reports/incidents?format=xlsx',
              'rei-ocorrencias.xlsx',
            )
          }
        />
      </div>

      <Modal open={visitModalOpen} onClose={() => setVisitModalOpen(false)} title="Registar Visita de Supervisão">
        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            visitMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Posto</label>
            <select value={postId} onChange={(e) => setPostId(e.target.value)} required className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm">
              <option value="">Seleccionar...</option>
              {posts.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Supervisor</label>
            <select value={supervisorId} onChange={(e) => setSupervisorId(e.target.value)} required className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm">
              <option value="">Seleccionar...</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.employeeCode} — {emp.fullName}</option>
              ))}
            </select>
          </div>
          <Input label="Data da Visita" type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} required />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Relatório de Conformidade</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              required
              rows={3}
              className="w-full p-3 rounded-md border border-slate-300 text-sm"
            />
          </div>
          <FileUploadPreview label="Fotografia de Evidência" accept="image/*" value={photoFile} onChange={setPhotoFile} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setVisitModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={visitMutation.isPending}>Registar Visita</Button>
          </div>
        </form>
      </Modal>

      <Modal open={incModalOpen} onClose={() => setIncModalOpen(false)} title="Registar Ocorrência">
        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            incMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Posto</label>
            <select value={incPostId} onChange={(e) => setIncPostId(e.target.value)} required className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm">
              <option value="">Seleccionar...</option>
              {posts.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Data/Hora" type="datetime-local" value={occurredAt} onChange={(e) => setOccurredAt(e.target.value)} required />
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Gravidade</label>
              <select value={severity} onChange={(e) => setSeverity(e.target.value as IncidentSeverity)} className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm">
                <option value="BAIXA">Baixa</option>
                <option value="MEDIA">Média</option>
                <option value="ALTA">Alta</option>
                <option value="CRITICA">Crítica</option>
              </select>
            </div>
          </div>
          <Input label="Descrição do Incidente" placeholder="Ex.: Tentativa de intrusão no perímetro norte" value={description} onChange={(e) => setDescription(e.target.value)} required />
          <Input label="Medidas Correctivas" placeholder="Ex.: Reforço da iluminação e ronda adicional" value={correctiveActions} onChange={(e) => setCorrectiveActions(e.target.value)} required />
          <Input label="Reportado por" placeholder="Ex.: Supervisor Carlos Mabote" value={reportedBy} onChange={(e) => setReportedBy(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setIncModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={incMutation.isPending}>Registar Ocorrência</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
