import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  Bell,
  GraduationCap,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  ShieldCheck,
  X,
} from 'lucide-react';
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
  onLogout: () => void;
  children: ReactNode;
}

function HoldingBrandSvg(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="w-5 h-5 text-white shrink-0"
      aria-hidden="true"
    >
      <path
        d="M3 20h18M5 20V8l7-4 7 4v12M9 20v-6h6v6M9 10h.01M15 10h.01"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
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
  onLogout,
  children,
}: AppShellProps): JSX.Element {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const groupedItems = navItems.reduce<Record<string, NavItem[]>>((acc, item) => {
    const group = item.group ?? 'Geral';
    if (!acc[group]) {
      acc[group] = [];
    }
    acc[group].push(item);
    return acc;
  }, {});

  const renderSidebarContent = (isMobileDrawer = false): JSX.Element => {
    const isCollapsed = !isMobileDrawer && collapsed;

    return (
      <div className="flex flex-col h-full bg-white text-slate-800">
        <div className={`border-b border-slate-200 ${isCollapsed ? 'py-3 px-1.5' : 'p-4'}`}>
          <div
            className={`flex items-center ${
              isCollapsed ? 'justify-center' : 'justify-between'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-md bg-blue-900 flex items-center justify-center shrink-0">
                <HoldingBrandSvg />
              </div>
              {!isCollapsed ? (
                <div className="min-w-0">
                  <p className="text-sm font-semibold tracking-tight text-slate-900 leading-none truncate">
                    Grupo Holding
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">Gestão Integrada</p>
                </div>
              ) : null}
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

          {!isCollapsed ? (
            <div className="mt-4 flex items-center gap-2 px-3 py-2 rounded-md bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800">
              {user.activeOrganization.code === 'WAMIR' ? (
                <GraduationCap className="w-4 h-4 text-blue-900 shrink-0" strokeWidth={1.75} />
              ) : (
                <Shield className="w-4 h-4 text-blue-900 shrink-0" strokeWidth={1.75} />
              )}
              <span className="truncate">{user.activeOrganization.name}</span>
            </div>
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
                            ? 'bg-blue-50 text-blue-900 font-semibold'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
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
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:block shrink-0 border-r border-slate-200 transition-all duration-200 ${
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
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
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
            {onOpenTwoFactor ? (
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

            <div className="hidden sm:flex flex-col items-end border-l border-slate-200 pl-3">
              <span className="text-sm font-medium text-slate-800">{user.name}</span>
              <span className="text-xs text-slate-500">{user.email}</span>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
              title="Terminar Sessão"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.75} />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6">
          <div className="w-full">{children}</div>
        </main>
      </div>
    </div>
  );
}
