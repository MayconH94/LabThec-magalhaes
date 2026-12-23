import React, { useState } from 'react';
import {
  BarChart3,
  Check,
  CheckSquare,
  Kanban,
  LogOut,
  Megaphone,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Radar,
  Sun,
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
    hoje: number;
    funil: number;
    clientes: number;
    radar: number;
    atividades: number;
    relatorios: number;
    ads: number;
  };
  closedWonValue: number;
  monthlyGoal: number;
  onChangeMonthlyGoal: (value: number) => void;
  currentUser: Owner;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'hoje', label: 'Meu dia', icon: Sun },
  { id: 'funil', label: 'Funil de Vendas', icon: Kanban },
  { id: 'clientes', label: 'Clientes', icon: Users },
  { id: 'radar', label: 'Radar de Leads', icon: Radar },
  { id: 'atividades', label: 'Atividades', icon: CheckSquare },
  { id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
  { id: 'ads', label: 'Analytics', icon: Megaphone },
];

/** Aceita "450000", "450.000" e "450.000,50", com ou sem "R$". Qualquer outra coisa é inválida. */
function parseGoalInput(raw: string): number | null {
  let text = raw.replace(/R\$|\s/gi, '');
  if (!text) return null;
  if (text.includes(',')) text = text.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, '');
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null;
}

const GoalBox: React.FC<{
  closedWonValue: number;
  monthlyGoal: number;
  onChange: (value: number) => void;
}> = ({ closedWonValue, monthlyGoal, onChange }) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState(false);
  const goalProgress =
    monthlyGoal > 0 ? Math.min(100, Math.round((closedWonValue / monthlyGoal) * 100)) : 0;

  const startEdit = () => {
    setDraft(String(monthlyGoal));
    setError(false);
    setEditing(true);
  };

  const commit = () => {
    const value = parseGoalInput(draft);
    if (value === null) {
      setError(true);
      return;
    }
    onChange(value);
    setEditing(false);
  };

  return (
    <div className="mx-3 mb-3 rounded-lg border border-[#222226] bg-[#141417] p-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[#E4E4E7]">Meta mensal</span>
        <span className="flex items-center gap-1.5">
          <span className="font-tabular font-semibold text-[#A3E635]">{goalProgress}%</span>
          {!editing && (
            <button
              type="button"
              onClick={startEdit}
              aria-label="Editar meta mensal"
              title="Editar meta mensal"
              className="rounded p-0.5 text-[#71717A] transition-colors hover:text-[#FAFAFA]"
            >
              <Pencil className="h-3 w-3" />
            </button>
          )}
        </span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#27272A]">
        <div
          className="h-full rounded-full bg-[#A3E635] transition-all duration-300"
          style={{ width: `${goalProgress}%` }}
        />
      </div>
      {editing ? (
        <div className="mt-2">
          <div className="flex items-center gap-1.5">
            <input
              autoFocus
              inputMode="decimal"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setError(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commit();
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setEditing(false);
                }
              }}
              aria-label="Nova meta mensal em reais"
              aria-invalid={error}
              placeholder="450000"
              className={`h-7 min-w-0 flex-1 rounded border bg-[#0E0E11] px-2 text-xs text-[#FAFAFA] focus:outline-none ${
                error ? 'border-[#FB7185]' : 'border-[#27272A] focus:border-[#A3E635]'
              }`}
            />
            <button
              type="button"
              onClick={commit}
              aria-label="Salvar meta"
              className="rounded bg-[#A3E635] p-1.5 text-[#09090B] hover:bg-[#BEF264]"
            >
              <Check className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              aria-label="Cancelar edição da meta"
              className="rounded p-1.5 text-[#71717A] hover:text-[#FAFAFA]"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-1 text-[11px] text-[#FDA4AF]">
              Informe um valor maior que zero, ex.: 450000
            </p>
          )}
        </div>
      ) : (
        <div className="mt-2 flex items-center justify-between text-[11px] text-[#71717A]">
          <span className="font-tabular font-medium text-[#E4E4E7]">
            {formatCompactBRL(closedWonValue)}
          </span>
          <span className="font-tabular">de {formatCompactBRL(monthlyGoal)}</span>
        </div>
      )}
    </div>
  );
};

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
  onChangeMonthlyGoal,
  currentUser,
  onLogout,
}) => {
  const renderContent = (isMobile: boolean) => {
    const isCollapsed = !isMobile && collapsed;

    return (
      <div className="flex h-full flex-col bg-[#0E0E11] border-r border-[#222226]">
        {/* Header / Brand */}
        <div
          className={`flex h-14 shrink-0 items-center border-b border-[#222226] ${
            isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {!isCollapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#A3E635] text-[#09090B]">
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
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="11.5" cy="4.5" r="1.5" fill="#09090B" />
                </svg>
              </div>
              <div className="min-w-0 leading-tight">
                <span className="block truncate font-semibold tracking-tight text-[#FAFAFA] text-[14px]">
                  LabThec
                </span>
                <span className="block truncate text-[10px] font-medium uppercase tracking-wider text-[#A3E635]">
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
              className="rounded-md p-1.5 text-[#A1A1AA] hover:bg-[#18181B] hover:text-[#FAFAFA]"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={isCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
              aria-label={isCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
              className="rounded-md p-1.5 text-[#A1A1AA] transition-colors hover:bg-[#18181B] hover:text-[#FAFAFA]"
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
                    ? 'bg-[#A3E635]/12 text-[#BEF264] border border-[#A3E635]/20'
                    : 'text-[#A1A1AA] border border-transparent hover:bg-[#18181B] hover:text-[#FAFAFA]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-[#A3E635]' : 'text-[#71717A] group-hover:text-[#FAFAFA]'
                    }`}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </span>

                {!isCollapsed && item.id !== 'relatorios' && (
                  <span
                    className={`font-tabular ml-2 rounded px-1.5 py-0.5 text-[11px] font-medium ${
                      isActive
                        ? 'bg-[#A3E635]/20 text-[#BEF264]'
                        : 'bg-[#18181B] text-[#A1A1AA]'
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
          <GoalBox
            closedWonValue={closedWonValue}
            monthlyGoal={monthlyGoal}
            onChange={onChangeMonthlyGoal}
          />
        )}

        {/* Footer User Profile */}
        <div
          className={`border-t border-[#222226] p-3 ${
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
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-[#FAFAFA]">
                  {currentUser.name}
                </p>
                <p className="truncate text-[11px] text-[#71717A]">{currentUser.role}</p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                title="Sair da conta"
                aria-label="Sair da conta"
                className="rounded-md p-1.5 text-[#71717A] transition-colors hover:bg-[#18181B] hover:text-[#FB7185]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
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
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw] shadow-2xl">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
