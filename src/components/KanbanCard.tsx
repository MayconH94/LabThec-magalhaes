import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CornerDownRight, MessageSquare } from 'lucide-react';
import type { ClientCard } from '../types/crm';
import {
  formatBRL,
  formatDateBR,
  getOwnerById,
  getPriorityLabel,
} from '../data/initialData';
import { Avatar } from './Avatar';

interface KanbanCardProps {
  client: ClientCard;
  onSelect: (client: ClientCard) => void;
  isOverlay?: boolean;
}

export const KanbanCard: React.FC<KanbanCardProps> = ({
  client,
  onSelect,
  isOverlay = false,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: client.id,
    data: {
      type: 'client',
      client,
    },
    disabled: isOverlay,
  });

  const style: React.CSSProperties = isOverlay
    ? {}
    : {
        transform: CSS.Transform.toString(transform),
        transition,
      };

  const owner = getOwnerById(client.ownerId);

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...(!isOverlay ? attributes : {})}
      {...(!isOverlay ? listeners : {})}
      onClick={() => {
        if (!isOverlay) onSelect(client);
      }}
      className={`group rounded-lg border bg-white p-3.5 text-left transition-colors select-none ${
        isOverlay
          ? 'cursor-grabbing border-[#2563EB]/40 shadow-xl rotate-[1.5deg]'
          : isDragging
          ? 'border-[#CBD5E1] bg-[#F8FAFC] opacity-40'
          : 'cursor-grab border-[#E2E8F0] hover:border-[#CBD5E1] active:cursor-grabbing'
      }`}
    >
      {/* Header: Company & Value */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-[13px] font-semibold text-[#0F172A] group-hover:text-[#1D4ED8]">
            {client.company}
          </h4>
          <p className="mt-0.5 truncate text-xs text-[#64748B]">
            {client.contactName}
            {client.contactRole ? ` · ${client.contactRole}` : ''}
          </p>
        </div>
      </div>

      {/* Monetary Value */}
      <div className="mt-2.5 flex items-baseline justify-between">
        <span className="font-tabular text-[14px] font-semibold tracking-tight text-[#0F172A]">
          {formatBRL(client.value)}
        </span>
        {client.notes.length > 0 && (
          <span
            className="font-tabular inline-flex items-center gap-1 text-[11px] text-[#64748B]"
            title={`${client.notes.length} anotação(ões)`}
          >
            <MessageSquare className="h-3 w-3" />
            {client.notes.length}
          </span>
        )}
      </div>

      {/* Clean metadata separated by middle dot */}
      <div className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#64748B]">
        <span>{client.segment}</span>
        <span aria-hidden="true">·</span>
        <span
          className={
            client.priority === 'alta'
              ? 'font-medium text-[#0F172A]'
              : 'text-[#64748B]'
          }
        >
          {getPriorityLabel(client.priority)}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-tabular">{formatDateBR(client.expectedClose)}</span>
      </div>

      {/* Next Step */}
      {client.nextStep && (
        <div className="mt-2.5 flex items-start gap-1.5 rounded bg-[#F8FAFC] px-2 py-1.5 text-[11px] text-[#475569] border border-[#F1F5F9]">
          <CornerDownRight className="mt-0.5 h-3 w-3 shrink-0 text-[#94A3B8]" />
          <span className="line-clamp-1">{client.nextStep}</span>
        </div>
      )}

      {/* Footer */}
      <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Avatar
            name={owner.name}
            initials={owner.initials}
            avatarUrl={owner.avatarUrl}
            size="xs"
          />
          <span className="truncate text-[11px] font-medium text-[#475569]">
            {owner.shortName}
          </span>
        </div>
        <span className="font-tabular text-[10px] text-[#94A3B8]">
          #{client.id.replace('cli-', '')}
        </span>
      </div>
    </div>
  );
};
