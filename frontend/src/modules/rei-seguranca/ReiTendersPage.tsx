import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { apiFetch } from '../../lib/api';
import { formatCurrencyMT, formatDateMZ } from '../../utils/formatters';

type TenderPlatform = 'UFSA' | 'FORA_UFSA';
type TenderStatus = 'EM_PREPARACAO' | 'SUBMETIDO' | 'EM_AVALIACAO' | 'GANHO' | 'PERDIDO';

interface TenderItem {
  id: string;
  title: string;
  entityName: string;
  platform: TenderPlatform;
  submissionDeadline: string;
  estimatedValue: string;
  status: TenderStatus;
}

export function ReiTendersPage(): JSX.Element {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTender, setEditingTender] = useState<TenderItem | null>(null);
  const [editStatus, setEditStatus] = useState<TenderStatus>('EM_PREPARACAO');
  const [title, setTitle] = useState('');
  const [entityName, setEntityName] = useState('');
  const [platform, setPlatform] = useState<TenderPlatform>('UFSA');
  const [submissionDeadline, setSubmissionDeadline] = useState('');
  const [estimatedValue, setEstimatedValue] = useState('');

  const { data: tenders = [] } = useQuery({
    queryKey: ['rei', 'tenders'],
    queryFn: () => apiFetch<TenderItem[]>('/rei/tenders'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/rei/tenders', {
        method: 'POST',
        body: JSON.stringify({
          title,
          entityName,
          platform,
          submissionDeadline,
          estimatedValue,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei', 'tenders'] });
      setModalOpen(false);
      setTitle('');
      setEntityName('');
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/rei/tenders/${editingTender!.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: editStatus }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei', 'tenders'] });
      setEditingTender(null);
    },
  });

  const columns: Array<ColumnDef<TenderItem>> = [
    { key: 'title', header: 'Concurso', render: (t) => <span className="font-medium">{t.title}</span> },
    { key: 'entity', header: 'Entidade', render: (t) => t.entityName },
    { key: 'plat', header: 'Plataforma', render: (t) => t.platform === 'UFSA' ? 'UFSA' : 'Fora da UFSA' },
    { key: 'deadline', header: 'Prazo', render: (t) => formatDateMZ(t.submissionDeadline) },
    {
      key: 'val',
      header: 'Valor Estimado',
      align: 'right',
      render: (t) => formatCurrencyMT(t.estimatedValue),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (t) => (
        <Badge
          variant={
            t.status === 'GANHO'
              ? 'success'
              : t.status === 'PERDIDO'
                ? 'error'
                : 'warning'
          }
        >
          {t.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Acções',
      render: (t) => (
        <Button
          variant="secondary"
          className="h-8 px-2.5 text-xs"
          onClick={() => {
            setEditingTender(t);
            setEditStatus(t.status);
          }}
        >
          <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Estado</span>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Concursos Públicos &amp; Privados
          </h2>
          <p className="text-xs text-slate-500">
            Gestão de processos via UFSA e sector privado.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="w-4 h-4" strokeWidth={1.75} />
          <span>Novo Concurso</span>
        </Button>
      </div>

      <DataTable columns={columns} data={tenders} keyExtractor={(t) => t.id} />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Registar Concurso">
        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input label="Título do Concurso" placeholder="Ex.: Serviços de Segurança Armada 2026" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <Input label="Entidade Adjudicante" placeholder="Ex.: Ministério das Finanças" value={entityName} onChange={(e) => setEntityName(e.target.value)} required />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Plataforma</label>
            <select value={platform} onChange={(e) => setPlatform(e.target.value as TenderPlatform)} className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm">
              <option value="UFSA">UFSA</option>
              <option value="FORA_UFSA">Fora da UFSA</option>
            </select>
          </div>
          <Input label="Prazo de Submissão" type="date" value={submissionDeadline} onChange={(e) => setSubmissionDeadline(e.target.value)} required />
          <Input label="Valor Estimado (MT)" type="number" step="0.01" placeholder="Ex.: 2500000.00" value={estimatedValue} onChange={(e) => setEstimatedValue(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={createMutation.isPending}>Guardar</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingTender)}
        onClose={() => setEditingTender(null)}
        title={`Actualizar Concurso — ${editingTender?.title ?? ''}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateStatusMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Estado do Concurso</label>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as TenderStatus)}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="EM_PREPARACAO">Em Preparação</option>
              <option value="SUBMETIDO">Submetido</option>
              <option value="EM_AVALIACAO">Em Avaliação</option>
              <option value="GANHO">Ganho</option>
              <option value="PERDIDO">Perdido</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditingTender(null)}>Cancelar</Button>
            <Button type="submit" disabled={updateStatusMutation.isPending}>Actualizar</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
