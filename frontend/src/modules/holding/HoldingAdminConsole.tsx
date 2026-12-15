import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Database,
  GraduationCap,
  History,
  KeyRound,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Server,
  Shield,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { ApiError, apiFetch } from '../../lib/api';
import type { OrganizationCode, UserSession } from '../../types/common';
import { formatDateMZ } from '../../utils/formatters';

interface HoldingAdminConsoleProps {
  user: UserSession;
  onEnterCompany: (code: OrganizationCode) => Promise<void>;
  onOpenTwoFactor: () => void;
  onLogout: () => void;
}

type ConsoleTab = 'health' | 'users' | 'audit';

interface GlobalHealthResponse {
  checkedAt: string;
  apiStatus: 'ONLINE';
  dbStatus: 'ONLINE' | 'DEGRADED';
  dbLatencyMs: number;
  uptimeSeconds: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  users: { total: number; active: number; suspended: number; with2FA: number };
  wamir: {
    activeStudents: number;
    overdueTuitions: number;
    openCashRegisters: number;
    totalTransactions: number;
  };
  rei: {
    activeEmployees: number;
    activeContracts: number;
    activePosts: number;
    branches: number;
  };
  unresolvedAlerts: Array<{
    id: string;
    type: string;
    message: string;
    dueDate: string;
    organizationCode: OrganizationCode;
    organizationName: string;
  }>;
  recentAuditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
    userName: string;
    userEmail: string;
    organizationCode: OrganizationCode;
    organizationName: string;
  }>;
}

interface GlobalUserRow {
  id: string;
  membershipId: string;
  name: string;
  email: string;
  isHoldingAdmin: boolean;
  twoFactorEnabled: boolean;
  active: boolean;
  roleCode: string;
  branchId: string | null;
  branchLabel: string | null;
  organizationId: string;
  organizationCode: OrganizationCode;
  organizationName: string;
  createdAt: string;
}

interface BranchOption {
  id: string;
  name: string;
  province: string;
}

const WAMIR_ROLES = [
  { code: 'ADMIN_ESCOLA', label: 'Administrador (Escola)' },
  { code: 'DIRECTOR_ESCOLA', label: 'Director (Escola)' },
  { code: 'TESOURARIA', label: 'Tesouraria' },
];

