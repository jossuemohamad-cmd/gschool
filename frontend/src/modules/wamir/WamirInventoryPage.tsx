import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PackagePlus, UserCheck } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { ApiError, apiFetch } from '../../lib/api';
import { formatCurrencyMT, formatDateTimeMZ } from '../../utils/formatters';
import type {
  WamirInventoryItem,
  WamirMaterialAssignmentItem,
  WamirStudentItem,
} from './wamir.types';

export function WamirInventoryPage(): JSX.Element {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'STOCK' | 'ASSIGNMENTS'>('STOCK');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('MATERIAL_ESCOLAR');
  const [unitPrice, setUnitPrice] = useState('500');
  const [stockQty, setStockQty] = useState('20');
  const [minStock, setMinStock] = useState('5');

  const [assignStudentId, setAssignStudentId] = useState('');
  const [assignItemId, setAssignItemId] = useState('');
  const [assignQty, setAssignQty] = useState('1');
  const [assignNotes, setAssignNotes] = useState('');

  const { data: items = [] } = useQuery({
    queryKey: ['wamir', 'inventory'],
    queryFn: () => apiFetch<WamirInventoryItem[]>('/wamir/ops/inventory'),
  });

  const { data: assignments = [] } = useQuery({
    queryKey: ['wamir', 'inventory-assignments'],
    queryFn: () => apiFetch<WamirMaterialAssignmentItem[]>('/wamir/ops/inventory/assign'),
  });

  const { data: students = [] } = useQuery({
    queryKey: ['wamir', 'students'],
    queryFn: () => apiFetch<WamirStudentItem[]>('/wamir/students'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/wamir/ops/inventory', {
        method: 'POST',
        body: JSON.stringify({
          name,
          category,
          unitPrice,
          stockQty: Number(stockQty),
          minStock: Number(minStock),
        }),
      }),
    onSuccess: () => {
      setConfirmSaveOpen(false);
      setNewOpen(false);
      setName('');
      setNotice('Artigo adicionado ao stock com sucesso.');
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
    },
    onError: (err) => {
      setConfirmSaveOpen(false);
      setErrorMsg(err instanceof ApiError ? err.message : 'Erro ao guardar artigo.');
    },
  });

  const assignMutation = useMutation({
    mutationFn: () =>
      apiFetch('/wamir/ops/inventory/assign', {
        method: 'POST',
        body: JSON.stringify({
          studentId: assignStudentId,
          itemId: assignItemId,
          quantity: Number(assignQty),
          notes: assignNotes || undefined,
        }),
      }),
    onSuccess: () => {
      setAssignOpen(false);
      setAssignNotes('');
      setNotice('Material atribuído ao aluno e stock actualizado.');
      void queryClient.invalidateQueries({ queryKey: ['wamir'] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Erro ao atribuir material.'),
  });

  const filteredStock = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      if (catFilter && i.category !== catFilter) return false;
      if (!q) return true;
      return i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q);
    });
  }, [items, catFilter, search]);

  const stockCols: Array<ColumnDef<WamirInventoryItem>> = [
    { key: 'sku', header: 'SKU', render: (i) => <span className="font-mono font-semibold whitespace-nowrap">{i.sku}</span> },
    { key: 'name', header: 'Artigo', render: (i) => <span className="font-medium text-slate-900">{i.name}</span> },
    { key: 'cat', header: 'Categoria', render: (i) => <Badge variant="neutral">{i.category}</Badge> },
    { key: 'price', header: 'Preço Unitário', align: 'right', render: (i) => formatCurrencyMT(i.unitPrice) },
    {
      key: 'qty',
      header: 'Stock Actual',
      align: 'center',
      render: (i) => (
        <Badge variant={i.stockQty <= i.minStock ? 'error' : 'success'}>
          {i.stockQty} un.
        </Badge>
      ),
    },
  ];

  const assignCols: Array<ColumnDef<WamirMaterialAssignmentItem>> = [
    { key: 'date', header: 'Data e Hora', render: (a) => formatDateTimeMZ(a.assignedAt) },
    {
      key: 'student',
      header: 'Aluno',
      render: (a) => `${a.student?.fullName ?? '—'} (${a.student?.studentCode ?? '—'})`,
    },
    { key: 'item', header: 'Material / Kit / Uniforme', render: (a) => a.item?.name ?? '—' },
    { key: 'qty', header: 'Qtd.', align: 'center', render: (a) => `${a.quantity}` },
    { key: 'notes', header: 'Observação', render: (a) => a.notes ?? '—' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
        <div className="flex items-center gap-2">
          <Button variant={tab === 'STOCK' ? 'primary' : 'secondary'} className="h-9 text-xs" onClick={() => setTab('STOCK')}>
            Stock &amp; Património ({items.length})
          </Button>
          <Button variant={tab === 'ASSIGNMENTS' ? 'primary' : 'secondary'} className="h-9 text-xs" onClick={() => setTab('ASSIGNMENTS')}>
            Atribuições a Alunos ({assignments.length})
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="success" onClick={() => { setErrorMsg(null); setAssignOpen(true); }}>
            <UserCheck className="w-4 h-4" />
            <span>Atribuir a Aluno</span>
          </Button>
          <Button variant="primary" onClick={() => { setErrorMsg(null); setNewOpen(true); }}>
            <PackagePlus className="w-4 h-4" />
            <span>Novo Artigo</span>
          </Button>
        </div>
      </div>

      {notice ? <div className="p-3 rounded bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{notice}</div> : null}
      {errorMsg ? <div className="p-3 rounded bg-red-50 border border-red-200 text-sm text-red-700">{errorMsg}</div> : null}

      {tab === 'STOCK' ? (
        <DataTable
          columns={stockCols}
          data={filteredStock}
          keyExtractor={(i) => i.id}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Pesquisar artigo ou SKU..."
          filters={
            <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm">
              <option value="">Todas as categorias</option>
              <option value="MATERIAL_ESCOLAR">Material Escolar / Didático</option>
              <option value="UNIFORME">Uniformes</option>
              <option value="KIT_ESTAGIO">Kits de Estágio</option>
              <option value="PATRIMONIO">Património da Empresa</option>
            </select>
          }
        />
      ) : (
        <DataTable
          columns={assignCols}
          data={assignments}
          keyExtractor={(a) => a.id}
          emptyMessage="Nenhuma atribuição de material registada."
        />
      )}

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Novo Artigo de Material / Património" maxWidthClass="max-w-lg">
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nome do Artigo *</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Categoria *</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 bg-white text-sm">
              <option value="MATERIAL_ESCOLAR">Material Escolar / Didático</option>
              <option value="UNIFORME">Uniformes</option>
              <option value="KIT_ESTAGIO">Kits de Estágio</option>
              <option value="PATRIMONIO">Património da Empresa</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Preço (MT)</label>
              <input type="number" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Stock Inicial</label>
              <input type="number" value={stockQty} onChange={(e) => setStockQty(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Stock Mínimo</label>
              <input type="number" value={minStock} onChange={(e) => setMinStock(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="danger" onClick={() => setNewOpen(false)}>Cancelar</Button>
            <Button variant="success" disabled={!name} onClick={() => setConfirmSaveOpen(true)}>Guardar</Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={confirmSaveOpen}
        onClose={() => setConfirmSaveOpen(false)}
        onConfirm={() => createMutation.mutate()}
        title="Confirmar Novo Artigo"
        message={`Confirma o registo de "${name}" no stock?`}
        confirmLabel="Guardar"
        variant="primary"
        loading={createMutation.isPending}
      />

      <Modal open={assignOpen} onClose={() => setAssignOpen(false)} title="Atribuir Material / Kit / Uniforme ao Aluno" maxWidthClass="max-w-lg">
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Aluno *</label>
            <select value={assignStudentId} onChange={(e) => setAssignStudentId(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 bg-white text-sm">
              <option value="">Seleccionar aluno...</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.studentCode} — {s.fullName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Material / Uniforme / Kit *</label>
            <select value={assignItemId} onChange={(e) => setAssignItemId(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 bg-white text-sm">
              <option value="">Seleccionar artigo...</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>{i.name} (Stock: {i.stockQty})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Quantidade</label>
            <input type="number" min={1} value={assignQty} onChange={(e) => setAssignQty(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Observações</label>
            <input type="text" value={assignNotes} onChange={(e) => setAssignNotes(e.target.value)} placeholder="Ex.: Kit de estágio completo" className="w-full h-9 px-3 rounded border border-slate-300 text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="danger" onClick={() => setAssignOpen(false)}>Cancelar</Button>
            <Button variant="success" disabled={!assignStudentId || !assignItemId || assignMutation.isPending} onClick={() => assignMutation.mutate()}>
              Confirmar Atribuição
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
