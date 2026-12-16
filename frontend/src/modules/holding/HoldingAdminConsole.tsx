import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Bug,
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  GraduationCap,
  History,
  KeyRound,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  RefreshCw,
  Server,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { ApiError, apiFetch, downloadAuthenticatedFile } from '../../lib/api';
import {
  REI_PERMISSION_OPTIONS,
  WAMIR_PERMISSION_OPTIONS,
  getDefaultPermissionsForRole,
} from '../../lib/rbac';
import type { OrganizationCode, UserSession } from '../../types/common';
import { formatDateMZ } from '../../utils/formatters';

interface HoldingAdminConsoleProps {
  user: UserSession;
  onEnterCompany: (code: OrganizationCode) => Promise<void>;
  onOpenTwoFactor: () => void;
  onLogout: () => void;
}

type ConsoleSection = 'health' | 'errors' | 'wamir' | 'rei';
type CompanySubTab = 'users' | 'audit';

interface GlobalHealthResponse {
  checkedAt: string;
  apiStatus: 'ONLINE';
  dbStatus: 'ONLINE' | 'DEGRADED';
  dbLatencyMs: number;
  uptimeSeconds: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  users: { total: number; active: number; suspended: number; with2FA: number };
  errors: { openCount: number; last24h: number };
  wamir: {
    usersCount: number;
    activeStudents: number;
    openCashRegisters: number;
    totalTransactions: number;
  };
  rei: {
    usersCount: number;
    activeEmployees: number;
    activeContracts: number;
    activePosts: number;
    branches: number;
  };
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
  permissions: string[] | null;
  organizationId: string;
  organizationCode: OrganizationCode;
  organizationName: string;
  createdAt: string;
}