const REI_ROLES = [
  { code: 'DIRECTOR_EXECUTIVO', label: 'Director Executivo' },
  { code: 'DIR_ADMINISTRATIVA', label: 'Direcção Administrativa' },
  { code: 'DIR_FINANCEIRA', label: 'Direcção Financeira' },
  { code: 'DIR_OPERACIONAL', label: 'Direcção Operacional' },
  { code: 'DIR_COMERCIAL', label: 'Direcção Comercial' },
  { code: 'DELEGACAO', label: 'Delegação Provincial' },
  { code: 'SUPERVISOR', label: 'Supervisor de Campo' },
];

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${sec % 60}s`;
}

export function HoldingAdminConsole({
  user,
  onEnterCompany,
  onOpenTwoFactor,
  onLogout,
}: HoldingAdminConsoleProps): JSX.Element {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<ConsoleTab>('health');
  const [orgFilter, setOrgFilter] = useState<OrganizationCode | ''>('');
  const [auditOrgFilter, setAuditOrgFilter] = useState<OrganizationCode | ''>('');
  const [switchingOrg, setSwitchingOrg] = useState<OrganizationCode | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Create user modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newOrg, setNewOrg] = useState<OrganizationCode>('WAMIR');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('TESOURARIA');
  const [newBranchId, setNewBranchId] = useState('');

  // Edit role modal
  const [editTarget, setEditTarget] = useState<GlobalUserRow | null>(null);
  const [editRole, setEditRole] = useState('');
  const [editBranchId, setEditBranchId] = useState('');

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<GlobalUserRow | null>(null);
  const [resetPassword, setResetPassword] = useState('');

  // Suspend / activate confirm
  const [toggleTarget, setToggleTarget] = useState<GlobalUserRow | null>(null);

  const {
    data: health,
    isFetching: healthFetching,
    refetch: refetchHealth,
  } = useQuery({
    queryKey: ['holding', 'system-health', auditOrgFilter],
    queryFn: () =>
      apiFetch<GlobalHealthResponse>(
        `/system/health${auditOrgFilter ? `?auditOrg=${auditOrgFilter}` : ''}`,
      ),
    refetchInterval: 30_000,
  });

  const { data: globalUsers = [] } = useQuery({
    queryKey: ['holding', 'users-all', orgFilter],
    queryFn: () =>
      apiFetch<GlobalUserRow[]>(
        `/users/all${orgFilter ? `?organizationCode=${orgFilter}` : ''}`,
      ),
  });

  const { data: reiBranches = [] } = useQuery({
    queryKey: ['holding', 'rei-branches'],
    queryFn: () => apiFetch<BranchOption[]>('/users/branches'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          password: newPassword,
          organizationCode: newOrg,
          roleCode: newRole,
          branchId: newOrg === 'REI_SEGURANCA' && newBranchId ? newBranchId : undefined,
        }),
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewBranchId('');
      setErrorMsg(null);
      setInfoMsg('Utilizador cadastrado com sucesso e atribuído à instituição seleccionada.');
      void queryClient.invalidateQueries({ queryKey: ['holding'] });
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const editRoleMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/users/${editTarget!.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({
          organizationCode: editTarget!.organizationCode,
          roleCode: editRole,
          branchId:
            editTarget!.organizationCode === 'REI_SEGURANCA'
              ? editBranchId || null
              : null,
        }),
      }),
    onSuccess: () => {
      setEditTarget(null);
      setErrorMsg(null);
      setInfoMsg('Perfil e restrições do utilizador actualizados.');
      void queryClient.invalidateQueries({ queryKey: ['holding'] });
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (target: GlobalUserRow) =>
      apiFetch(`/users/${target.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !target.active }),
      }),
    onSuccess: () => {
      setToggleTarget(null);
      setErrorMsg(null);
      setInfoMsg('Estado de acesso do utilizador actualizado.');
      void queryClient.invalidateQueries({ queryKey: ['holding'] });
    },
    onError: (err) => {
      setToggleTarget(null);
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/users/${resetTarget!.id}/reset-password`, {
        method: 'PATCH',
        body: JSON.stringify({ newPassword: resetPassword }),
      }),
    onSuccess: () => {
      setResetTarget(null);
      setResetPassword('');
      setErrorMsg(null);
      setInfoMsg('Palavra-passe redefinida com sucesso.');
    },
    onError: (err) => {
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const handleLaunch = async (code: OrganizationCode): Promise<void> => {
    setSwitchingOrg(code);
    try {
      await onEnterCompany(code);
    } finally {
      setSwitchingOrg(null);
    }
  };

  const userColumns: Array<ColumnDef<GlobalUserRow>> = [
    {
      key: 'org',
      header: 'Empresa',
      render: (u) => (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${
            u.organizationCode === 'WAMIR'
              ? 'bg-[#1A2942]/10 text-[#1A2942]'
              : 'bg-[#1580C7]/10 text-[#0B5E7D]'
          }`}
        >
          {u.organizationCode === 'WAMIR' ? 'Wamir School' : 'Rei Segurança'}
        </span>
      ),
    },
    {
      key: 'name',
      header: 'Utilizador',
      render: (u) => (
        <div>
          <p className="font-medium text-slate-900">{u.name}</p>
          <p className="text-xs text-slate-500">{u.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Perfil / Restrição',
      render: (u) => (
        <div className="space-y-0.5">
          <Badge variant={u.isHoldingAdmin ? 'success' : 'neutral'}>
            {u.isHoldingAdmin ? 'SUPER ADMIN HOLDING' : u.roleCode}
          </Badge>
          {u.branchLabel ? (
            <p className="text-[11px] text-slate-500">{u.branchLabel}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: '2fa',
      header: '2FA',
      render: (u) => (
        <Badge variant={u.twoFactorEnabled ? 'success' : 'neutral'}>
          {u.twoFactorEnabled ? 'Activo' : 'Inactivo'}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Estado',
      render: (u) => (
        <Badge variant={u.active ? 'success' : 'error'}>
          {u.active ? 'Activo' : 'Restringido'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Acções',
      render: (u) =>
        u.isHoldingAdmin ? (
          <span className="text-xs text-slate-400">Admin Único</span>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="secondary"
              className="h-8 px-2.5 text-xs"
              onClick={() => {
                setEditTarget(u);
                setEditRole(u.roleCode);
                setEditBranchId(u.branchId ?? '');
              }}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Perfil</span>
            </Button>
            <Button
              variant="secondary"
              className="h-8 px-2.5 text-xs"
              onClick={() => {
                setResetTarget(u);
                setResetPassword('');
              }}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Senha</span>
            </Button>
            <Button
              variant={u.active ? 'danger' : 'secondary'}
              className="h-8 px-2.5 text-xs"
              onClick={() => setToggleTarget(u)}
            >
              {u.active ? 'Restringir' : 'Reactivar'}
            </Button>
          </div>
        ),
    },
  ];

  const auditColumns: Array<ColumnDef<GlobalHealthResponse['recentAuditLogs'][number]>> = [
    {
      key: 'date',
      header: 'Data / Hora',
      render: (l) => (
        <span className="whitespace-nowrap text-xs">
          {formatDateMZ(l.createdAt)}{' '}
          {new Date(l.createdAt).toLocaleTimeString('pt-MZ', {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      ),
    },
    {
      key: 'org',
      header: 'Empresa',
      render: (l) => (
        <span className="text-xs font-medium whitespace-nowrap">
          {l.organizationCode === 'WAMIR' ? 'Wamir School' : 'Rei Segurança'}
        </span>
      ),
    },
    { key: 'user', header: 'Utilizador', render: (l) => l.userName },
    { key: 'action', header: 'Acção', render: (l) => <Badge variant="neutral">{l.action}</Badge> },
    { key: 'entity', header: 'Entidade', render: (l) => l.entityType },
  ];

  const createRoles = newOrg === 'WAMIR' ? WAMIR_ROLES : REI_ROLES;
  const editRoles = editTarget?.organizationCode === 'WAMIR' ? WAMIR_ROLES : REI_ROLES;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="w-full px-4 md:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#082147] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#B59449]" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Super Admin Único
              </p>
              <h1 className="text-base md:text-lg font-bold text-slate-900 truncate">
                Consola Global Holding
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleLaunch('WAMIR')}
              disabled={switchingOrg !== null}
              className="hidden md:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#1A2942] hover:bg-[#233759] text-white text-xs font-semibold transition-colors"
            >
              <GraduationCap className="w-4 h-4 text-[#B59449]" />
              <span>{switchingOrg === 'WAMIR' ? 'A abrir...' : 'Entrar Wamir'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLaunch('REI_SEGURANCA')}
              disabled={switchingOrg !== null}
              className="hidden md:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#0B5E7D] hover:bg-[#094D67] text-white text-xs font-semibold transition-colors"
            >
              <Shield className="w-4 h-4 text-[#7DD3FC]" />
              <span>{switchingOrg === 'REI_SEGURANCA' ? 'A abrir...' : 'Entrar Rei'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenTwoFactor}
              className={`inline-flex items-center gap-1 px-2.5 h-9 rounded-md border text-xs font-medium ${
                user.twoFactorEnabled
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span className="hidden sm:inline">2FA</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 p-4 md:p-6 space-y-6 w-full">
        {/* Acesso Rápido Mobile às 2 Empresas */}
        <div className="grid grid-cols-2 gap-2 md:hidden">
          <button
            type="button"
            onClick={() => void handleLaunch('WAMIR')}
            className="flex items-center justify-center gap-1.5 h-10 rounded-lg bg-[#1A2942] text-white text-xs font-semibold"
          >
            <GraduationCap className="w-4 h-4 text-[#B59449]" />
            <span>Wamir School</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLaunch('REI_SEGURANCA')}
            className="flex items-center justify-center gap-1.5 h-10 rounded-lg bg-[#0B5E7D] text-white text-xs font-semibold"
          >
            <Shield className="w-4 h-4 text-[#7DD3FC]" />
            <span>Rei Segurança</span>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 text-xs font-semibold shadow-sm self-start">
            {(
              [
                { id: 'health', label: 'Saúde do Sistema', icon: Activity },
                { id: 'users', label: `Utilizadores & Restrições (${globalUsers.length})`, icon: Users },
                { id: 'audit', label: 'Auditoria Global', icon: History },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition-colors ${
                    active ? 'bg-[#082147] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {tab === 'health' ? (
            <button
              type="button"
              onClick={() => void refetchHealth()}
              disabled={healthFetching}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#082147] hover:underline self-start sm:self-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${healthFetching ? 'animate-spin' : ''}`} />
              <span>Actualizar diagnóstico agora</span>
            </button>
          ) : tab === 'users' ? (
            <Button
              onClick={() => {
                setNewOrg('WAMIR');
                setNewRole(WAMIR_ROLES[0].code);
                setErrorMsg(null);
                setCreateOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              <span>Cadastrar Utilizador</span>
            </Button>
          ) : null}
        </div>

        {errorMsg ? (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {errorMsg}
          </div>
        ) : null}

        {infoMsg ? (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
            {infoMsg}
          </div>
        ) : null}

        {/* ABA 1: SAÚDE DO SISTEMA */}
        {tab === 'health' ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">API & Servidor</span>
                  <Server className="w-4 h-4 text-emerald-600" />
                </div>
                <p className="mt-2 text-2xl font-bold text-emerald-700">
                  {health?.apiStatus ?? 'ONLINE'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Uptime: {formatUptime(health?.uptimeSeconds ?? 0)} • Mem:{' '}
                  {health?.memoryUsedMb ?? 0} MB
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">PostgreSQL (Supabase)</span>
                  <Database className="w-4 h-4 text-[#1580C7]" />
                </div>
                <p
                  className={`mt-2 text-2xl font-bold ${
                    health?.dbStatus === 'ONLINE' ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {health?.dbStatus ?? '—'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Latência: <strong>{health?.dbLatencyMs ?? 0} ms</strong>
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">Contas & Segurança</span>
                  <Users className="w-4 h-4 text-[#082147]" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                  {health?.users.active ?? 0} / {health?.users.total ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {health?.users.suspended ?? 0} restringida(s) • {health?.users.with2FA ?? 0} com 2FA
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">Alertas Pendentes</span>
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                  {health?.unresolvedAlerts.length ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Monitorização combinada das 2 plataformas
                </p>
              </div>
            </div>

            {/* Cards Comparativos das 2 Plataformas */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 border-t-4 border-t-[#1A2942] rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <img
                      src="/logos/wamir-school.png"
                      alt="Wamir International School"
                      className="h-11 w-auto object-contain"
                    />
                    <div>
                      <h2 className="text-sm font-bold text-[#1A2942]">
                        Wamir International School
                      </h2>
                      <p className="text-xs text-slate-500">Ensino & Formação — Vilankulo</p>
                    </div>
                  </div>
                  <Button
                    className="h-9 px-3 text-xs"
                    onClick={() => void handleLaunch('WAMIR')}
                  >
                    Abrir Plataforma
                  </Button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="rounded-xl bg-[#F7F9FC] p-3">
                    <p className="text-lg font-bold text-[#1A2942] tabular-nums">
                      {health?.wamir.activeStudents ?? 0}
                    </p>
                    <p className="text-[11px] text-slate-500">Alunos Activos</p>
                  </div>
                  <div className="rounded-xl bg-[#F7F9FC] p-3">
                    <p className="text-lg font-bold text-amber-700 tabular-nums">
                      {health?.wamir.overdueTuitions ?? 0}
                    </p>
                    <p className="text-[11px] text-slate-500">Propinas Atraso</p>
                  </div>
                  <div className="rounded-xl bg-[#F7F9FC] p-3">
                    <p className="text-lg font-bold text-emerald-700 tabular-nums">
                      {health?.wamir.openCashRegisters ?? 0}
                    </p>
                    <p className="text-[11px] text-slate-500">Caixas Abertos</p>
                  </div>
                  <div className="rounded-xl bg-[#F7F9FC] p-3">
                    <p className="text-lg font-bold text-slate-800 tabular-nums">
                      {health?.wamir.totalTransactions ?? 0}
                    </p>
                    <p className="text-[11px] text-slate-500">Movimentos</p>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 border-t-4 border-t-[#1580C7] rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <img
                      src="/logos/rei-seguranca.png"
                      alt="Rei Segurança Privada, Lda"
                      className="h-11 w-auto object-contain"
                    />
                    <div>
                      <h2 className="text-sm font-bold text-[#0B5E7D]">
                        Rei Segurança Privada, Lda
                      </h2>
                      <p className="text-xs text-slate-500">Segurança Privada — Moçambique</p>
                    </div>
                  </div>
                  <Button
                    className="h-9 px-3 text-xs"
                    onClick={() => void handleLaunch('REI_SEGURANCA')}
                  >
                    Abrir Plataforma
                  </Button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="rounded-xl bg-[#F2F8FD] p-3">
                    <p className="text-lg font-bold text-[#0B5E7D] tabular-nums">
                      {health?.rei.activeEmployees ?? 0}
                    </p>
                    <p className="text-[11px] text-slate-500">Efectivos</p>
                  </div>
                  <div className="rounded-xl bg-[#F2F8FD] p-3">
                    <p className="text-lg font-bold text-[#1580C7] tabular-nums">
                      {health?.rei.activeContracts ?? 0}
                    </p>
                    <p className="text-[11px] text-slate-500">Contratos</p>
                  </div>
                  <div className="rounded-xl bg-[#F2F8FD] p-3">
                    <p className="text-lg font-bold text-slate-800 tabular-nums">
                      {health?.rei.activePosts ?? 0}
                    </p>
                    <p className="text-[11px] text-slate-500">Postos</p>
                  </div>
                  <div className="rounded-xl bg-[#F2F8FD] p-3">
                    <p className="text-lg font-bold text-slate-800 tabular-nums">
                      {health?.rei.branches ?? 0}
                    </p>
                    <p className="text-[11px] text-slate-500">Delegações</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Alertas Críticos Globais */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Alertas Críticos Pendentes (Ambas as Empresas)
              </h3>
              {(health?.unresolvedAlerts ?? []).length === 0 ? (
                <p className="text-xs text-emerald-700 py-4 text-center">
                  Sistema saudável — sem alertas críticos pendentes.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {(health?.unresolvedAlerts ?? []).map((a) => (
                    <div
                      key={a.id}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge variant="warning">{a.type}</Badge>
                        <span className="font-semibold text-slate-700 whitespace-nowrap">
                          [{a.organizationCode === 'WAMIR' ? 'Wamir' : 'Rei'}]
                        </span>
                        <span className="text-slate-700 truncate">{a.message}</span>
                      </div>
                      <span className="text-slate-400 whitespace-nowrap shrink-0">
                        Prazo: {formatDateMZ(a.dueDate)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}

        {/* ABA 2: UTILIZADORES & RESTRIÇÕES */}
        {tab === 'users' ? (
          <DataTable
            columns={userColumns}
            data={globalUsers}
            keyExtractor={(u) => u.membershipId}
            filters={
              <select
                value={orgFilter}
                onChange={(e) => setOrgFilter(e.target.value as OrganizationCode | '')}
                className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="">Todas as Instituições</option>
                <option value="WAMIR">Wamir International School</option>
                <option value="REI_SEGURANCA">Rei Segurança Privada, Lda</option>
              </select>
            }
          />
        ) : null}

        {/* ABA 3: AUDITORIA GLOBAL */}
        {tab === 'audit' ? (
          <DataTable
            columns={auditColumns}
            data={health?.recentAuditLogs ?? []}
            keyExtractor={(l) => l.id}
            filters={
              <select
                value={auditOrgFilter}
                onChange={(e) => setAuditOrgFilter(e.target.value as OrganizationCode | '')}
                className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="">Todas as Instituições</option>
                <option value="WAMIR">Wamir International School</option>
                <option value="REI_SEGURANCA">Rei Segurança Privada, Lda</option>
              </select>
            }
          />
        ) : null}
      </main>

      {/* Modal Cadastrar Utilizador */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Cadastrar Novo Utilizador"
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            setErrorMsg(null);
            createMutation.mutate();
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Instituição</label>
            <select
              value={newOrg}
              onChange={(e) => {
                const next = e.target.value as OrganizationCode;
                setNewOrg(next);
                setNewRole(next === 'WAMIR' ? WAMIR_ROLES[0].code : REI_ROLES[0].code);
                setNewBranchId('');
              }}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              <option value="WAMIR">Wamir International School</option>
              <option value="REI_SEGURANCA">Rei Segurança Privada, Lda</option>
            </select>
          </div>
          <Input
            label="Nome Completo"
            placeholder="Ex.: Maria Nhantumbo"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
          />
          <Input
            label="E-mail de Acesso"
            type="email"
            placeholder={newOrg === 'WAMIR' ? 'utilizador@wamir.mz' : 'utilizador@reiseguranca.mz'}
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            required
          />
          <Input
            label="Palavra-passe Inicial (mín. 8 caracteres)"
            type="password"
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Perfil & Restrições
            </label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              {createRoles.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label} ({r.code})
                </option>
              ))}
            </select>
          </div>
          {newOrg === 'REI_SEGURANCA' ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Delegação (Obrigatório para perfil DELEGACAO)
              </label>
              <select
                value={newBranchId}
                onChange={(e) => setNewBranchId(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="">Todas as Delegações (Sede)</option>
                {reiBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.province} — {b.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'A criar...' : 'Cadastrar Utilizador'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Alterar Perfil / Restrições */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Alterar Perfil — ${editTarget?.name ?? ''}`}
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            editRoleMutation.mutate();
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Novo Perfil</label>
            <select
              value={editRole}
              onChange={(e) => setEditRole(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            >
              {editRoles.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label} ({r.code})
                </option>
              ))}
            </select>
          </div>
          {editTarget?.organizationCode === 'REI_SEGURANCA' ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Delegação Vinculada
              </label>
              <select
                value={editBranchId}
                onChange={(e) => setEditBranchId(e.target.value)}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
              >
                <option value="">Todas (Sem restrição de delegação)</option>
                {reiBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.province} — {b.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={() => setEditTarget(null)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={editRoleMutation.isPending}>
              Guardar Restrições
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Redefinir Palavra-passe */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title={`Redefinir Senha — ${resetTarget?.name ?? ''}`}
      >
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            resetPasswordMutation.mutate();
          }}
          className="space-y-3"
        >
          <Input
            label="Nova Palavra-passe (mín. 8 caracteres)"
            type="password"
            minLength={8}
            value={resetPassword}
            onChange={(e) => setResetPassword(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={() => setResetTarget(null)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={resetPasswordMutation.isPending}>
              Redefinir Senha
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={() => {
          if (toggleTarget) toggleStatusMutation.mutate(toggleTarget);
        }}
        title={toggleTarget?.active ? 'Restringir Acesso do Utilizador' : 'Reactivar Utilizador'}
        message={
          toggleTarget
            ? toggleTarget.active
              ? `Confirma restringir/suspender imediatamente o acesso de ${toggleTarget.name} (${toggleTarget.email})?`
              : `Confirma reactivar o acesso de ${toggleTarget.name} (${toggleTarget.email})?`
            : ''
        }
        confirmLabel={toggleTarget?.active ? 'Restringir Acesso' : 'Reactivar'}
        variant={toggleTarget?.active ? 'danger' : 'primary'}
        loading={toggleStatusMutation.isPending}
      />
    </div>
  );
}
