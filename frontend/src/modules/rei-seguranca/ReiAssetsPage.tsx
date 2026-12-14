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
import type { ReiBranchItem, ReiEmployeeItem, ReiSecurityPostItem } from './rei.types';

type AssetCategory = 'VIATURA' | 'UNIFORME' | 'EQUIPAMENTO';
type AssetCondition = 'BOM' | 'RAZOAVEL' | 'DANIFICADO' | 'MANUTENCAO';

interface AssetItem {
  id: string;
  category: AssetCategory;
  code: string;
  description: string;
  condition: AssetCondition;
  assignedEmployeeId?: string | null;
  assignedPostId?: string | null;
  branch: ReiBranchItem;
  assignedEmployee?: { employeeCode: string; fullName: string } | null;
  assignedPost?: { name: string } | null;
}

export function ReiAssetsPage(): JSX.Element {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<AssetItem | null>(null);
  const [editCondition, setEditCondition] = useState<AssetCondition>('BOM');
  const [editEmployeeId, setEditEmployeeId] = useState('');
  const [editPostId, setEditPostId] = useState('');
  const [category, setCategory] = useState<AssetCategory>('EQUIPAMENTO');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [branchId, setBranchId] = useState('');

  const { data: assets = [] } = useQuery({
    queryKey: ['rei', 'assets'],
    queryFn: () => apiFetch<AssetItem[]>('/rei/assets'),
  });

  const { data: branches = [] } = useQuery({
    queryKey: ['rei', 'branches'],
    queryFn: () => apiFetch<ReiBranchItem[]>('/rei/branches'),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['rei', 'employees'],
    queryFn: () => apiFetch<ReiEmployeeItem[]>('/rei/hr/employees'),
  });

  const { data: posts = [] } = useQuery({
    queryKey: ['rei', 'posts'],
    queryFn: () => apiFetch<ReiSecurityPostItem[]>('/rei/operations/posts'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/rei/assets', {
        method: 'POST',
        body: JSON.stringify({
          category,
          code,
          description,
          branchId,
          assignedEmployeeId: editEmployeeId || undefined,
          assignedPostId: editPostId || undefined,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei', 'assets'] });
      setModalOpen(false);
      setCode('');
      setDescription('');
      setEditEmployeeId('');
      setEditPostId('');
    },
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/rei/assets/${editingAsset!.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          condition: editCondition,
          assignedEmployeeId: editEmployeeId || null,
          assignedPostId: editPostId || null,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei', 'assets'] });
      setEditingAsset(null);
    },
  });

  const columns: Array<ColumnDef<AssetItem>> = [
    { key: 'code', header: 'Código', render: (a) => <span className="font-medium whitespace-nowrap">{a.code}</span> },
    { key: 'cat', header: 'Categoria', render: (a) => a.category },
    { key: 'desc', header: 'Descrição', render: (a) => a.description },
    { key: 'branch', header: 'Delegação', render: (a) => a.branch.province },
    {
      key: 'assigned',
      header: 'Afectação',
      render: (a) =>
        a.assignedEmployee
          ? `${a.assignedEmployee.employeeCode} — ${a.assignedEmployee.fullName}`
          : a.assignedPost
            ? a.assignedPost.name
            : 'Disponível',
    },
    {
      key: 'cond',
      header: 'Estado',
      render: (a) => (
        <Badge variant={a.condition === 'BOM' ? 'success' : 'warning'}>
          {a.condition}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Acções',
      render: (a) => (
        <Button
          variant="secondary"
          className="h-8 px-2.5 text-xs"
          onClick={() => {
            setEditingAsset(a);
            setEditCondition(a.condition);
            setEditEmployeeId(a.assignedEmployeeId ?? '');
            setEditPostId(a.assignedPostId ?? '');
          }}
        >
          <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Gerir</span>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Gestão de Património
          </h2>
          <p className="text-xs text-slate-500">
            Controlo de viaturas, uniformes e equipamentos por delegação/posto.
          </p>
        </div>
        <Button
          onClick={() => {
            setBranchId(branches[0]?.id ?? '');
            setModalOpen(true);
          }}
        >
          <Plus className="w-4 h-4" strokeWidth={1.75} />
          <span>Registar Bem</span>
        </Button>
      </div>

      <DataTable columns={columns} data={assets} keyExtractor={(a) => a.id} />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Registar Bem Patrimonial">
        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Categoria</label>
            <select value={category} onChange={(e) => setCategory(e.target.value as AssetCategory)} className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm">
              <option value="VIATURA">Viatura</option>
              <option value="UNIFORME">Uniforme</option>
              <option value="EQUIPAMENTO">Equipamento</option>
            </select>
          </div>
          <Input label="Código / Matrícula" placeholder="Ex.: EQP-001 ou AAB-123-MP" value={code} onChange={(e) => setCode(e.target.value)} required />
          <Input label="Descrição" placeholder="Ex.: Rádio comunicador Motorola" value={description} onChange={(e) => setDescription(e.target.value)} required />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Delegação</label>
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)} required className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm">
              <option value="">Seleccionar...</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.province})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Atribuir a Funcionário (Opcional)</label>
            <select
              value={editEmployeeId}
              onChange={(e) => setEditEmployeeId(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="">Nenhum</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.employeeCode} — {emp.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Atribuir a Posto (Opcional)</label>
            <select
              value={editPostId}
              onChange={(e) => setEditPostId(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="">Nenhum</option>
              {posts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={createMutation.isPending}>Guardar</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingAsset)}
        onClose={() => setEditingAsset(null)}
        title={`Actualizar Estado — ${editingAsset?.code ?? ''}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Estado de Conservação</label>
            <select
              value={editCondition}
              onChange={(e) => setEditCondition(e.target.value as AssetCondition)}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="BOM">Bom</option>
              <option value="RAZOAVEL">Razoável</option>
              <option value="DANIFICADO">Danificado</option>
              <option value="MANUTENCAO">Em Manutenção</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Atribuir a Funcionário (Opcional)</label>
            <select
              value={editEmployeeId}
              onChange={(e) => setEditEmployeeId(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="">Nenhum</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.employeeCode} — {emp.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Atribuir a Posto (Opcional)</label>
            <select
              value={editPostId}
              onChange={(e) => setEditPostId(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="">Nenhum</option>
              {posts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditingAsset(null)}>Cancelar</Button>
            <Button type="submit" disabled={updateMutation.isPending}>Actualizar</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
