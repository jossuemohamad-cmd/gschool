import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Eye, FileText, Pencil, Plus } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { FileUploadPreview } from '../../components/ui/FileUploadPreview';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { ApiError, apiFetch, downloadAuthenticatedFile } from '../../lib/api';
import { formatBI, formatCurrencyMT, formatDateMZ } from '../../utils/formatters';
import type {
  ReiBranchItem,
  ReiEmployeeItem,
  ReiEmployeeRoleHierarchy,
} from './rei.types';

export function ReiHrPage(): JSX.Element {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [filterBranchId, setFilterBranchId] = useState('');
  const [filterStatus, setFilterStatus] = useState<ReiEmployeeItem['status'] | ''>('');
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [viewingEmployee, setViewingEmployee] = useState<{
    id: string;
    employeeCode: string;
    fullName: string;
    photoUrl: string | null;
    roleHierarchy: string;
    biNumber: string;
    biExpiryDate: string;
    nuit: string | null;
    phone: string;
    address: string;
    baseSalary: string;
    contractStart: string;
    contractEnd: string | null;
    contractDocUrl: string | null;
    status: string;
    branch: ReiBranchItem;
    trainings: Array<{ id: string; courseName: string; completionDate: string; grade: string | null }>;
    assignedAssets: Array<{ id: string; code: string; description: string; category: string }>;
    payrolls?: Array<{ id: string; referenceMonth: string; netSalary: string; status: string }>;
  } | null>(null);
  const [editingEmployee, setEditingEmployee] = useState<ReiEmployeeItem | null>(null);
  const [editPhone, setEditPhone] = useState('');
  const [editSalary, setEditSalary] = useState('');
  const [editStatus, setEditStatus] = useState<ReiEmployeeItem['status']>('ACTIVO');
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<ReiBranchItem | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Branch form
  const [branchName, setBranchName] = useState('');
  const [branchProvince, setBranchProvince] = useState('Maputo');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchPhone, setBranchPhone] = useState('');

  // Employee form
  const [fullName, setFullName] = useState('');
  const [biNumber, setBiNumber] = useState('');
  const [biExpiryDate, setBiExpiryDate] = useState('');
  const [nuit, setNuit] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [roleHierarchy, setRoleHierarchy] =
    useState<ReiEmployeeRoleHierarchy>('VIGILANTE');
  const [baseSalary, setBaseSalary] = useState('9500.00');
  const [branchId, setBranchId] = useState('');
  const [contractStart, setContractStart] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [contractEnd, setContractEnd] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [contractDocFile, setContractDocFile] = useState<File | null>(null);

  const { data: branches = [] } = useQuery({
    queryKey: ['rei', 'branches'],
    queryFn: () => apiFetch<ReiBranchItem[]>('/rei/branches'),
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['rei', 'employees', search, filterBranchId, filterStatus],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (filterBranchId) params.set('branchId', filterBranchId);
      if (filterStatus) params.set('status', filterStatus);
      const qs = params.toString();
      return apiFetch<ReiEmployeeItem[]>(`/rei/hr/employees${qs ? `?${qs}` : ''}`);
    },
  });

  const createBranchMutation = useMutation({
    mutationFn: () =>
      editingBranch
        ? apiFetch(`/rei/branches/${editingBranch.id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              name: branchName,
              province: branchProvince,
              address: branchAddress,
              phone: branchPhone,
            }),
          })
        : apiFetch('/rei/branches', {
            method: 'POST',
            body: JSON.stringify({
              name: branchName,
              province: branchProvince,
              address: branchAddress,
              phone: branchPhone,
            }),
          }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei', 'branches'] });
      setEditingBranch(null);
      setBranchName('');
      setBranchAddress('');
      setBranchPhone('');
    },
  });

  const createEmployeeMutation = useMutation({
    mutationFn: async () => {
      let photoUrl: string | undefined;
      let contractDocUrl: string | undefined;

      if (photoFile) {
        const fd = new FormData();
        fd.append('file', photoFile);
        const uploaded = await apiFetch<{ url: string }>('/storage/upload?folder=rh-fotos', {
          method: 'POST',
          body: fd,
        });
        photoUrl = uploaded.url;
      }

      if (contractDocFile) {
        const fd = new FormData();
        fd.append('file', contractDocFile);
        const uploaded = await apiFetch<{ url: string }>('/storage/upload?folder=rh-contratos', {
          method: 'POST',
          body: fd,
        });
        contractDocUrl = uploaded.url;
      }

      return apiFetch('/rei/hr/employees', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          photoUrl,
          biNumber,
          biExpiryDate,
          nuit: nuit || undefined,
          phone,
          address,
          roleHierarchy,
          baseSalary,
          branchId,
          contractStart,
          contractEnd: contractEnd || undefined,
          contractDocUrl,
        }),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei'] });
      setEmpModalOpen(false);
      setFullName('');
      setBiNumber('');
      setContractEnd('');
      setPhotoFile(null);
      setContractDocFile(null);
      setErrorMsg(null);
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const updateEmployeeMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/rei/hr/employees/${editingEmployee!.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          phone: editPhone,
          baseSalary: editSalary,
          status: editStatus,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rei'] });
      setEditingEmployee(null);
    },
  });

  const columns: Array<ColumnDef<ReiEmployeeItem>> = [
    { key: 'code', header: 'Código', render: (e) => <span className="font-medium whitespace-nowrap">{e.employeeCode}</span> },
    { key: 'name', header: 'Nome Completo', render: (e) => e.fullName },
    { key: 'role', header: 'Função', render: (e) => e.roleHierarchy },
    { key: 'branch', header: 'Delegação', render: (e) => e.branch.province },
    { key: 'bi', header: 'BI / Validade', render: (e) => `${formatBI(e.biNumber)} (${formatDateMZ(e.biExpiryDate)})` },
    {
      key: 'salary',
      header: 'Salário Base',
      align: 'right',
      render: (e) => formatCurrencyMT(e.baseSalary),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (e) => (
        <Badge variant={e.status === 'ACTIVO' ? 'success' : 'warning'}>
          {e.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Acções',
      render: (e) => (
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            className="h-8 px-2.5 text-xs"
            onClick={() => {
              void apiFetch<NonNullable<typeof viewingEmployee>>(
                `/rei/hr/employees/${e.id}`,
              ).then(setViewingEmployee);
            }}
          >
            <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Ficha</span>
          </Button>
          <Button
            variant="secondary"
            className="h-8 px-2.5 text-xs"
            onClick={() => {
              setEditingEmployee(e);
              setEditPhone(e.phone);
              setEditSalary(e.baseSalary);
              setEditStatus(e.status);
            }}
          >
            <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Editar</span>
          </Button>
        </div>
      ),
    },
  ];

  function handleBranchSubmit(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    createBranchMutation.mutate();
  }

  function handleEmpSubmit(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    setErrorMsg(null);
    createEmployeeMutation.mutate();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Recursos Humanos &amp; Efectivos
          </h2>
          <p className="text-xs text-slate-500">
            Código único automático (RS-XXXX) e controlo de validade de BI.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setEditingBranch(null);
              setBranchName('');
              setBranchProvince('Maputo');
              setBranchAddress('');
              setBranchPhone('');
              setBranchModalOpen(true);
            }}
          >
            <Building2 className="w-4 h-4" strokeWidth={1.75} />
            <span>Delegações ({branches.length})</span>
          </Button>
          <Button
            onClick={() => {
              setBranchId(branches[0]?.id ?? '');
              setEmpModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Novo Funcionário</span>
          </Button>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={employees}
        keyExtractor={(e) => e.id}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Pesquisar por código, nome ou BI..."
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterBranchId}
              onChange={(e) => setFilterBranchId(e.target.value)}
              className="h-10 px-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
              aria-label="Filtrar por delegação"
            >
              <option value="">Todas Delegações</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.province} — {b.name}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as ReiEmployeeItem['status'] | '')}
              className="h-10 px-2.5 rounded-md border border-slate-300 bg-white text-sm text-slate-800"
              aria-label="Filtrar por estado"
            >
              <option value="">Todos Estados</option>
              <option value="ACTIVO">Activo</option>
              <option value="FERIAS">Férias</option>
              <option value="SUSPENSO">Suspenso</option>
              <option value="INACTIVO">Inactivo</option>
            </select>
          </div>
        }
        onExportPdf={() => void downloadAuthenticatedFile('/rei/finance/reports/employees?format=pdf')}
        onExportExcel={() =>
          void downloadAuthenticatedFile(
            '/rei/finance/reports/employees?format=xlsx',
            'rei-efectivos-provincia.xlsx',
          )
        }
      />

      <Modal
        open={branchModalOpen}
        onClose={() => {
          setBranchModalOpen(false);
          setEditingBranch(null);
        }}
        title={editingBranch ? `Editar Delegação — ${editingBranch.name}` : 'Delegações Provinciais'}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          {branches.length > 0 ? (
            <div className="border border-slate-200 rounded-md divide-y divide-slate-200 max-h-44 overflow-y-auto text-xs">
              {branches.map((b) => (
                <div key={b.id} className="px-3 py-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-900">{b.name}</span> ({b.province}) — {b.phone}
                  </div>
                  <Button
                    variant="secondary"
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      setEditingBranch(b);
                      setBranchName(b.name);
                      setBranchProvince(b.province);
                      setBranchAddress(b.address);
                      setBranchPhone(b.phone);
                    }}
                  >
                    Editar
                  </Button>
                </div>
              ))}
            </div>
          ) : null}

          <form onSubmit={handleBranchSubmit} className="space-y-3 pt-2 border-t border-slate-200">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {editingBranch ? 'Actualizar Delegação Seleccionada' : 'Nova Delegação Provincial'}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Nome da Delegação"
                placeholder="Ex.: Delegação Maputo Sede"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                required
              />
              <Input
                label="Província"
                placeholder="Ex.: Maputo"
                value={branchProvince}
                onChange={(e) => setBranchProvince(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Endereço"
                placeholder="Ex.: Av. 24 de Julho, n.º 120"
                value={branchAddress}
                onChange={(e) => setBranchAddress(e.target.value)}
                required
              />
              <Input
                label="Telefone"
                placeholder="Ex.: 84 000 0000"
                value={branchPhone}
                onChange={(e) => setBranchPhone(e.target.value)}
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              {editingBranch ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setEditingBranch(null);
                    setBranchName('');
                    setBranchAddress('');
                    setBranchPhone('');
                  }}
                >
                  Limpar Edição
                </Button>
              ) : null}
              <Button variant="secondary" onClick={() => setBranchModalOpen(false)}>
                Fechar
              </Button>
              <Button type="submit" disabled={createBranchMutation.isPending}>
                {editingBranch ? 'Actualizar' : 'Guardar'}
              </Button>
            </div>
          </form>
        </div>
      </Modal>

      <Modal
        open={empModalOpen}
        onClose={() => setEmpModalOpen(false)}
        title="Cadastrar Funcionário"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleEmpSubmit} className="space-y-4">
          {errorMsg ? (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          ) : null}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Nome Completo"
              placeholder="Ex.: João Sitoe"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Função
              </label>
              <select
                value={roleHierarchy}
                onChange={(e) =>
                  setRoleHierarchy(e.target.value as ReiEmployeeRoleHierarchy)
                }
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="VIGILANTE">Vigilante</option>
                <option value="CHEFE_POSTO">Chefe de Posto</option>
                <option value="SUPERVISOR">Supervisor</option>
                <option value="ADMIN">Administrativo</option>
                <option value="DIRECCAO">Direcção</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Número de BI"
              placeholder="Ex.: 110100998877B"
              value={biNumber}
              onChange={(e) => setBiNumber(e.target.value)}
              required
            />
            <Input
              label="Validade do BI"
              type="date"
              value={biExpiryDate}
              onChange={(e) => setBiExpiryDate(e.target.value)}
              required
            />
            <Input
              label="NUIT (Opcional)"
              placeholder="Ex.: 123456789"
              value={nuit}
              onChange={(e) => setNuit(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Telefone"
              placeholder="Ex.: 84 222 3344"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
            <Input
              label="Salário Base (MT)"
              type="number"
              step="0.01"
              placeholder="Ex.: 9500.00"
              value={baseSalary}
              onChange={(e) => setBaseSalary(e.target.value)}
              required
            />
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Delegação
              </label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="">Seleccionar...</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.province})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Endereço"
              placeholder="Ex.: Bairro Central, Maputo"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
            />
            <Input
              label="Início de Contrato"
              type="date"
              value={contractStart}
              onChange={(e) => setContractStart(e.target.value)}
              required
            />
            <Input
              label="Término de Contrato (Opcional)"
              type="date"
              value={contractEnd}
              onChange={(e) => setContractEnd(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FileUploadPreview label="Fotografia (Opcional)" value={photoFile} onChange={setPhotoFile} />
            <FileUploadPreview label="Contrato Digitalizado (Opcional)" value={contractDocFile} onChange={setContractDocFile} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEmpModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={createEmployeeMutation.isPending}>
              Cadastrar
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingEmployee)}
        onClose={() => setEditingEmployee(null)}
        title={`Editar Funcionário — ${editingEmployee?.employeeCode ?? ''}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateEmployeeMutation.mutate();
          }}
          className="space-y-4"
        >
          <p className="text-xs text-slate-500">
            Código único imutável: <strong className="text-slate-800">{editingEmployee?.employeeCode}</strong> — {editingEmployee?.fullName}
          </p>
          <Input label="Telefone" placeholder="Ex.: 84 222 3344" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} required />
          <Input label="Salário Base (MT)" type="number" step="0.01" placeholder="Ex.: 9500.00" value={editSalary} onChange={(e) => setEditSalary(e.target.value)} required />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Estado Profissional</label>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as ReiEmployeeItem['status'])}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="ACTIVO">Activo</option>
              <option value="FERIAS">Férias</option>
              <option value="SUSPENSO">Suspenso</option>
              <option value="INACTIVO">Inactivo</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditingEmployee(null)}>Cancelar</Button>
            <Button type="submit" disabled={updateEmployeeMutation.isPending}>Guardar</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(viewingEmployee)}
        onClose={() => setViewingEmployee(null)}
        title={`Ficha do Funcionário — ${viewingEmployee?.employeeCode ?? ''}`}
        maxWidthClass="max-w-2xl"
      >
        {viewingEmployee ? (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-md bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div><strong>Nome:</strong> {viewingEmployee.fullName}</div>
              <div><strong>Função:</strong> {viewingEmployee.roleHierarchy}</div>
              <div><strong>Delegação:</strong> {viewingEmployee.branch.name} ({viewingEmployee.branch.province})</div>
              <div><strong>BI / Validade:</strong> {formatBI(viewingEmployee.biNumber)} ({formatDateMZ(viewingEmployee.biExpiryDate)})</div>
              <div><strong>NUIT:</strong> {viewingEmployee.nuit ?? '—'}</div>
              <div><strong>Telefone:</strong> {viewingEmployee.phone}</div>
              <div><strong>Endereço:</strong> {viewingEmployee.address}</div>
              <div><strong>Salário Base:</strong> {formatCurrencyMT(viewingEmployee.baseSalary)}</div>
              <div><strong>Contrato:</strong> {formatDateMZ(viewingEmployee.contractStart)}{viewingEmployee.contractEnd ? ` até ${formatDateMZ(viewingEmployee.contractEnd)}` : ' (Indeterminado)'}</div>
              <div className="flex flex-wrap gap-3">
                {viewingEmployee.photoUrl ? (
                  <button
                    type="button"
                    onClick={() => void downloadAuthenticatedFile(viewingEmployee.photoUrl!)}
                    className="inline-flex items-center gap-1 text-blue-900 font-medium hover:underline"
                  >
                    <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Foto</span>
                  </button>
                ) : null}
                {viewingEmployee.contractDocUrl ? (
                  <button
                    type="button"
                    onClick={() => void downloadAuthenticatedFile(viewingEmployee.contractDocUrl!)}
                    className="inline-flex items-center gap-1 text-blue-900 font-medium hover:underline"
                  >
                    <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Contrato PDF</span>
                  </button>
                ) : null}
              </div>
            </div>
            <div>
              <h4 className="font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Formações ({viewingEmployee.trainings.length})
              </h4>
              {viewingEmployee.trainings.length === 0 ? (
                <p className="text-slate-500">Sem formações registadas.</p>
              ) : (
                <ul className="border border-slate-200 rounded divide-y divide-slate-200">
                  {viewingEmployee.trainings.map((t) => (
                    <li key={t.id} className="px-3 py-1.5 flex justify-between">
                      <span>{t.courseName}</span>
                      <span>{formatDateMZ(t.completionDate)} {t.grade ? `(${t.grade})` : ''}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h4 className="font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Património Atribuído ({viewingEmployee.assignedAssets.length})
              </h4>
              {viewingEmployee.assignedAssets.length === 0 ? (
                <p className="text-slate-500">Sem bens atribuídos.</p>
              ) : (
                <ul className="border border-slate-200 rounded divide-y divide-slate-200">
                  {viewingEmployee.assignedAssets.map((a) => (
                    <li key={a.id} className="px-3 py-1.5 flex justify-between">
                      <span>{a.code} — {a.description}</span>
                      <span>{a.category}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setViewingEmployee(null)}>Fechar</Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
