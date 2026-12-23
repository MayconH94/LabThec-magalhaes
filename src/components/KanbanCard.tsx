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
import { HealthBadges, type ClientHealthInfo } from './HealthBadges';
import { WhatsAppButton } from './WhatsAppButton';

interface KanbanCardProps {
  client: ClientCard;
  onSelect: (client: ClientCard) => void;
  isOverlay?: boolean;
  health?: ClientHealthInfo;
  onWhatsApp?: (client: ClientCard) => void;
}

export const KanbanCard: React.FC<KanbanCardProps> = ({
  client,
  onSelect,
  isOverlay = false,
  health,
  onWhatsApp,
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
      className={`group rounded-lg border bg-[#141417] p-3.5 text-left transition-colors select-none ${
        isOverlay
          ? 'cursor-grabbing border-[#A3E635]/60 shadow-2xl rotate-[1.5deg]'
          : isDragging
          ? 'border-[#27272A] bg-[#0E0E11] opacity-40'
          : 'cursor-grab border-[#222226] hover:border-[#3F3F46] active:cursor-grabbing'
      }`}
    >
      {/* Header: Company */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-[13px] font-semibold text-[#FAFAFA] group-hover:text-[#A3E635]">
            {client.company}
          </h4>
          <p className="mt-0.5 truncate text-xs text-[#A1A1AA]">
            {client.contactName}
            {client.contactRole ? ` · ${client.contactRole}` : ''}
          </p>
        </div>
      </div>

      {/* Monetary Value */}
      <div className="mt-2.5 flex items-baseline justify-between">
        <span className="font-tabular text-[14px] font-semibold tracking-tight text-[#FAFAFA]">
          {formatBRL(client.value)}
        </span>
        {client.notes.length > 0 && (
          <span
            className="font-tabular inline-flex items-center gap-1 text-[11px] text-[#71717A]"
            title={`${client.notes.length} anotação(ões)`}
          >
            <MessageSquare className="h-3 w-3" />
            {client.notes.length}
          </span>
        )}
      </div>

      {/* Clean metadata separated by middle dot */}
      <div className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#71717A]">
        <span>{client.segment}</span>
        <span aria-hidden="true">·</span>
        <span
          className={
            client.priority === 'alta'
              ? 'font-medium text-[#A3E635]'
              : 'text-[#A1A1AA]'
          }
        >
          {getPriorityLabel(client.priority)}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-tabular">{formatDateBR(client.expectedClose)}</span>
      </div>

      <HealthBadges client={client} health={health} className="mt-2" />

      {/* Next Step */}
      {client.nextStep && (
        <div className="mt-2.5 flex items-start gap-1.5 rounded bg-[#0E0E11] px-2 py-1.5 text-[11px] text-[#A1A1AA] border border-[#222226]">
          <CornerDownRight className="mt-0.5 h-3 w-3 shrink-0 text-[#71717A]" />
          <span className="line-clamp-1">{client.nextStep}</span>
        </div>
      )}

      {/* Footer */}
      <div className="mt-3 flex items-center justify-between border-t border-[#222226] pt-2.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Avatar
            name={owner.name}
            initials={owner.initials}
            avatarUrl={owner.avatarUrl}
            size="xs"
          />
          <span className="truncate text-[11px] font-medium text-[#A1A1AA]">
            {owner.shortName}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {onWhatsApp && <WhatsAppButton client={client} onOpen={onWhatsApp} />}
          <span className="font-tabular text-[10px] text-[#52525B]">
            #{client.id.replace(/^cli-/, '').slice(0, 6)}
          </span>
        </div>
      </div>
    </div>
  );
};
