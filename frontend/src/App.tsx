import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  Briefcase,
  Building2,
  ClipboardCheck,
  DollarSign,
  FileText,
  GraduationCap,
  History,
  LayoutDashboard,
  Package,
  Shield,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react';
import { AppShell } from './components/layout/AppShell';
import type { NavItem } from './components/layout/AppShell';
import { Badge } from './components/ui/Badge';
import { Button } from './components/ui/Button';
import { Modal } from './components/ui/Modal';
import { apiFetch } from './lib/api';
import { AuthProvider, useAuth } from './modules/auth/AuthContext';
import { AuditLogsPage } from './modules/auth/AuditLogsPage';
import { LoginPage } from './modules/auth/LoginPage';
import { TwoFactorModal } from './modules/auth/TwoFactorModal';
import { UsersRbacPage } from './modules/auth/UsersRbacPage';
import { ReiAssetsPage } from './modules/rei-seguranca/ReiAssetsPage';
import { ReiContractsPage } from './modules/rei-seguranca/ReiContractsPage';
import { ReiDashboardPage } from './modules/rei-seguranca/ReiDashboardPage';
import { ReiFinancePage } from './modules/rei-seguranca/ReiFinancePage';
import { ReiHrPage } from './modules/rei-seguranca/ReiHrPage';
import { ReiOperationsPage } from './modules/rei-seguranca/ReiOperationsPage';
import { ReiPayrollPage } from './modules/rei-seguranca/ReiPayrollPage';
import { ReiSupervisionPage } from './modules/rei-seguranca/ReiSupervisionPage';
import { ReiTendersPage } from './modules/rei-seguranca/ReiTendersPage';
import { ReiTrainingArchivePage } from './modules/rei-seguranca/ReiTrainingArchivePage';
import { WamirCoursesClassesPage } from './modules/wamir/WamirCoursesClassesPage';
import { WamirDashboardPage } from './modules/wamir/WamirDashboardPage';
import { WamirSchoolOpsPage } from './modules/wamir/WamirSchoolOpsPage';
import { WamirStudentsPage } from './modules/wamir/WamirStudentsPage';
import { WamirTreasuryPage } from './modules/wamir/WamirTreasuryPage';
import { WamirTuitionPage } from './modules/wamir/WamirTuitionPage';
import type { AlertItem } from './types/common';
import { formatDateMZ } from './utils/formatters';

