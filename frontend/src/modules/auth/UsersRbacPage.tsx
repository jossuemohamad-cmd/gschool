import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { ApiError, apiFetch } from '../../lib/api';
import { formatDateMZ } from '../../utils/formatters';
import { useAuth } from './AuthContext';
import type { ReiBranchItem } from '../rei-seguranca/rei.types';

interface OrgUserItem {
  id: string;
  name: string;
  email: string;
  isHoldingAdmin: boolean;
  twoFactorEnabled: boolean;
  active: boolean;
  roleCode: string;
  branchId: string | null;
  createdAt: string;
}

const WAMIR_ROLES = [
  { code: 'TESOURARIA', label: 'Tesouraria' },
  { code: 'DIRECTOR_ESCOLA', label: 'Director (Escola)' },
  { code: 'ADMIN_ESCOLA', label: 'Admin (Escola)' },
];

const REI_ROLES = [
  { code: 'DIR_ADMINISTRATIVA', label: 'Direcção Administrativa' },
  { code: 'DIR_FINANCEIRA', label: 'Direcção Financeira' },
  { code: 'DIR_OPERACIONAL', label: 'Direcção Operacional' },
  { code: 'DIR_COMERCIAL', label: 'Direcção Comercial' },
  { code: 'DELEGACAO', label: 'Delegação Provincial (Fase 2)' },
  { code: 'SUPERVISOR', label: 'Supervisor (Fase 2)' },
];

export function UsersRbacPage(): JSX.Element {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const orgCode = user?.activeOrganization.code ?? 'WAMIR';
  const roleOptions = orgCode === 'WAMIR' ? WAMIR_ROLES : REI_ROLES;

  const [modalOpen, setModalOpen] = useState(false);
  const [confirmToggleUser, setConfirmToggleUser] = useState<OrgUserItem | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleCode, setRoleCode] = useState(roleOptions[0].code);
  const [branchId, setBranchId] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: orgUsers = [] } = useQuery({
    queryKey: ['users', orgCode],
    queryFn: () => apiFetch<OrgUserItem[]>('/users'),
  });

  const { data: branches = [] } = useQuery({
    queryKey: ['rei', 'branches'],
    queryFn: () => apiFetch<ReiBranchItem[]>('/rei/branches'),
    enabled: orgCode === 'REI_SEGURANCA',
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
          roleCode,
          branchId: orgCode === 'REI_SEGURANCA' && branchId ? branchId : undefined,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      setModalOpen(false);
      setName('');
      setEmail('');
      setPassword('');
      setErrorMsg(null);
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      apiFetch(`/users/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ active }),
      }),
    onSuccess: () => {
      setConfirmToggleUser(null);
      void queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const columns: Array<ColumnDef<OrgUserItem>> = [
    { key: 'name', header: 'Nome', render: (u) => <span className="font-medium">{u.name}</span> },
    { key: 'email', header: 'E-mail', render: (u) => u.email },
    { key: 'role', header: 'Perfil', render: (u) => <Badge variant="neutral">{u.roleCode}</Badge> },
    {
      key: 'tfa',
      header: '2FA',
      render: (u) => (
        <Badge variant={u.twoFactorEnabled ? 'success' : 'warning'}>
          {u.twoFactorEnabled ? 'Activo' : 'Inactivo'}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (u) => (
        <Badge variant={u.active ? 'success' : 'error'}>
          {u.active ? 'Activo' : 'Desactivado'}
        </Badge>
      ),
    },
    { key: 'created', header: 'Criado em', render: (u) => formatDateMZ(u.createdAt) },
    {
      key: 'actions',
      header: 'Acções',
      render: (u) =>
        u.id !== user?.id ? (
          <Button
            variant="secondary"
            className="h-8 px-2.5 text-xs"
            onClick={() => setConfirmToggleUser(u)}
          >
            {u.active ? 'Desactivar' : 'Activar'}
          </Button>
        ) : (
          <span className="text-xs text-slate-400">Conta actual</span>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Utilizadores &amp; Perfis ({user?.activeOrganization.name})
          </h2>
          <p className="text-xs text-slate-500">
            Utilizadores criados aqui ficam isolados exclusivamente nesta instituição.
          </p>
        </div>
        <Button
          onClick={() => {
            setRoleCode(roleOptions[0].code);
            setErrorMsg(null);
            setModalOpen(true);
          }}
        >
          <Plus className="w-4 h-4" strokeWidth={1.75} />
          <span>Novo Utilizador</span>
        </Button>
      </div>

      <DataTable columns={columns} data={orgUsers} keyExtractor={(u) => u.id} />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Criar Utilizador — ${user?.activeOrganization.name}`}
      >
        <form
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            setErrorMsg(null);
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          {errorMsg ? (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          ) : null}
          <Input label="Nome Completo" placeholder="Ex.: Maria Tembe" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="E-mail" type="email" placeholder="Ex.: tesouraria@wamir.mz" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Input label="Palavra-passe (mín. 8 caracteres)" type="password" placeholder="Mínimo 8 caracteres" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Perfil de Acesso</label>
            <select
              value={roleCode}
              onChange={(e) => setRoleCode(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              {roleOptions.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          {orgCode === 'REI_SEGURANCA' ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Delegação (Opcional — Fase 2)
              </label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="">Sede / Todas</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.province})
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={createMutation.isPending}>Criar Utilizador</Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(confirmToggleUser)}
        onClose={() => setConfirmToggleUser(null)}
        onConfirm={() => {
          if (confirmToggleUser) {
            toggleMutation.mutate({
              id: confirmToggleUser.id,
              active: !confirmToggleUser.active,
            });
          }
        }}
        title={confirmToggleUser?.active ? 'Desactivar Utilizador' : 'Activar Utilizador'}
        message={
          confirmToggleUser
            ? `Tem a certeza que pretende ${confirmToggleUser.active ? 'desactivar' : 'activar'} a conta de ${confirmToggleUser.name} (${confirmToggleUser.email})?`
            : ''
        }
        confirmLabel={confirmToggleUser?.active ? 'Desactivar' : 'Activar'}
        variant={confirmToggleUser?.active ? 'danger' : 'primary'}
        loading={toggleMutation.isPending}
      />
    </div>
  );
}
