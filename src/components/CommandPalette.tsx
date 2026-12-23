import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bot,
  CheckSquare,
  CornerDownLeft,
  Kanban,
  Megaphone,
  Radar,
  Search,
  Sun,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ClientCard, NavSection } from '../types/crm';
import { getStageTitle } from '../data/initialData';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  clients: ClientCard[];
  onSelectClient: (client: ClientCard) => void;
  onGoToSection: (section: NavSection) => void;
  onNewClient: () => void;
  onOpenAgent: () => void;
}

interface PaletteItem {
  id: string;
  group: 'Ações' | 'Ir para' | 'Clientes';
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

const MAX_CLIENTS = 8;

function normalize(value: string): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const digitsOf = (value: string) => (value ?? '').replace(/\D/g, '');

export const CommandPalette: React.FC<CommandPaletteProps> = (props) => {
  if (!props.open) return null;
  // montar só quando aberta: a busca e a seleção recomeçam a cada abertura
  return <PaletteBody {...props} />;
};

const PaletteBody: React.FC<CommandPaletteProps> = ({
  onClose,
  clients,
  onSelectClient,
  onGoToSection,
  onNewClient,
  onOpenAgent,
}) => {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const items = useMemo<PaletteItem[]>(() => {
    const q = normalize(query);
    const qDigits = digitsOf(query);
    const icon = 'h-4 w-4';

    const actions: PaletteItem[] = [
      { id: 'act-new', group: 'Ações', label: 'Novo cliente', hint: 'Cadastrar uma conta', icon: <UserPlus className={icon} />, run: onNewClient },
      { id: 'act-agent', group: 'Ações', label: 'Abrir Agente IA', hint: 'Painel do agente', icon: <Bot className={icon} />, run: onOpenAgent },
    ];
    const sections: PaletteItem[] = [
      { id: 'go-hoje', group: 'Ir para', label: 'Meu dia', icon: <Sun className={icon} />, run: () => onGoToSection('hoje') },
      { id: 'go-funil', group: 'Ir para', label: 'Funil de Vendas', icon: <Kanban className={icon} />, run: () => onGoToSection('funil') },
      { id: 'go-clientes', group: 'Ir para', label: 'Clientes', icon: <Users className={icon} />, run: () => onGoToSection('clientes') },
      { id: 'go-radar', group: 'Ir para', label: 'Radar de Leads', hint: 'Buscar comércios no Google Maps', icon: <Radar className={icon} />, run: () => onGoToSection('radar') },
      { id: 'go-atividades', group: 'Ir para', label: 'Atividades', icon: <CheckSquare className={icon} />, run: () => onGoToSection('atividades') },
      { id: 'go-relatorios', group: 'Ir para', label: 'Relatórios', icon: <BarChart3 className={icon} />, run: () => onGoToSection('relatorios') },
      { id: 'go-ads', group: 'Ir para', label: 'Analytics', icon: <Megaphone className={icon} />, run: () => onGoToSection('ads') },
    ];

    const matches = (item: PaletteItem) =>
      !q || normalize(`${item.label} ${item.hint ?? ''}`).includes(q);

    const clientItems: PaletteItem[] = clients
      .filter((c) => {
        if (!q) return false;
        if (normalize(c.company).includes(q) || normalize(c.contactName).includes(q)) return true;
        return qDigits.length >= 3 && digitsOf(c.phone).includes(qDigits);
      })
      .slice(0, MAX_CLIENTS)
      .map((c) => ({
        id: `cli-${c.id}`,
        group: 'Clientes' as const,
        label: c.company,
        hint: [c.contactName, c.phone, getStageTitle(c.stageId)].filter(Boolean).join(' · '),
        icon: <Users className={icon} />,
        run: () => onSelectClient(c),
      }));

    // clientes primeiro quando há busca: é o que a pessoa quase sempre quer
    return q
      ? [...clientItems, ...actions.filter(matches), ...sections.filter(matches)]
      : [...actions, ...sections];
  }, [query, clients, onNewClient, onOpenAgent, onGoToSection, onSelectClient]);

  const safeActive = Math.min(active, Math.max(items.length - 1, 0));

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${safeActive}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [safeActive]);

  const choose = (item: PaletteItem | undefined) => {
    if (!item) return;
    onClose();
    item.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(items.length ? (safeActive + 1) % items.length : 0);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(items.length ? (safeActive - 1 + items.length) % items.length : 0);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(items[safeActive]);
    } else if (e.key === 'Tab') {
      e.preventDefault(); // mantém o foco na busca
    }
  };

  let lastGroup = '';

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[12vh]" onKeyDown={onKeyDown}>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-[1px]" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Busca rápida"
        className="relative z-10 flex max-h-[70dvh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[#27272A] bg-[#111113] shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-[#222226] px-4">
          <Search className="h-4 w-4 shrink-0 text-[#71717A]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={items[safeActive] ? `palette-${items[safeActive].id}` : undefined}
            aria-label="Buscar clientes, telas e ações"
            placeholder="Buscar cliente, telefone ou ir para uma tela…"
            className="h-12 flex-1 bg-transparent text-sm text-[#FAFAFA] placeholder:text-[#71717A] focus:outline-none"
          />
          <kbd className="hidden rounded border border-[#27272A] px-1.5 py-0.5 text-[10px] text-[#71717A] sm:inline">
            Esc
          </kbd>
        </div>

        <div ref={listRef} id="palette-list" role="listbox" className="overflow-y-auto p-1.5">
          {items.length === 0 && (
            <p className="px-3 py-8 text-center text-xs text-[#71717A]">
              Nada encontrado para “{query}”. Tente o nome da empresa, do contato ou parte do telefone.
            </p>
          )}
          {items.map((item, index) => {
            const showGroup = item.group !== lastGroup;
            lastGroup = item.group;
            const isActive = index === safeActive;
            return (
              <React.Fragment key={item.id}>
                {showGroup && (
                  <p className="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-[#52525B]">
                    {item.group}
                  </p>
                )}
                <div
                  id={`palette-${item.id}`}
                  role="option"
                  aria-selected={isActive}
                  data-index={index}
                  onMouseMove={() => setActive(index)}
                  onClick={() => choose(item)}
                  className={`flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 ${
                    isActive ? 'bg-[#A3E635]/10 text-[#FAFAFA]' : 'text-[#E4E4E7]'
                  }`}
                >
                  <span className={isActive ? 'text-[#A3E635]' : 'text-[#71717A]'}>{item.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{item.label}</span>
                    {item.hint && <span className="block truncate text-[11px] text-[#71717A]">{item.hint}</span>}
                  </span>
                  {isActive && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-[#71717A]" />}
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
};
