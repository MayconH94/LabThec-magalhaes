import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Circle,
  FileText,
  Mail,
  Phone,
  Plus,
  Users,
} from 'lucide-react';
import type { ActivityType, ClientCard, CrmActivity, Owner } from '../types/crm';
import {
  formatDateBR,
  getActivityTypeLabel,
  getOwnerById,
} from '../data/initialData';
import { todayISO } from '../lib/dates';
import { Avatar } from './Avatar';

interface ActivitiesViewProps {
  activities: CrmActivity[];
  clients: ClientCard[];
  owners: Owner[];
  onToggleActivity: (activityId: string) => void;
  onCreateActivity: (activity: Omit<CrmActivity, 'id' | 'completed'>) => void;
  onSelectClient: (client: ClientCard) => void;
}

const TYPE_ICONS: Record<ActivityType, React.ComponentType<{ className?: string }>> = {
  ligacao: Phone,
  reuniao: Users,
  proposta: FileText,
  email: Mail,
};

export const ActivitiesView: React.FC<ActivitiesViewProps> = ({
  activities,
  clients,
  owners,
  onToggleActivity,
  onCreateActivity,
  onSelectClient,
}) => {
  const [statusFilter, setStatusFilter] = useState<'pendentes' | 'concluidas' | 'todas'>(
    'pendentes'
  );
  const [title, setTitle] = useState('');
  const [clientId, setClientId] = useState(clients[0]?.id ?? '');
  const [type, setType] = useState<ActivityType>('ligacao');
  const [dueDate, setDueDate] = useState(() => todayISO());
  const [ownerId, setOwnerId] = useState(owners[0]?.id ?? 'owner-1');

  const clientMap = useMemo(() => {
    const map = new Map<string, ClientCard>();
    for (const c of clients) map.set(c.id, c);
    return map;
  }, [clients]);

  const filtered = useMemo(() => {
    return activities
      .filter((a) => {
        if (statusFilter === 'pendentes') return !a.completed;
        if (statusFilter === 'concluidas') return a.completed;
        return true;
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [activities, statusFilter]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !clientId) return;
    onCreateActivity({
      clientId,
      title: title.trim(),
      type,
      dueDate,
      ownerId,
    });
    setTitle('');
  };

  return (
    <div className="flex h-full flex-col overflow-hidden px-4 py-4 sm:px-6 sm:py-5">
      {/* Quick Create Bar */}
      <form
        onSubmit={handleCreate}
        className="mb-5 grid grid-cols-1 gap-2.5 rounded-lg border border-[#222226] bg-[#141417] p-3.5 lg:grid-cols-12"
      >
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Novo follow-up (ex.: Confirmar assinatura com diretoria)..."
          className="h-9 rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] placeholder:text-[#71717A] focus:border-[#A3E635] focus:outline-none lg:col-span-4"
        />
        <select
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          aria-label="Cliente vinculado"
          className="h-9 rounded-md border border-[#27272A] bg-[#0E0E11] px-2.5 text-[13px] text-[#E4E4E7] focus:border-[#A3E635] focus:outline-none lg:col-span-3"
        >
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.company}
            </option>
          ))}
        </select>
        <select
          value={type}
          onChange={(e) => setType(e.target.value as ActivityType)}
          aria-label="Tipo de atividade"
          className="h-9 rounded-md border border-[#27272A] bg-[#0E0E11] px-2.5 text-[13px] text-[#E4E4E7] focus:border-[#A3E635] focus:outline-none lg:col-span-2"
        >
          <option value="ligacao">Ligação</option>
          <option value="reuniao">Reunião</option>
          <option value="proposta">Proposta</option>
          <option value="email">E-mail</option>
        </select>
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          aria-label="Data prevista"
          className="font-tabular h-9 rounded-md border border-[#27272A] bg-[#0E0E11] px-2.5 text-[13px] text-[#E4E4E7] focus:border-[#A3E635] focus:outline-none lg:col-span-2"
        />
        <button
          type="submit"
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-[#A3E635] px-3 text-xs font-semibold text-[#09090B] hover:bg-[#BEF264] lg:col-span-1"
        >
          <Plus className="h-3.5 w-3.5" />
          Agendar
        </button>
      </form>

      {/* Filter Tabs */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex rounded-md border border-[#27272A] bg-[#141417] p-0.5">
          {(
            [
              { id: 'pendentes', label: 'Pendentes' },
              { id: 'concluidas', label: 'Concluídas' },
              { id: 'todas', label: 'Todas' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                statusFilter === tab.id
                  ? 'bg-[#A3E635] text-[#09090B]'
                  : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          value={ownerId}
          onChange={(e) => setOwnerId(e.target.value)}
          aria-label="Responsável padrão para nova atividade"
          className="h-8 rounded-md border border-[#27272A] bg-[#141417] px-2.5 text-xs text-[#E4E4E7]"
        >
          {owners.map((o) => (
            <option key={o.id} value={o.id}>
              Atribuir a: {o.shortName}
            </option>
          ))}
        </select>
      </div>

      {/* Activities List */}
      <div className="flex-1 overflow-y-auto rounded-lg border border-[#222226] bg-[#141417] divide-y divide-[#222226]">
        {filtered.map((act) => {
          const client = clientMap.get(act.clientId);
          const owner = getOwnerById(act.ownerId);
          const TypeIcon = TYPE_ICONS[act.type];

          return (
            <div
              key={act.id}
              className="flex flex-col gap-2.5 px-3.5 py-3 transition-colors hover:bg-[#18181B] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-4 sm:py-3.5"
            >
              <div className="flex items-start gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => onToggleActivity(act.id)}
                  aria-label={
                    act.completed ? 'Reabrir atividade' : 'Concluir atividade'
                  }
                  className="mt-0.5 text-[#71717A] hover:text-[#A3E635]"
                >
                  {act.completed ? (
                    <CheckCircle2 className="h-4.5 w-4.5 text-[#A3E635]" />
                  ) : (
                    <Circle className="h-4.5 w-4.5" />
                  )}
                </button>

                <div className="min-w-0">
                  <p
                    className={`text-[13px] font-medium ${
                      act.completed
                        ? 'text-[#52525B] line-through'
                        : 'text-[#FAFAFA]'
                    }`}
                  >
                    {act.title}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#71717A]">
                    <span className="inline-flex items-center gap-1">
                      <TypeIcon className="h-3 w-3 text-[#71717A]" />
                      {getActivityTypeLabel(act.type)}
                    </span>
                    <span aria-hidden="true">·</span>
                    {client ? (
                      <button
                        type="button"
                        onClick={() => onSelectClient(client)}
                        className="font-medium text-[#A3E635] hover:underline"
                      >
                        {client.company}
                      </button>
                    ) : (
                      <span>Conta removida</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-4 pl-7 sm:justify-end sm:pl-0">
                <div className="flex items-center gap-1.5">
                  <Avatar name={owner.name} initials={owner.initials} size="xs" />
                  <span className="text-xs text-[#A1A1AA]">{owner.shortName}</span>
                </div>
                <span className="font-tabular inline-flex items-center gap-1 text-xs text-[#71717A]">
                  <Calendar className="h-3.5 w-3.5 text-[#71717A]" />
                  {formatDateBR(act.dueDate)}
                </span>
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="px-4 py-12 text-center text-sm text-[#71717A]">
            Nenhuma atividade nesta visualização.
          </div>
        )}
      </div>
    </div>
  );
};
