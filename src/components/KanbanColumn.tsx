import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import type { ClientCard, PipelineStage, StageId } from '../types/crm';
import { formatBRL } from '../data/initialData';
import { KanbanCard } from './KanbanCard';

interface KanbanColumnProps {
  stage: PipelineStage;
  clients: ClientCard[];
  onSelectClient: (client: ClientCard) => void;
  onQuickAdd: (stageId: StageId) => void;
}

export const KanbanColumn: React.FC<KanbanColumnProps> = ({
  stage,
  clients,
  onSelectClient,
  onQuickAdd,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: stage.id,
    data: {
      type: 'stage',
      stageId: stage.id,
    },
  });

  const totalValue = clients.reduce((sum, c) => sum + c.value, 0);
  const isWonStage = stage.id === 'fechado';

  return (
    <div
      ref={setNodeRef}
      className={`flex w-[288px] shrink-0 flex-col rounded-xl border transition-colors ${
        isOver
          ? 'border-[#2563EB] bg-[#EFF6FF]/50'
          : 'border-[#E2E8F0] bg-[#F1F5F9]/60'
      }`}
    >
      {/* Column Header */}
      <div className="flex items-start justify-between border-b border-[#E2E8F0] bg-white px-3.5 py-3 rounded-t-xl">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                isWonStage ? 'bg-[#0F172A]' : 'bg-[#2563EB]'
              }`}
              style={{ opacity: Math.max(0.25, stage.probability / 100) }}
            />
            <h3 className="truncate text-[13px] font-semibold text-[#0F172A]">
              {stage.title}
            </h3>
            <span className="font-tabular rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[11px] font-medium text-[#475569]">
              {clients.length}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2 text-[11px] text-[#64748B]">
            <span className="font-tabular font-medium text-[#334155]">
              {formatBRL(totalValue)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-tabular">{stage.probability}% prob.</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onQuickAdd(stage.id)}
          title={`Adicionar cliente em ${stage.title}`}
          aria-label={`Adicionar cliente em ${stage.title}`}
          className="rounded-md p-1 text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {/* Cards List */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-2.5 min-h-[220px]">
        <SortableContext
          items={clients.map((c) => c.id)}
          strategy={verticalListSortingStrategy}
        >
          {clients.map((client) => (
            <KanbanCard
              key={client.id}
              client={client}
              onSelect={onSelectClient}
            />
          ))}
        </SortableContext>

        {clients.length === 0 && (
          <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-[#CBD5E1] px-3 text-center text-xs text-[#94A3B8]">
            Arraste contas para {stage.title}
          </div>
        )}
      </div>
    </div>
  );
};