function AuthenticatedWorkspace(): JSX.Element {
  const queryClient = useQueryClient();
  const { user, loading, logout } = useAuth();
  const [activeNavId, setActiveNavId] = useState<string>('dashboard');
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [twoFactorOpen, setTwoFactorOpen] = useState(false);

  const { data: alerts = [] } = useQuery({
    queryKey: ['alerts', user?.activeOrganization.id],
    queryFn: () => apiFetch<AlertItem[]>('/alerts'),
    enabled: Boolean(user),
  });

  const resolveAlertMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/alerts/${id}/resolve`, { method: 'PATCH' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['alerts'] }),
  });

  const checkAlertsMutation = useMutation({
    mutationFn: () => apiFetch<AlertItem[]>('/alerts/check', { method: 'POST' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['alerts'] }),
  });

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        A carregar sessão...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const activeOrgCode = user.activeOrganization.code;
  const canViewUsersMenu =
    user.isHoldingAdmin ||
    user.roles.some((r) =>
      ['ADMIN_ESCOLA', 'DIRECTOR_ESCOLA', 'DIRECTOR_EXECUTIVO', 'DIR_ADMINISTRATIVA'].includes(
        r.roleCode,
      ),
    );
  const canViewAuditMenu =
    canViewUsersMenu || user.roles.some((r) => r.roleCode === 'DIR_FINANCEIRA');

  const wamirNav: NavItem[] = [
    {
      id: 'dashboard',
      label: 'Visão Geral',
      group: 'Wamir International School',
      icon: <LayoutDashboard className="w-4 h-4" strokeWidth={1.75} />,
    },
    {
      id: 'courses',
      label: 'Cursos & Turmas',
      group: 'Wamir International School',
      icon: <BookOpen className="w-4 h-4" strokeWidth={1.75} />,
    },
    {
      id: 'students',
      label: 'Alunos & Inscrições',
      group: 'Wamir International School',
      icon: <GraduationCap className="w-4 h-4" strokeWidth={1.75} />,
    },
    {
      id: 'tuition',
      label: 'Propinas',
      group: 'Wamir International School',
      icon: <DollarSign className="w-4 h-4" strokeWidth={1.75} />,
    },
    {
      id: 'treasury',
      label: 'Caixa & Relatórios',
      group: 'Wamir International School',
      icon: <Wallet className="w-4 h-4" strokeWidth={1.75} />,
    },
    {
      id: 'school-ops',
      label: 'Operação Escolar',
      group: 'Wamir International School',
      icon: <ClipboardCheck className="w-4 h-4" strokeWidth={1.75} />,
    },
    ...(canViewUsersMenu
      ? [
          {
            id: 'users',
            label: 'Utilizadores & Perfis',
            group: 'Administração',
            icon: <UserCog className="w-4 h-4" strokeWidth={1.75} />,
          },
        ]
      : []),
    ...(canViewAuditMenu
      ? [
          {
            id: 'audit',
            label: 'Auditoria',
            group: 'Administração',
            icon: <History className="w-4 h-4" strokeWidth={1.75} />,
          },
        ]
      : []),
  ];

  const reiNav: NavItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard Executivo',
      group: 'Rei Segurança',
      icon: <LayoutDashboard className="w-4 h-4" strokeWidth={1.75} />,
    },
    {
      id: 'hr',
      label: 'Recursos Humanos',
      group: 'Rei Segurança',
      icon: <Users className="w-4 h-4" strokeWidth={1.75} />,
    },
    {
      id: 'operations',
      label: 'Postos & Escalas',
      group: 'Rei Segurança',
      icon: <Shield className="w-4 h-4" strokeWidth={1.75} />,
    },
    {
      id: 'contracts',
      label: 'Clientes & Contratos',
      group: 'Rei Segurança',
      icon: <FileText className="w-4 h-4" strokeWidth={1.75} />,
    },
    {
      id: 'supervision',
      label: 'Supervisão & Ocorrências',
      group: 'Rei Segurança',
      icon: <ClipboardCheck className="w-4 h-4" strokeWidth={1.75} />,
    },
    {
      id: 'assets',
      label: 'Património',
      group: 'Rei Segurança',
      icon: <Package className="w-4 h-4" strokeWidth={1.75} />,
    },
    {
      id: 'tenders',
      label: 'Concursos (UFSA)',
      group: 'Rei Segurança',
      icon: <Briefcase className="w-4 h-4" strokeWidth={1.75} />,
    },
    {
      id: 'finance',
      label: 'Financeiro & IVA',
      group: 'Rei Segurança',
      icon: <Building2 className="w-4 h-4" strokeWidth={1.75} />,
    },
    {
      id: 'payroll',
      label: 'Salários',
      group: 'Rei Segurança',
      icon: <Wallet className="w-4 h-4" strokeWidth={1.75} />,
    },
    {
      id: 'training',
      label: 'Formação & Documentos',
      group: 'Rei Segurança',
      icon: <Award className="w-4 h-4" strokeWidth={1.75} />,
    },
    ...(canViewUsersMenu
      ? [
          {
            id: 'users',
            label: 'Utilizadores & Perfis',
            group: 'Administração',
            icon: <UserCog className="w-4 h-4" strokeWidth={1.75} />,
          },
        ]
      : []),
    ...(canViewAuditMenu
      ? [
          {
            id: 'audit',
            label: 'Auditoria',
            group: 'Administração',
            icon: <History className="w-4 h-4" strokeWidth={1.75} />,
          },
        ]
      : []),
  ];

  const navItems = activeOrgCode === 'WAMIR' ? wamirNav : reiNav;
  const activeItem = navItems.find((item) => item.id === activeNavId) ?? navItems[0];

  const renderContent = (): JSX.Element => {
    if (activeItem.id === 'users') {
      return <UsersRbacPage />;
    }
    if (activeItem.id === 'audit') {
      return <AuditLogsPage />;
    }

    if (activeOrgCode === 'WAMIR') {
      if (activeItem.id === 'courses') return <WamirCoursesClassesPage />;
      if (activeItem.id === 'students') return <WamirStudentsPage />;
      if (activeItem.id === 'tuition') return <WamirTuitionPage />;
      if (activeItem.id === 'treasury') return <WamirTreasuryPage />;
      if (activeItem.id === 'school-ops') return <WamirSchoolOpsPage />;
      return <WamirDashboardPage onNavigate={setActiveNavId} />;
    }

    if (activeItem.id === 'hr') return <ReiHrPage />;
    if (activeItem.id === 'operations') return <ReiOperationsPage />;
    if (activeItem.id === 'contracts') return <ReiContractsPage />;
    if (activeItem.id === 'supervision') return <ReiSupervisionPage />;
    if (activeItem.id === 'assets') return <ReiAssetsPage />;
    if (activeItem.id === 'tenders') return <ReiTendersPage />;
    if (activeItem.id === 'finance') return <ReiFinancePage />;
    if (activeItem.id === 'payroll') return <ReiPayrollPage />;
    if (activeItem.id === 'training') return <ReiTrainingArchivePage />;
    return <ReiDashboardPage onNavigate={setActiveNavId} />;
  };

  return (
    <>
      <AppShell
        user={user}
        navItems={navItems}
        activeNavId={activeItem.id}
        onSelectNav={setActiveNavId}
        pageTitle={activeItem.label}
        breadcrumb={user.activeOrganization.name}
        unreadAlertsCount={alerts.length}
        onOpenAlerts={() => setAlertsOpen(true)}
        onOpenTwoFactor={() => setTwoFactorOpen(true)}
        onLogout={() => void logout()}
      >
        {renderContent()}
      </AppShell>

      <Modal
        open={alertsOpen}
        onClose={() => setAlertsOpen(false)}
        title={`Alertas Activos (${alerts.length})`}
      >
        <div className="flex justify-end mb-3">
          <Button
            variant="secondary"
            className="h-8 px-3 text-xs"
            onClick={() => checkAlertsMutation.mutate()}
            disabled={checkAlertsMutation.isPending}
          >
            {checkAlertsMutation.isPending ? 'A verificar...' : 'Verificar Vencimentos Agora'}
          </Button>
        </div>
        {alerts.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">
            Sem alertas pendentes para esta instituição.
          </p>
        ) : (
          <div className="space-y-3">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className="p-3 rounded-md border border-slate-200 bg-slate-50 flex items-start justify-between gap-3"
              >
                <div>
                  <Badge variant="warning">{alert.type}</Badge>
                  <p className="text-sm text-slate-800 mt-1">{alert.message}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Prazo: {formatDateMZ(alert.dueDate)}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  className="h-8 px-2.5 text-xs shrink-0"
                  onClick={() => resolveAlertMutation.mutate(alert.id)}
                >
                  Resolver
                </Button>
              </div>
            ))}
          </div>
        )}
      </Modal>
      <TwoFactorModal
        open={twoFactorOpen}
        onClose={() => setTwoFactorOpen(false)}
      />
    </>
  );
}

export function App(): JSX.Element {
  return (
    <AuthProvider>
      <AuthenticatedWorkspace />
    </AuthProvider>
  );
}

export default App;