interface SystemErrorRow {
  id: string;
  source: string;
  organizationCode: OrganizationCode | null;
  userEmail: string | null;
  method: string | null;
  path: string | null;
  statusCode: number | null;
  message: string;
  stackTrace: string | null;
  resolved: boolean;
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
  const [section, setSection] = useState<ConsoleSection>('health');
  const [companySubTab, setCompanySubTab] = useState<CompanySubTab>('users');
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [switchingOrg, setSwitchingOrg] = useState<OrganizationCode | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Error logs filters & selection
  const [errOrgFilter, setErrOrgFilter] = useState<OrganizationCode | ''>('');
  const [errStatusFilter, setErrStatusFilter] = useState<'false' | 'true' | ''>('false');
  const [selectedError, setSelectedError] = useState<SystemErrorRow | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create user modal
  const [createOrg, setCreateOrg] = useState<OrganizationCode | null>(null);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newBranchId, setNewBranchId] = useState('');
  const [newPerms, setNewPerms] = useState<string[]>([]);

  // Edit role + checkboxes modal
  const [editTarget, setEditTarget] = useState<GlobalUserRow | null>(null);
  const [editRole, setEditRole] = useState('');
  const [editBranchId, setEditBranchId] = useState('');
  const [editPerms, setEditPerms] = useState<string[]>([]);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<GlobalUserRow | null>(null);
  const [resetPassword, setResetPassword] = useState('');

  // Suspend / activate confirm & Factory reset confirm
  const [toggleTarget, setToggleTarget] = useState<GlobalUserRow | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const activeCompanyCode: OrganizationCode | null =
    section === 'wamir' ? 'WAMIR' : section === 'rei' ? 'REI_SEGURANCA' : null;

  const {
    data: health,
    isFetching: healthFetching,
    refetch: refetchHealth,
  } = useQuery({
    queryKey: ['holding', 'system-health', activeCompanyCode ?? ''],
    queryFn: () =>
      apiFetch<GlobalHealthResponse>(
        `/system/health${activeCompanyCode ? `?auditOrg=${activeCompanyCode}` : ''}`,
      ),
    refetchInterval: 30_000,
  });

  const { data: companyUsers = [] } = useQuery({
    queryKey: ['holding', 'users', activeCompanyCode],
    queryFn: () =>
      apiFetch<GlobalUserRow[]>(`/users/all?organizationCode=${activeCompanyCode}`),
    enabled: Boolean(activeCompanyCode),
  });

  const { data: reiBranches = [] } = useQuery({
    queryKey: ['holding', 'rei-branches'],
    queryFn: () => apiFetch<BranchOption[]>('/users/branches'),
  });

  const {
    data: systemErrors = [],
    refetch: refetchErrors,
  } = useQuery({
    queryKey: ['holding', 'system-errors', errStatusFilter, errOrgFilter],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (errStatusFilter) qs.set('resolved', errStatusFilter);
      if (errOrgFilter) qs.set('organizationCode', errOrgFilter);
      const q = qs.toString();
      return apiFetch<SystemErrorRow[]>(`/system/errors${q ? `?${q}` : ''}`);
    },
    refetchInterval: 30_000,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          password: newPassword,
          organizationCode: createOrg,
          roleCode: newRole,
          branchId: createOrg === 'REI_SEGURANCA' && newBranchId ? newBranchId : undefined,
          permissions: newPerms,
        }),
      }),
    onSuccess: () => {
      setCreateOrg(null);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewBranchId('');
      setErrorMsg(null);
      setInfoMsg('Utilizador cadastrado com sucesso com as restrições seleccionadas.');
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
          permissions: editPerms,
        }),
      }),
    onSuccess: () => {
      setEditTarget(null);
      setErrorMsg(null);
      setInfoMsg('Permissões e restrições actualizadas com sucesso.');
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

  const resolveErrorMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/system/errors/${id}/resolve`, { method: 'PATCH' }),
    onSuccess: () => {
      setSelectedError(null);
      void queryClient.invalidateQueries({ queryKey: ['holding'] });
    },
  });

  const clearResolvedErrorsMutation = useMutation({
    mutationFn: () => apiFetch('/system/errors/resolved', { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['holding'] });
    },
  });

  const factoryResetMutation = useMutation({
    mutationFn: () => apiFetch<{ ok: boolean; remainingUsers: number }>('/system/factory-reset', { method: 'POST' }),
    onSuccess: (res) => {
      setConfirmResetOpen(false);
      setErrorMsg(null);
      setInfoMsg(
        `Base de dados zerada com sucesso! Restam apenas os ${res.remainingUsers} utilizadores principais.`,
      );
      queryClient.clear();
      void refetchHealth();
    },
    onError: (err) => {
      setConfirmResetOpen(false);
      if (err instanceof ApiError) setErrorMsg(err.message);
    },
  });

  const openCreateModal = (orgCode: OrganizationCode): void => {
    const defaultRole = orgCode === 'WAMIR' ? 'TESOURARIA' : 'DIR_OPERACIONAL';
    setCreateOrg(orgCode);
    setNewName('');
    setNewEmail('');
    setNewPassword('');
    setNewRole(defaultRole);
    setNewBranchId('');
    setNewPerms(getDefaultPermissionsForRole(orgCode, defaultRole));
    setErrorMsg(null);
  };

  const openEditModal = (u: GlobalUserRow): void => {
    setEditTarget(u);
    setEditRole(u.roleCode);
    setEditBranchId(u.branchId ?? '');
    setEditPerms(
      u.permissions && u.permissions.length > 0
        ? u.permissions
        : getDefaultPermissionsForRole(u.organizationCode, u.roleCode),
    );
    setErrorMsg(null);
  };

  const togglePerm = (list: string[], setList: (next: string[]) => void, code: string): void => {
    setList(list.includes(code) ? list.filter((p) => p !== code) : [...list, code]);
  };

  const handleCopyError = (err: SystemErrorRow): void => {
    const text = [
      `[${err.source}] ${err.organizationCode ?? 'GLOBAL'} — ${err.statusCode ?? ''} ${err.method ?? ''} ${err.path ?? ''}`,
      `Utilizador: ${err.userEmail ?? 'Anónimo'} | Data: ${err.createdAt}`,
      `Mensagem: ${err.message}`,
      err.stackTrace ? `\nStack Trace:\n${err.stackTrace}` : '',
    ].join('\n');
    void navigator.clipboard.writeText(text);
    setCopiedId(err.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleLaunch = async (code: OrganizationCode): Promise<void> => {
    setSwitchingOrg(code);
    try {
      await onEnterCompany(code);
    } finally {
      setSwitchingOrg(null);
    }
  };

  const handleDownloadBackup = async (orgCode?: OrganizationCode): Promise<void> => {
    setErrorMsg(null);
    const dateSlug = new Date().toISOString().slice(0, 10);
    const qs = orgCode ? `?organizationCode=${orgCode}` : '';
    const filename = orgCode
      ? `backup-${orgCode === 'WAMIR' ? 'wamir' : 'rei-seguranca'}-${dateSlug}.json`
      : `backup-holding-completo-${dateSlug}.json`;
    try {
      await downloadAuthenticatedFile(`/system/backup${qs}`, filename);
      setInfoMsg(`Backup descarregado com sucesso (${filename}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao gerar backup.');
    }
  };

  const pageMeta: Record<ConsoleSection, { group: string; title: string }> = {
    health: { group: 'Monitorização', title: 'Saúde do Sistema' },
    errors: { group: 'Monitorização', title: 'Erros & Logs em Código' },
    wamir: { group: 'Empresas', title: 'Wamir International School' },
    rei: { group: 'Empresas', title: 'Rei Segurança Privada, Lda' },
  };

  const userColumns: Array<ColumnDef<GlobalUserRow>> = [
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
      header: 'Perfil & Permissões',
      render: (u) => {
        const opts =
          u.organizationCode === 'WAMIR' ? WAMIR_PERMISSION_OPTIONS : REI_PERMISSION_OPTIONS;
        const activeCount = u.isHoldingAdmin
          ? opts.length
          : u.permissions && u.permissions.length > 0
            ? u.permissions.length
            : getDefaultPermissionsForRole(u.organizationCode, u.roleCode).length;
        return (
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Badge variant={u.isHoldingAdmin ? 'success' : 'neutral'}>
                {u.isHoldingAdmin ? 'SUPER ADMIN' : u.roleCode}
              </Badge>
              <span className="text-[11px] text-slate-500">
                ({activeCount}/{opts.length} permissões)
              </span>
            </div>
            {u.branchLabel ? <p className="text-[11px] text-slate-500">{u.branchLabel}</p> : null}
          </div>
        );
      },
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
              onClick={() => openEditModal(u)}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Restrições</span>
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
              {u.active ? 'Suspender' : 'Reactivar'}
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
    { key: 'user', header: 'Utilizador', render: (l) => l.userName },
    { key: 'action', header: 'Acção', render: (l) => <Badge variant="neutral">{l.action}</Badge> },
    { key: 'entity', header: 'Módulo', render: (l) => l.entityType },
    {
      key: 'id',
      header: 'Registo',
      render: (l) => <span className="font-mono text-xs text-slate-500">{l.entityId.slice(0, 8)}</span>,
    },
  ];

  const renderSidebar = (isMobile = false): JSX.Element => {
    const isCollapsed = !isMobile && collapsed;
    const navGroups: Array<{
      label: string;
      items: Array<{
        id: ConsoleSection;
        label: string;
        icon: JSX.Element;
        badge?: number;
      }>;
    }> = [
      {
        label: 'Monitorização',
        items: [
          {
            id: 'health',
            label: 'Saúde do Sistema',
            icon: <Activity className="w-4 h-4" strokeWidth={1.75} />,
          },
          {
            id: 'errors',
            label: 'Erros & Logs',
            icon: <Bug className="w-4 h-4" strokeWidth={1.75} />,
            badge: health?.errors.openCount ?? 0,
          },
        ],
      },
      {
        label: 'Empresas',
        items: [
          {
            id: 'wamir',
            label: 'Wamir School',
            icon: <GraduationCap className="w-4 h-4" strokeWidth={1.75} />,
          },
          {
            id: 'rei',
            label: 'Rei Segurança',
            icon: <Shield className="w-4 h-4" strokeWidth={1.75} />,
          },
        ],
      },
    ];

    return (
      <div className="flex flex-col h-full bg-white text-slate-800">
        <div
          className={`border-b border-slate-200 border-t-4 border-t-[#082147] ${
            isCollapsed ? 'py-3 px-1.5' : 'p-4'
          }`}
        >
          <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'}`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[#082147] text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-[#B59449]" strokeWidth={2} />
              </span>
              {!isCollapsed ? (
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">Admin Holding</p>
                  <p className="text-[11px] text-slate-400 truncate">Consola Técnica</p>
                </div>
              ) : null}
            </div>
            {isMobile ? (
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="md:hidden text-slate-500 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            ) : !isCollapsed ? (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                className="hidden md:inline-flex text-slate-500 hover:text-slate-900 p-1.5 rounded-md hover:bg-slate-100"
                title="Recolher menu"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            ) : null}
          </div>

          {isCollapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="hidden md:flex w-full mt-3 items-center justify-center p-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              title="Expandir menu"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          ) : null}
        </div>

        <nav className={`flex-1 overflow-y-auto py-4 space-y-5 ${isCollapsed ? 'px-1.5' : 'px-3'}`}>
          {navGroups.map((group) => (
            <div key={group.label}>
              {!isCollapsed ? (
                <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.label}
                </p>
              ) : null}
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const active = section === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        title={isCollapsed ? item.label : undefined}
                        onClick={() => {
                          setSection(item.id);
                          setCompanySubTab('users');
                          setErrorMsg(null);
                          setInfoMsg(null);
                          setDrawerOpen(false);
                        }}
                        className={`w-full flex items-center ${
                          isCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                        } py-2.5 rounded-lg text-sm font-medium transition-colors ${
                          active
                            ? 'bg-[#082147]/10 text-[#082147] font-semibold border-l-2 border-[#B59449]'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <span className="shrink-0">{item.icon}</span>
                          {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
                        </span>
                        {!isCollapsed && item.badge && item.badge > 0 ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold tabular-nums">
                            {item.badge}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>
    );
  };

  const renderPermissionCheckboxes = (
    orgCode: OrganizationCode,
    selectedList: string[],
    setSelectedList: (next: string[]) => void,
  ): JSX.Element => {
    const options = orgCode === 'WAMIR' ? WAMIR_PERMISSION_OPTIONS : REI_PERMISSION_OPTIONS;
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-sm font-medium text-slate-700">
            Permissões &amp; Restrições ({selectedList.length}/{options.length})
          </label>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setSelectedList(options.map((o) => o.code))}
              className="text-[#082147] hover:underline font-medium"
            >
              Marcar todas
            </button>
            <span className="text-slate-300">|</span>
            <button
              type="button"
              onClick={() => setSelectedList([])}
              className="text-slate-500 hover:underline"
            >
              Limpar
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto p-2.5 rounded-xl border border-slate-200 bg-slate-50">
          {options.map((opt) => {
            const checked = selectedList.includes(opt.code);
            return (
              <label
                key={opt.code}
                className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer transition-colors ${
                  checked
                    ? 'bg-white border-[#082147]/30 shadow-xs'
                    : 'bg-transparent border-transparent hover:bg-white/60'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => togglePerm(selectedList, setSelectedList, opt.code)}
                  className="mt-0.5 rounded border-slate-300 text-[#082147] focus:ring-[#082147]"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 leading-tight">{opt.label}</p>
                  <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
                    {opt.description}
                  </p>
                </div>
              </label>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:block shrink-0 border-r border-slate-200 transition-all duration-200 ${
          collapsed ? 'w-14' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebar(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] h-full z-10">{renderSidebar(true)}</aside>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="md:hidden p-2 -ml-2 text-slate-600 rounded-md"
              aria-label="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 truncate">{pageMeta[section].group}</p>
              <h1 className="text-base md:text-lg font-semibold text-slate-900 truncate">
                {pageMeta[section].title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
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

            <div className="hidden sm:flex flex-col items-end border-l border-slate-200 pl-3">
              <span className="text-sm font-medium text-slate-800">{user.name}</span>
              <span className="text-[11px] text-slate-500">{user.email}</span>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 space-y-6 w-full">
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

          {/* SECÇÃO 1: SAÚDE DO SISTEMA (100% TÉCNICA — SEM ALERTAS DE PROPINAS/BIS) */}
          {section === 'health' ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Monitorização Técnica em Tempo Real
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void refetchHealth()}
                    disabled={healthFetching}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#082147] hover:underline"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${healthFetching ? 'animate-spin' : ''}`} />
                    Actualizar diagnóstico
                  </button>
                  <Button
                    variant="secondary"
                    className="h-8 px-3 text-xs"
                    onClick={() => void handleDownloadBackup()}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Backup Global (.json)</span>
                  </Button>
                  <Button
                    variant="danger"
                    className="h-8 px-3 text-xs"
                    onClick={() => setConfirmResetOpen(true)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Zerar Dados da BD</span>
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Servidor &amp; API</span>
                    <Server className="w-4 h-4 text-emerald-600" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-emerald-700">
                    {health?.apiStatus ?? 'ONLINE'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Uptime: {formatUptime(health?.uptimeSeconds ?? 0)} • Mem:{' '}
                    {health?.memoryUsedMb ?? 0} / {health?.memoryTotalMb ?? 0} MB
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
                    <span className="text-xs font-medium text-slate-500">Contas Activas</span>
                    <Users className="w-4 h-4 text-[#082147]" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                    {health?.users.active ?? 0} / {health?.users.total ?? 0}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {health?.users.suspended ?? 0} suspensa(s) • {health?.users.with2FA ?? 0} com 2FA
                  </p>
                </div>

                <div
                  onClick={() => setSection('errors')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSection('errors');
                  }}
                  className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-5 shadow-sm cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">Erros de Código Abertos</span>
                    <Bug
                      className={`w-4 h-4 ${
                        (health?.errors.openCount ?? 0) > 0 ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    />
                  </div>
                  <p
                    className={`mt-2 text-2xl font-bold tabular-nums ${
                      (health?.errors.openCount ?? 0) > 0 ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    {health?.errors.openCount ?? 0}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {health?.errors.last24h ?? 0} registado(s) nas últimas 24h
                  </p>
                </div>
              </div>

              {/* Estado das 2 Plataformas */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white border border-slate-200 border-t-4 border-t-[#1A2942] rounded-2xl p-5 shadow-sm space-y-4">
                  <div className="flex items-center justify-between gap-3">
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
                        <p className="text-xs text-slate-500">
                          {health?.wamir.usersCount ?? 0} utilizador(es) •{' '}
                          {health?.wamir.activeStudents ?? 0} alunos •{' '}
                          {health?.wamir.totalTransactions ?? 0} registos financeiros
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      className="h-9 px-3 text-xs"
                      onClick={() => setSection('wamir')}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Gerir Utilizadores</span>
                    </Button>
                    <Button
                      variant="secondary"
                      className="h-9 px-3 text-xs"
                      onClick={() => void handleDownloadBackup('WAMIR')}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Backup Wamir</span>
                    </Button>
                    <button
                      type="button"
                      disabled={switchingOrg !== null}
                      onClick={() => void handleLaunch('WAMIR')}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-[#1A2942] hover:bg-[#233759] text-white text-xs font-semibold transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[#B59449]" />
                      <span>{switchingOrg === 'WAMIR' ? 'A abrir...' : 'Entrar na Plataforma'}</span>
                    </button>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 border-t-4 border-t-[#1580C7] rounded-2xl p-5 shadow-sm space-y-4">
                  <div className="flex items-center justify-between gap-3">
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
                        <p className="text-xs text-slate-500">
                          {health?.rei.usersCount ?? 0} utilizador(es) •{' '}
                          {health?.rei.activeEmployees ?? 0} efectivos •{' '}
                          {health?.rei.activeContracts ?? 0} contratos •{' '}
                          {health?.rei.branches ?? 0} delegações
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      className="h-9 px-3 text-xs"
                      onClick={() => setSection('rei')}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Gerir Utilizadores</span>
                    </Button>
                    <Button
                      variant="secondary"
                      className="h-9 px-3 text-xs"
                      onClick={() => void handleDownloadBackup('REI_SEGURANCA')}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Backup Rei</span>
                    </Button>
                    <button
                      type="button"
                      disabled={switchingOrg !== null}
                      onClick={() => void handleLaunch('REI_SEGURANCA')}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-[#0B5E7D] hover:bg-[#094D67] text-white text-xs font-semibold transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[#7DD3FC]" />
                      <span>
                        {switchingOrg === 'REI_SEGURANCA' ? 'A abrir...' : 'Entrar na Plataforma'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* SECÇÃO 2 & 3: EMPRESAS 100% SEPARADAS (WAMIR OU REI SEGURANÇA) */}
          {activeCompanyCode ? (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={
                      activeCompanyCode === 'WAMIR'
                        ? '/logos/wamir-school.png'
                        : '/logos/rei-seguranca.png'
                    }
                    alt={activeCompanyCode}
                    className="h-10 w-auto object-contain"
                  />
                  <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setCompanySubTab('users')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-colors ${
                        companySubTab === 'users'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Utilizadores ({companyUsers.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompanySubTab('audit')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-colors ${
                        companySubTab === 'audit'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>Auditoria</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    className="h-9 px-3 text-xs"
                    onClick={() => void handleDownloadBackup(activeCompanyCode)}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Backup Dados</span>
                  </Button>
                  <Button
                    variant="secondary"
                    className="h-9 px-3 text-xs"
                    disabled={switchingOrg !== null}
                    onClick={() => void handleLaunch(activeCompanyCode)}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir Plataforma</span>
                  </Button>
                  {companySubTab === 'users' ? (
                    <Button
                      className="h-9 px-3.5 text-xs"
                      onClick={() => openCreateModal(activeCompanyCode)}
                    >
                      <Plus className="w-4 h-4" />
                      <span>
                        Cadastrar Utilizador ({activeCompanyCode === 'WAMIR' ? 'Wamir' : 'Rei'})
                      </span>
                    </Button>
                  ) : null}
                </div>
              </div>

              {companySubTab === 'users' ? (
                <DataTable
                  columns={userColumns}
                  data={companyUsers}
                  keyExtractor={(u) => u.membershipId}
                />
              ) : (
                <DataTable
                  columns={auditColumns}
                  data={health?.recentAuditLogs ?? []}
                  keyExtractor={(l) => l.id}
                />
              )}
            </div>
          ) : null}

          {/* SECÇÃO 4: ERROS & LOGS EM CÓDIGO */}
          {section === 'errors' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={errStatusFilter}
                    onChange={(e) => setErrStatusFilter(e.target.value as 'false' | 'true' | '')}
                    className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                  >
                    <option value="false">Erros Abertos</option>
                    <option value="true">Resolvidos</option>
                    <option value="">Todos</option>
                  </select>
                  <select
                    value={errOrgFilter}
                    onChange={(e) => setErrOrgFilter(e.target.value as OrganizationCode | '')}
                    className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium"
                  >
                    <option value="">Todas as Empresas</option>
                    <option value="WAMIR">Wamir International School</option>
                    <option value="REI_SEGURANCA">Rei Segurança Privada</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    className="h-9 px-3 text-xs"
                    onClick={() => void refetchErrors()}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Actualizar</span>
                  </Button>
                  <Button
                    variant="secondary"
                    className="h-9 px-3 text-xs"
                    onClick={() => clearResolvedErrorsMutation.mutate()}
                    disabled={clearResolvedErrorsMutation.isPending}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Limpar Resolvidos</span>
                  </Button>
                </div>
              </div>

              {systemErrors.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800">
                    Nenhum erro técnico encontrado neste filtro.
                  </p>
                  <p className="text-xs text-slate-500">
                    Qualquer erro de servidor (5xx) ou crash de ecrã dos utilizadores aparece aqui
                    automaticamente com o stack trace completo em código.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {/* Lista de Erros */}
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden shadow-sm">
                    {systemErrors.map((err) => {
                      const active = selectedError?.id === err.id;
                      return (
                        <button
                          key={err.id}
                          type="button"
                          onClick={() => setSelectedError(err)}
                          className={`w-full text-left p-4 transition-colors ${
                            active ? 'bg-slate-50 border-l-4 border-l-rose-600' : 'hover:bg-slate-50/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <div className="flex items-center gap-1.5">
                              <Badge variant={err.resolved ? 'success' : 'error'}>
                                {err.source} {err.statusCode ? `• ${err.statusCode}` : ''}
                              </Badge>
                              {err.organizationCode ? (
                                <span className="text-[11px] font-semibold text-slate-500">
                                  {err.organizationCode === 'WAMIR' ? 'Wamir' : 'Rei'}
                                </span>
                              ) : null}
                            </div>
                            <span className="text-[11px] text-slate-400 whitespace-nowrap">
                              {formatDateMZ(err.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-slate-900 line-clamp-2">
                            {err.message}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500 truncate mt-1">
                            {err.method} {err.path}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Inspector de Código do Erro Seleccionado */}
                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                    {!selectedError ? (
                      <div className="h-full flex flex-col items-center justify-center py-12 text-center text-xs text-slate-500">
                        <Bug className="w-7 h-7 text-slate-300 mb-2" />
                        <p>Seleccione um erro na lista à esquerda para inspeccionar o código.</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <Badge variant={selectedError.resolved ? 'success' : 'error'}>
                                {selectedError.resolved ? 'RESOLVIDO' : 'ABERTO'}
                              </Badge>
                              <span className="text-xs font-mono text-slate-600">
                                {selectedError.source} {selectedError.statusCode ?? ''}
                              </span>
                            </div>
                            <h3 className="text-sm font-bold text-slate-900 mt-1.5">
                              {selectedError.message}
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                              Utilizador: <strong>{selectedError.userEmail ?? 'Anónimo'}</strong> •{' '}
                              Empresa: <strong>{selectedError.organizationCode ?? 'GLOBAL'}</strong>{' '}
                              • {new Date(selectedError.createdAt).toLocaleString('pt-MZ')}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <Button
                              variant="secondary"
                              className="h-8 px-2.5 text-xs"
                              onClick={() => handleCopyError(selectedError)}
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>{copiedId === selectedError.id ? 'Copiado!' : 'Copiar Erro'}</span>
                            </Button>
                            {!selectedError.resolved ? (
                              <Button
                                className="h-8 px-2.5 text-xs"
                                onClick={() => resolveErrorMutation.mutate(selectedError.id)}
                                disabled={resolveErrorMutation.isPending}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Resolver</span>
                              </Button>
                            ) : null}
                          </div>
                        </div>

                        <div className="text-xs font-mono bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-slate-800">
                          {selectedError.method ?? 'REQ'} {selectedError.path ?? '/'}
                        </div>

                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                            Stack Trace / Diagnóstico em Código
                          </p>
                          <pre className="bg-slate-950 text-slate-100 font-mono text-[11px] leading-relaxed p-4 rounded-xl overflow-x-auto max-h-96 whitespace-pre-wrap break-words">
                            <code>
                              {selectedError.stackTrace || selectedError.message}
                            </code>
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </main>
      </div>

      {/* Modal Cadastrar Utilizador (Empresa já definida + Checkboxes de Restrições) */}
      <Modal
        open={Boolean(createOrg)}
        onClose={() => setCreateOrg(null)}
        title={`Cadastrar Utilizador — ${
          createOrg === 'WAMIR' ? 'Wamir International School' : 'Rei Segurança Privada, Lda'
        }`}
        maxWidthClass="max-w-2xl"
      >
        {createOrg ? (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              setErrorMsg(null);
              createMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                placeholder={
                  createOrg === 'WAMIR' ? 'utilizador@wamir.mz' : 'utilizador@reiseguranca.mz'
                }
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Palavra-passe Inicial (mín. 8 caracteres)"
                type="password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Perfil Base</label>
                <select
                  value={newRole}
                  onChange={(e) => {
                    const nextRole = e.target.value;
                    setNewRole(nextRole);
                    setNewPerms(getDefaultPermissionsForRole(createOrg, nextRole));
                  }}
                  className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
                >
                  {(createOrg === 'WAMIR' ? WAMIR_ROLES : REI_ROLES).map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {createOrg === 'REI_SEGURANCA' ? (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Restringir a Delegação (Opcional — obrigatório para Delegação Provincial)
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

            {renderPermissionCheckboxes(createOrg, newPerms, setNewPerms)}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" type="button" onClick={() => setCreateOrg(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'A cadastrar...' : 'Cadastrar Utilizador'}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Modal Editar Permissões / Checkboxes */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Permissões & Restrições — ${editTarget?.name ?? ''}`}
        maxWidthClass="max-w-2xl"
      >
        {editTarget ? (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              editRoleMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Perfil Base</label>
                <select
                  value={editRole}
                  onChange={(e) => {
                    const nextRole = e.target.value;
                    setEditRole(nextRole);
                    setEditPerms(
                      getDefaultPermissionsForRole(editTarget.organizationCode, nextRole),
                    );
                  }}
                  className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
                >
                  {(editTarget.organizationCode === 'WAMIR' ? WAMIR_ROLES : REI_ROLES).map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              {editTarget.organizationCode === 'REI_SEGURANCA' ? (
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
            </div>

            {renderPermissionCheckboxes(editTarget.organizationCode, editPerms, setEditPerms)}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" type="button" onClick={() => setEditTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={editRoleMutation.isPending}>
                Guardar Permissões
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Modal Redefinir Senha */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title={`Redefinir Palavra-passe — ${resetTarget?.name ?? ''}`}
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
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={() => factoryResetMutation.mutate()}
        title="Zerar Todos os Dados da Base de Dados"
        message="ATENÇÃO: Esta acção apaga definitivamente todos os registos operacionais (alunos, cursos, propinas, caixa, funcionários, contratos, postos, facturas, logs e utilizadores extra), mantendo apenas as 2 empresas e os 3 utilizadores principais (Super Admin, admin@wamir.mz e admin@reiseguranca.mz). Deseja continuar?"
        confirmLabel="Confirmar e Zerar BD"
        variant="danger"
        loading={factoryResetMutation.isPending}
      />

      <ConfirmModal
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={() => {
          if (toggleTarget) toggleStatusMutation.mutate(toggleTarget);
        }}
        title={toggleTarget?.active ? 'Suspender Acesso do Utilizador' : 'Reactivar Utilizador'}
        message={
          toggleTarget
            ? toggleTarget.active
              ? `Confirma suspender imediatamente o acesso de ${toggleTarget.name} (${toggleTarget.email})?`
              : `Confirma reactivar o acesso de ${toggleTarget.name} (${toggleTarget.email})?`
            : ''
        }
        confirmLabel={toggleTarget?.active ? 'Suspender Acesso' : 'Reactivar'}
        variant={toggleTarget?.active ? 'danger' : 'primary'}
        loading={toggleStatusMutation.isPending}
      />
    </div>
  );
}
