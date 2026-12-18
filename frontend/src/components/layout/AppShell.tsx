import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Bell,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  ShieldCheck,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  getOfflineSyncState,
  subscribeOfflineSync,
  syncOfflineQueue,
  type OfflineSyncState,
} from '../../lib/offlineSync';
import { getUserPermissions } from '../../lib/rbac';
import { getInitials } from '../../utils/formatters';
import { ConfirmModal } from '../ui/ConfirmModal';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import type { UserSession } from '../../types/common';

export interface NavItem {
  id: string;
  label: string;
  icon: ReactNode;
  group?: string;
}

interface AppShellProps {
  user: UserSession;
  navItems: NavItem[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  pageTitle: string;
  breadcrumb?: string;
  unreadAlertsCount: number;
  onOpenAlerts?: () => void;
  onOpenTwoFactor?: () => void;
  onOpenHoldingConsole?: () => void;
  onLogout: () => void;
  children: ReactNode;
}

export function AppShell({
  user,
  navItems,
  activeNavId,
  onSelectNav,
  pageTitle,
  breadcrumb,
  unreadAlertsCount,
  onOpenAlerts,
  onOpenTwoFactor,
  onOpenHoldingConsole,
  onLogout,
  children,
}: AppShellProps): JSX.Element {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [networkPopup, setNetworkPopup] = useState<'offline' | 'online' | null>(null);
  const [syncState, setSyncState] = useState<OfflineSyncState>(() => getOfflineSyncState());
  const prevOnlineRef = useRef<boolean>(syncState.online);

  useEffect(() => {
    return subscribeOfflineSync((next) => {
      setSyncState(next);
      if (prevOnlineRef.current && !next.online) {
        setNetworkPopup('offline');
      } else if (!prevOnlineRef.current && next.online) {
        setNetworkPopup('online');
      }
      prevOnlineRef.current = next.online;
    });
  }, []);

  const groupedItems = navItems.reduce<Record<string, NavItem[]>>((acc, item) => {
    const group = item.group ?? 'Geral';
    if (!acc[group]) {
      acc[group] = [];
    }
    acc[group].push(item);
    return acc;
  }, {});

  const isWamir = user.activeOrganization.code === 'WAMIR';
  const orgLogoSrc = isWamir ? '/logos/wamir-school.png' : '/logos/rei-seguranca.png';

  const renderSidebarContent = (isMobileDrawer = false): JSX.Element => {
    const isCollapsed = !isMobileDrawer && collapsed;

    return (
      <div className="flex flex-col h-full bg-slate-200/80 text-slate-800">
        <div
          className={`border-b border-slate-300 border-t-4 ${
            isWamir ? 'border-t-[#1A2942]' : 'border-t-[#1580C7]'
          } ${isCollapsed ? 'py-3 px-1.5' : 'p-4'}`}
        >
          <div
            className={`flex items-center ${
              isCollapsed ? 'justify-center' : 'justify-between'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={orgLogoSrc}
                alt={user.activeOrganization.name}
                className={`${isCollapsed ? 'h-9 w-9' : 'h-11 w-auto max-w-[140px]'} object-contain shrink-0`}
              />
            </div>

            {isMobileDrawer ? (
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="md:hidden text-slate-500 hover:text-slate-900 p-1"
                aria-label="Fechar menu"
              >
                <X className="w-5 h-5" strokeWidth={1.75} />
              </button>
            ) : !isCollapsed ? (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                className="hidden md:inline-flex text-slate-500 hover:text-slate-900 p-1.5 rounded-md hover:bg-slate-100"
                title="Recolher barra lateral"
                aria-label="Recolher barra lateral"
              >
                <PanelLeftClose className="w-4 h-4" strokeWidth={1.75} />
              </button>
            ) : null}
          </div>

          {isCollapsed ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="hidden md:flex w-full mt-3 items-center justify-center p-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              title="Expandir barra lateral"
              aria-label="Expandir barra lateral"
            >
              <PanelLeftOpen className="w-4 h-4" strokeWidth={1.75} />
            </button>
          ) : null}
        </div>

        <nav className={`flex-1 overflow-y-auto py-3 space-y-4 ${isCollapsed ? 'px-1.5' : 'px-3'}`}>
          {Object.entries(groupedItems).map(([groupName, items]) => (
            <div key={groupName}>
              {!isCollapsed ? (
                <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {groupName}
                </p>
              ) : null}
              <ul className="space-y-1">
                {items.map((item) => {
                  const isActive = item.id === activeNavId;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        title={isCollapsed ? item.label : undefined}
                        onClick={() => {
                          onSelectNav(item.id);
                          setDrawerOpen(false);
                        }}
                        className={`w-full flex items-center ${
                          isCollapsed ? 'justify-center px-2' : 'gap-3 px-3'
                        } py-2 rounded-md text-sm font-medium transition-colors ${
                          isActive
                            ? isWamir
                              ? 'bg-white text-[#1A2942] font-semibold border-l-4 border-[#1A2942] shadow-sm'
                              : 'bg-white text-[#0B5E7D] font-semibold border-l-4 border-[#1580C7] shadow-sm'
                            : 'text-slate-700 hover:bg-slate-300/60 hover:text-slate-900'
                        }`}
                      >
                        <span className="shrink-0">{item.icon}</span>
                        {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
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

  return (
    <div className="min-h-screen flex bg-white">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:block shrink-0 border-r border-slate-300 bg-slate-200/80 transition-all duration-200 ${
          collapsed ? 'w-14' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] h-full z-10">
            {renderSidebarContent(true)}
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 bg-white">
        <header className="h-16 bg-slate-200/80 border-b border-slate-300 px-4 md:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="md:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
              aria-label="Abrir menu"
            >
              <Menu className="w-5 h-5" strokeWidth={1.75} />
            </button>
            <div className="min-w-0">
              {breadcrumb ? (
                <p className="text-xs text-slate-500 truncate">{breadcrumb}</p>
              ) : null}
              <h1 className="text-base md:text-lg font-semibold text-slate-900 truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {!syncState.online ? (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold whitespace-nowrap"
                title="Sem ligação à internet — alterações guardadas localmente"
              >
                <WifiOff className="w-3.5 h-3.5" strokeWidth={2} />
                <span className="hidden sm:inline">Sem internet</span>
                {syncState.pendingCount > 0 ? (
                  <span>({syncState.pendingCount} pendente{syncState.pendingCount > 1 ? 's' : ''})</span>
                ) : null}
              </span>
            ) : syncState.syncing ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-semibold whitespace-nowrap">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" strokeWidth={2} />
                <span className="hidden sm:inline">A sincronizar ({syncState.pendingCount})...</span>
              </span>
            ) : syncState.pendingCount > 0 ? (
              <button
                type="button"
                onClick={() => void syncOfflineQueue()}
                className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-full bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 text-[11px] font-semibold whitespace-nowrap"
                title="Clique para sincronizar alterações pendentes"
              >
                <RefreshCw className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Sincronizar ({syncState.pendingCount})</span>
              </button>
            ) : null}

            {user.isHoldingAdmin && onOpenHoldingConsole ? (
              <button
                type="button"
                onClick={onOpenHoldingConsole}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-md bg-[#082147] hover:bg-[#051630] text-white text-xs font-semibold transition-colors"
                title="Voltar à Consola Global Holding"
              >
                <ShieldCheck className="w-4 h-4 text-[#B59449]" strokeWidth={2} />
                <span className="hidden md:inline">Consola Holding</span>
              </button>
            ) : null}

            {user.isHoldingAdmin && onOpenTwoFactor ? (
              <button
                type="button"
                onClick={onOpenTwoFactor}
                className={`inline-flex items-center gap-1 px-2.5 h-9 rounded-md border text-xs font-medium ${
                  user.twoFactorEnabled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                }`}
                title="Configurar Autenticação 2FA"
              >
                <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
                <span className="hidden sm:inline">2FA</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={onOpenAlerts}
              className="relative p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
              aria-label="Alertas"
            >
              <Bell className="w-5 h-5" strokeWidth={1.75} />
              {unreadAlertsCount > 0 ? (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadAlertsCount > 99 ? '99+' : unreadAlertsCount}
                </span>
              ) : null}
            </button>

            <div className="hidden sm:flex items-center gap-2.5 border-l border-slate-300 pl-3">
              <div className="w-8 h-8 rounded-full bg-[#1A2942] text-white text-xs font-bold flex items-center justify-center shrink-0">
                {getInitials(user.name)}
              </div>
              <div className="flex flex-col items-start">
                <span className="text-sm font-semibold text-slate-900 leading-tight">{user.name}</span>
                <span className="text-[11px] text-slate-600 leading-tight">
                  {getUserPermissions(user).roleLabel}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setLogoutConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors"
              title="Terminar Sessão"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.75} />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 md:p-6 bg-white">
          <div className="w-full">{children}</div>
        </main>
      </div>

      <ConfirmModal
        open={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={() => {
          setLogoutConfirmOpen(false);
          onLogout();
        }}
        title="Terminar Sessão"
        message="Tem a certeza que pretende sair do sistema?"
        confirmLabel="Sair"
        variant="danger"
      />

      <Modal
        open={networkPopup !== null}
        onClose={() => setNetworkPopup(null)}
        title={networkPopup === 'offline' ? 'Ligação à Internet Perdida' : 'Ligação à Internet Restabelecida'}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                networkPopup === 'offline' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {networkPopup === 'offline' ? <WifiOff className="w-5 h-5" /> : <Wifi className="w-5 h-5" />}
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              {networkPopup === 'offline'
                ? 'A ligação à internet caiu. Pode continuar a trabalhar normalmente — os registos são guardados no banco local e serão sincronizados automaticamente quando a internet voltar.'
                : 'A ligação à internet foi restabelecida com sucesso. O sistema está a sincronizar os dados pendentes com o servidor.'}
            </p>
          </div>
          <div className="flex justify-end">
            <Button variant="success" onClick={() => setNetworkPopup(null)}>
              Continuar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
