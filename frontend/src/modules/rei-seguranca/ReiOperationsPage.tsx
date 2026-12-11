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
import { formatDateMZ } from '../../utils/formatters';
import type {
  ReiAttendanceItem,
  ReiAttendanceStatus,
  ReiBranchItem,
  ReiContractItem,
  ReiEmployeeItem,
  ReiSecurityPostItem,
  ReiShift,
} from './rei.types';

export function ReiOperationsPage(): JSX.Element {
  const queryClient = useQueryClient();
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<ReiSecurityPostItem | null>(null);
  const [editPostStatus, setEditPostStatus] = useState<ReiSecurityPostItem['operationalStatus']>('ACTIVO');
  const [editSupervisorId, setEditSupervisorId] = useState('');
  const [attModalOpen, setAttModalOpen] = useState(false);

  // Post form
  const [contractId, setContractId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [postName, setPostName] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [province, setProvince] = useState('Maputo');
  const [district, setDistrict] = useState('KaMpfumo');
  const [requiredGuards, setRequiredGuards] = useState('2');
  const [isArmed, setIsArmed] = useState(false);

  // Attendance form
  const [attPostId, setAttPostId] = useState('');
  const [attEmployeeId, setAttEmployeeId] = useState('');
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [attShift, setAttShift] = useState<ReiShift>('DIURNO');
  const [attStatus, setAttStatus] = useState<ReiAttendanceStatus>('PRESENT');
  const [substituteEmployeeId, setSubstituteEmployeeId] = useState('');

  const { data: posts = [] } = useQuery({
    queryKey: ['rei', 'posts'],
    queryFn: () => apiFetch<ReiSecurityPostItem[]>('/rei/operations/posts'),
  });

  const { data: attendance = [] } = useQuery({
    queryKey: ['rei', 'attendance'],
    queryFn: () => apiFetch<ReiAttendanceItem[]>('/rei/operations/attendance'),
  });

  const { data: contracts = [] } = useQuery({
    queryKey: ['rei', 'contracts'],
    queryFn: () => apiFetch<ReiContractItem[]>('/rei/contracts'),
  });

  const { data: branches = [] } = useQuery({
    queryKey: ['rei', 'branches'],
    queryFn: () => apiFetch<ReiBranchItem[]>('/rei/branches'),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['rei', 'employees'],
    queryFn: () => apiFetch<ReiEmployeeItem[]>('/rei/hr/employees'),
  });

  const postMutation = useMutation({
    mutationFn: () =>
      apiFetch('/rei/operations/posts', {
        method: 'POST',
        body: JSON.stringify({
          contractId,
          branchId,
          name: postName,
          locationAddress,
          province,
          district,
          requiredGuards: Number.parseInt(requiredGuards, 10),
          isArmed,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei'] });
      setPostModalOpen(false);
      setPostName('');
    },
  });

  const updatePostMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/rei/operations/posts/${editingPost!.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          operationalStatus: editPostStatus,
          supervisorId: editSupervisorId || undefined,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei', 'posts'] });
      setEditingPost(null);
    },
  });

  const attMutation = useMutation({
    mutationFn: () =>
      apiFetch('/rei/operations/attendance', {
        method: 'POST',
        body: JSON.stringify({
          postId: attPostId,
          employeeId: attEmployeeId,
          date: attDate,
          shift: attShift,
          status: attStatus,
          substituteEmployeeId:
            attStatus === 'SUBSTITUTED' && substituteEmployeeId
              ? substituteEmployeeId
              : undefined,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei', 'attendance'] });
      setAttModalOpen(false);
    },
  });

  const postColumns: Array<ColumnDef<ReiSecurityPostItem>> = [
    { key: 'name', header: 'Posto', render: (p) => <span className="font-medium">{p.name}</span> },
    { key: 'client', header: 'Cliente / Contrato', render: (p) => `${p.contract.client.name} (${p.contract.referenceCode})` },
    { key: 'loc', header: 'Localização', render: (p) => `${p.province} — ${p.district}` },
    {
      key: 'armed',
      header: 'Modalidade',
      render: (p) => (
        <Badge variant={p.isArmed ? 'warning' : 'neutral'}>
          {p.isArmed ? 'Armado' : 'Não Armado'}
        </Badge>
      ),
    },
    { key: 'guards', header: 'Vigilantes', align: 'right', render: (p) => p.requiredGuards },
    {
      key: 'status',
      header: 'Estado',
      render: (p) => (
        <Badge variant={p.operationalStatus === 'ACTIVO' ? 'success' : 'warning'}>
          {p.operationalStatus}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Acções',
      render: (p) => (
        <Button
          variant="secondary"
          className="h-8 px-2.5 text-xs"
          onClick={() => {
            setEditingPost(p);
            setEditPostStatus(p.operationalStatus);
            setEditSupervisorId(p.supervisor?.id ?? '');
          }}
        >
          <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Gerir</span>
        </Button>
      ),
    },
  ];

  const attColumns: Array<ColumnDef<ReiAttendanceItem>> = [
    { key: 'date', header: 'Data', render: (a) => formatDateMZ(a.date) },
    { key: 'post', header: 'Posto', render: (a) => a.post.name },
    { key: 'emp', header: 'Vigilante', render: (a) => `${a.employee.employeeCode} — ${a.employee.fullName}` },
    { key: 'shift', header: 'Turno', render: (a) => a.shift },
    {
      key: 'status',
      header: 'Presença',
      render: (a) => (
        <Badge
          variant={
            a.status === 'PRESENT'
              ? 'success'
              : a.status === 'SUBSTITUTED'
                ? 'warning'
                : 'error'
          }
        >
          {a.status}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Postos de Segurança &amp; Presenças
          </h2>
          <p className="text-xs text-slate-500">
            Gestão operacional de postos, escalas e assiduidade diária.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setAttPostId(posts[0]?.id ?? '');
              setAttEmployeeId(employees[0]?.id ?? '');
              setAttModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Registar Presença</span>
          </Button>
          <Button
            onClick={() => {
              setContractId(contracts[0]?.id ?? '');
              setBranchId(branches[0]?.id ?? '');
              setPostModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Novo Posto</span>
          </Button>
        </div>
      </div>

      <DataTable columns={postColumns} data={posts} keyExtractor={(p) => p.id} />

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-slate-900">Registo de Presenças</h3>
        <DataTable columns={attColumns} data={attendance} keyExtractor={(a) => a.id} />
      </div>

      <Modal open={postModalOpen} onClose={() => setPostModalOpen(false)} title="Novo Posto de Segurança">
        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            postMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Contrato</label>
            <select
              value={contractId}
              onChange={(e) => setContractId(e.target.value)}
              required
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="">Seleccionar...</option>
              {contracts.map((c) => (
                <option key={c.id} value={c.id}>{c.referenceCode} — {c.client.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Delegação</label>
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              required
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="">Seleccionar...</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.province})</option>
              ))}
            </select>
          </div>
          <Input label="Nome do Posto" placeholder="Ex.: Portaria Principal Sede" value={postName} onChange={(e) => setPostName(e.target.value)} required />
          <Input label="Localização Exacta" placeholder="Ex.: Rua da Imprensa, n.º 45" value={locationAddress} onChange={(e) => setLocationAddress(e.target.value)} required />
          <div className="grid grid-cols-3 gap-3">
            <Input label="Província" placeholder="Ex.: Maputo" value={province} onChange={(e) => setProvince(e.target.value)} required />
            <Input label="Distrito" placeholder="Ex.: KaMpfumo" value={district} onChange={(e) => setDistrict(e.target.value)} required />
            <Input label="Vigilantes" type="number" placeholder="Ex.: 2" value={requiredGuards} onChange={(e) => setRequiredGuards(e.target.value)} required />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-800">
            <input type="checkbox" checked={isArmed} onChange={(e) => setIsArmed(e.target.checked)} />
            <span>Posto Armado</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPostModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={postMutation.isPending}>Criar Posto</Button>
          </div>
        </form>
      </Modal>

      <Modal open={attModalOpen} onClose={() => setAttModalOpen(false)} title="Registar Presença">
        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            attMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Posto</label>
            <select
              value={attPostId}
              onChange={(e) => setAttPostId(e.target.value)}
              required
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="">Seleccionar...</option>
              {posts.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Vigilante</label>
            <select
              value={attEmployeeId}
              onChange={(e) => setAttEmployeeId(e.target.value)}
              required
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="">Seleccionar...</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.employeeCode} — {emp.fullName}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input label="Data" type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} required />
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Turno</label>
              <select
                value={attShift}
                onChange={(e) => setAttShift(e.target.value as ReiShift)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="DIURNO">Diurno</option>
                <option value="NOCTURNO">Nocturno</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Estado</label>
              <select
                value={attStatus}
                onChange={(e) => setAttStatus(e.target.value as ReiAttendanceStatus)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="PRESENT">Presente</option>
                <option value="ABSENT">Falta</option>
                <option value="SUBSTITUTED">Substituído</option>
              </select>
            </div>
          </div>
          {attStatus === 'SUBSTITUTED' ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Vigilante Substituto (Obrigatório)
              </label>
              <select
                value={substituteEmployeeId}
                onChange={(e) => setSubstituteEmployeeId(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="">Seleccionar substituto...</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.employeeCode} — {emp.fullName}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAttModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={attMutation.isPending}>Registar</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingPost)}
        onClose={() => setEditingPost(null)}
        title={`Gerir Posto — ${editingPost?.name ?? ''}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updatePostMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Estado Operacional</label>
            <select
              value={editPostStatus}
              onChange={(e) =>
                setEditPostStatus(e.target.value as ReiSecurityPostItem['operationalStatus'])
              }
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="ACTIVO">Activo</option>
              <option value="INACTIVO">Inactivo</option>
              <option value="SUSPENSO">Suspenso</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Supervisor Responsável</label>
            <select
              value={editSupervisorId}
              onChange={(e) => setEditSupervisorId(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="">Sem supervisor atribuído</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.employeeCode} — {emp.fullName}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditingPost(null)}>Cancelar</Button>
            <Button type="submit" disabled={updatePostMutation.isPending}>Guardar</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
