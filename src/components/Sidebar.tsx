import React from 'react';
import {
  BarChart3,
  CheckSquare,
  Kanban,
  Megaphone,
  PanelLeftClose,
  PanelLeftOpen,
  Users,
  X,
} from 'lucide-react';
import type { NavSection, Owner } from '../types/crm';
import { formatCompactBRL } from '../data/initialData';
import { Avatar } from './Avatar';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  counts: {
    funil: number;
    clientes: number;
    atividades: number;
    relatorios: number;
    ads: number;
  };
  closedWonValue: number;
  monthlyGoal: number;
  currentUser: Owner;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'funil', label: 'Funil de Vendas', icon: Kanban },
  { id: 'clientes', label: 'Clientes', icon: Users },
  { id: 'atividades', label: 'Atividades', icon: CheckSquare },
  { id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
  { id: 'ads', label: 'ADS', icon: Megaphone },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  counts,
  closedWonValue,
  monthlyGoal,
  currentUser,
}) => {
  const goalProgress = Math.min(100, Math.round((closedWonValue / monthlyGoal) * 100));

  const renderContent = (isMobile: boolean) => {
    const isCollapsed = !isMobile && collapsed;

    return (
      <div className="flex h-full flex-col bg-white border-r border-[#E2E8F0]">
        {/* Header / Brand */}
        <div
          className={`flex h-14 shrink-0 items-center border-b border-[#E2E8F0] ${
            isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {!isCollapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0F172A] text-white">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 16 16"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <path
                    d="M4 3.5V12.5H12"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="11.5" cy="4.5" r="1.5" fill="#2563EB" />
                </svg>
              </div>
              <div className="min-w-0 leading-tight">
                <span className="block truncate font-semibold tracking-tight text-[#0F172A] text-[14px]">
                  LabThec
                </span>
                <span className="block truncate text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
                  Magalhães
                </span>
              </div>
            </div>
          )}

          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Fechar menu"
              className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={isCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
              aria-label={isCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
              className="rounded-md p-1.5 text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              {isCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 px-2.5 py-3" aria-label="Navegação principal">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const count = counts[item.id];

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                  if (isMobile) onCloseMobile();
                }}
                title={isCollapsed ? `${item.label} (${count})` : undefined}
                className={`group flex w-full items-center rounded-md text-[13px] font-medium transition-colors ${
                  isCollapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-2.5 py-2'
                } ${
                  isActive
                    ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-[#2563EB]' : 'text-[#64748B] group-hover:text-[#0F172A]'
                    }`}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </span>

                {!isCollapsed && item.id !== 'relatorios' && (
                  <span
                    className={`font-tabular ml-2 rounded px-1.5 py-0.5 text-[11px] font-medium ${
                      isActive
                        ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                        : 'bg-[#F1F5F9] text-[#64748B]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Monthly Goal (expanded only) */}
        {!isCollapsed && (
          <div className="mx-3 mb-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#334155]">Meta mensal</span>
              <span className="font-tabular font-semibold text-[#0F172A]">{goalProgress}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
              <div
                className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
                style={{ width: `${goalProgress}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-[#64748B]">
              <span className="font-tabular font-medium text-[#334155]">
                {formatCompactBRL(closedWonValue)}
              </span>
              <span className="font-tabular">de {formatCompactBRL(monthlyGoal)}</span>
            </div>
          </div>
        )}

        {/* Footer User Profile */}
        <div
          className={`border-t border-[#E2E8F0] p-3 ${
            isCollapsed ? 'flex justify-center' : 'flex items-center gap-2.5'
          }`}
        >
          <Avatar
            name={currentUser.name}
            initials={currentUser.initials}
            avatarUrl={currentUser.avatarUrl}
            size="md"
          />
          {!isCollapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-[#0F172A]">
                {currentUser.name}
              </p>
              <p className="truncate text-[11px] text-[#64748B]">{currentUser.role}</p>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop rail */}
      <aside
        className={`hidden shrink-0 transition-[width] duration-200 ease-out lg:block ${
          collapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        {renderContent(false)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F172A]/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw] shadow-xl">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
