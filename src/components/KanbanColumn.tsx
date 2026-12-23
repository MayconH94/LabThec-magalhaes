import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import type { ClientCard, PipelineStage, StageId } from '../types/crm';
import { formatBRL } from '../data/initialData';
import { KanbanCard } from './KanbanCard';
import type { ClientHealthInfo } from './HealthBadges';

interface KanbanColumnProps {
  stage: PipelineStage;
  clients: ClientCard[];
  onSelectClient: (client: ClientCard) => void;
  onQuickAdd: (stageId: StageId) => void;
  healthById?: Map<string, ClientHealthInfo>;
  onWhatsApp?: (client: ClientCard) => void;
}

const STAGE_DOT_COLORS: Record<StageId, string> = {
  prospeccao: '#38BDF8',
  qualificacao: '#A78BFA',
  proposta: '#FBBF24',
  negociacao: '#FB7185',
  fechado: '#A3E635',
};

export const KanbanColumn: React.FC<KanbanColumnProps> = ({
  stage,
  clients,
  onSelectClient,
  onQuickAdd,
  healthById,
  onWhatsApp,
}) => {
  const { setNodeRef, isOver } = useDroppable({
    id: stage.id,
    data: {
      type: 'stage',
      stageId: stage.id,
    },
  });

  const totalValue = clients.reduce((sum, c) => sum + c.value, 0);

  return (
    <div
      ref={setNodeRef}
      className={`flex w-[84vw] max-w-[300px] shrink-0 snap-start flex-col rounded-xl border transition-colors sm:w-[288px] sm:snap-align-none ${
        isOver
          ? 'border-[#A3E635] bg-[#A3E635]/5'
          : 'border-[#222226] bg-[#0E0E11]'
      }`}
    >
      {/* Column Header */}
      <div className="flex items-start justify-between border-b border-[#222226] bg-[#141417] px-3.5 py-3 rounded-t-xl">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: STAGE_DOT_COLORS[stage.id] }}
            />
            <h3 className="truncate text-[13px] font-semibold text-[#FAFAFA]">
              {stage.title}
            </h3>
            <span className="font-tabular rounded bg-[#18181B] px-1.5 py-0.5 text-[11px] font-medium text-[#A1A1AA]">
              {clients.length}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2 text-[11px] text-[#71717A]">
            <span className="font-tabular font-medium text-[#E4E4E7]">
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
          className="rounded-md p-1 text-[#A1A1AA] transition-colors hover:bg-[#18181B] hover:text-[#A3E635]"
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
              health={healthById?.get(client.id)}
              onWhatsApp={onWhatsApp}
            />
          ))}
        </SortableContext>

        {clients.length === 0 && (
          <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-[#27272A] px-3 text-center text-xs text-[#71717A]">
            Arraste contas para {stage.title}
          </div>
        )}
      </div>
    </div>
  );
};
