import React, { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Search } from 'lucide-react';
import type { ClientCard, Owner, Priority, StageId } from '../types/crm';
import { PIPELINE_STAGES, formatBRL } from '../data/initialData';
import { KanbanColumn } from './KanbanColumn';
import { KanbanCard } from './KanbanCard';

interface KanbanBoardProps {
  clients: ClientCard[];
  owners: Owner[];
  onSetClients: React.Dispatch<React.SetStateAction<ClientCard[]>>;
  onStageCommitted: (
    clientId: string,
    fromStageId: StageId,
    toStageId: StageId,
    previousSnapshot: ClientCard[]
  ) => void;
  onSelectClient: (client: ClientCard) => void;
  onQuickAdd: (stageId: StageId) => void;
}

const PRIORITY_FILTERS: Array<{ value: Priority | 'todas'; label: string }> = [
  { value: 'todas', label: 'Todas' },
  { value: 'alta', label: 'Alta' },
  { value: 'media', label: 'Média' },
  { value: 'baixa', label: 'Baixa' },
];

export const KanbanBoard: React.FC<KanbanBoardProps> = ({
  clients,
  owners,
  onSetClients,
  onStageCommitted,
  onSelectClient,
  onQuickAdd,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [ownerFilter, setOwnerFilter] = useState<string>('todos');
  const [priorityFilter, setPriorityFilter] = useState<Priority | 'todas'>('todas');
  const [activeClientId, setActiveClientId] = useState<string | null>(null);
  const [dragOriginSnapshot, setDragOriginSnapshot] = useState<ClientCard[] | null>(null);
  const [dragOriginStage, setDragOriginStage] = useState<StageId | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Metrics computed from full clients list
  const metrics = useMemo(() => {
    const openClients = clients.filter((c) => c.stageId !== 'fechado');
    const wonClients = clients.filter((c) => c.stageId === 'fechado');
    const openValue = openClients.reduce((sum, c) => sum + c.value, 0);
    const wonValue = wonClients.reduce((sum, c) => sum + c.value, 0);
    const totalValue = openValue + wonValue;
    const avgTicket = clients.length > 0 ? totalValue / clients.length : 0;
    const conversionRate =
      clients.length > 0 ? Math.round((wonClients.length / clients.length) * 100) : 0;

    return {
      openValue,
      openCount: openClients.length,
      wonValue,
      wonCount: wonClients.length,
      avgTicket,
      conversionRate,
    };
  }, [clients]);

  // Filtered clients for display
  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clients.filter((c) => {
      if (ownerFilter !== 'todos' && c.ownerId !== ownerFilter) return false;
      if (priorityFilter !== 'todas' && c.priority !== priorityFilter) return false;
      if (q) {
        const haystack = `${c.company} ${c.contactName} ${c.segment} ${c.nextStep}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [clients, searchQuery, ownerFilter, priorityFilter]);

  const clientsByStage = useMemo(() => {
    const map: Record<StageId, ClientCard[]> = {
      prospeccao: [],
      qualificacao: [],
      proposta: [],
      negociacao: [],
      fechado: [],
    };
    for (const c of filteredClients) {
      map[c.stageId].push(c);
    }
    return map;
  }, [filteredClients]);

  const activeClient = useMemo(
    () => clients.find((c) => c.id === activeClientId) ?? null,
    [clients, activeClientId]
  );

  const findStageForId = (id: string, list: ClientCard[]): StageId | null => {
    if (PIPELINE_STAGES.some((s) => s.id === id)) {
      return id as StageId;
    }
    const found = list.find((c) => c.id === id);
    return found ? found.stageId : null;
  };

  const handleDragStart = (event: DragStartEvent) => {
    const id = String(event.active.id);
    const client = clients.find((c) => c.id === id);
    if (!client) return;
    setActiveClientId(id);
    setDragOriginSnapshot(clients);
    setDragOriginStage(client.stageId);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    onSetClients((prev) => {
      const activeIndex = prev.findIndex((c) => c.id === activeId);
      if (activeIndex === -1) return prev;

      const activeItem = prev[activeIndex];
      const targetStage = findStageForId(overId, prev);
      if (!targetStage || activeItem.stageId === targetStage) {
        return prev;
      }

      const updated = [...prev];
      updated[activeIndex] = { ...activeItem, stageId: targetStage };

      const overIndex = prev.findIndex((c) => c.id === overId);
      if (overIndex !== -1) {
        return arrayMove(updated, activeIndex, overIndex);
      }
      return updated;
    });
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const activeId = String(active.id);

    if (over) {
      const overId = String(over.id);
      onSetClients((prev) => {
        const oldIndex = prev.findIndex((c) => c.id === activeId);
        const newIndex = prev.findIndex((c) => c.id === overId);
        if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
          return arrayMove(prev, oldIndex, newIndex);
        }
        return prev;
      });
    }

    const finalClient = clients.find((c) => c.id === activeId);
    if (
      finalClient &&
      dragOriginStage &&
      dragOriginSnapshot &&
      finalClient.stageId !== dragOriginStage
    ) {
      onStageCommitted(
        activeId,
        dragOriginStage,
        finalClient.stageId,
        dragOriginSnapshot
      );
    }

    setActiveClientId(null);
    setDragOriginSnapshot(null);
    setDragOriginStage(null);
  };

  const handleDragCancel = () => {
    if (dragOriginSnapshot) {
      onSetClients(dragOriginSnapshot);
    }
    setActiveClientId(null);
    setDragOriginSnapshot(null);
    setDragOriginStage(null);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 gap-3 px-6 pt-5 pb-4 lg:grid-cols-4">
        <div className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
            Pipeline em aberto
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-tabular text-lg font-semibold text-[#0F172A]">
              {formatBRL(metrics.openValue)}
            </span>
            <span className="font-tabular text-xs text-[#64748B]">
              {metrics.openCount} contas
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
            Fechado ganho
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-tabular text-lg font-semibold text-[#0F172A]">
              {formatBRL(metrics.wonValue)}
            </span>
            <span className="font-tabular text-xs text-[#2563EB] font-medium">
              {metrics.wonCount} contratos
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
            Ticket médio
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-tabular text-lg font-semibold text-[#0F172A]">
              {formatBRL(metrics.avgTicket)}
            </span>
            <span className="text-xs text-[#64748B]">por conta</span>
          </div>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
            Conversão no funil
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-tabular text-lg font-semibold text-[#0F172A]">
              {metrics.conversionRate}%
            </span>
            <span className="font-tabular text-xs text-[#64748B]">
              {metrics.wonCount}/{clients.length} ganhos
            </span>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 pb-4">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-xs min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar empresa, contato ou setor..."
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white pl-8 pr-3 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
            />
          </div>

          <select
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            aria-label="Filtrar por responsável"
            className="h-9 rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#334155] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
          >
            <option value="todos">Todos os responsáveis</option>
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </div>

        {/* Segmented Priority Control */}
        <div
          role="group"
          aria-label="Filtrar por prioridade"
          className="inline-flex rounded-md border border-[#E2E8F0] bg-white p-0.5"
        >
          {PRIORITY_FILTERS.map((item) => {
            const active = priorityFilter === item.value;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => setPriorityFilter(item.value)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Kanban Columns */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden px-6 pb-6">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <div className="flex h-full gap-3.5 min-w-max">
            {PIPELINE_STAGES.map((stage) => (
              <KanbanColumn
                key={stage.id}
                stage={stage}
                clients={clientsByStage[stage.id]}
                onSelectClient={onSelectClient}
                onQuickAdd={onQuickAdd}
              />
            ))}
          </div>

          <DragOverlay>
            {activeClient ? (
              <KanbanCard client={activeClient} onSelect={() => {}} isOverlay />
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>
    </div>
  );
};
