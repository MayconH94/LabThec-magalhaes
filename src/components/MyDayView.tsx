import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  Check,
  Hourglass,
  PartyPopper,
  PhoneOff,
  User,
} from 'lucide-react';
import type { ActivityType, ClientCard, CrmActivity, Owner } from '../types/crm';
import { formatDateBR, getActivityTypeLabel, getStageTitle } from '../data/initialData';
import { addDaysISO, daysBetween } from '../lib/dates';
import { getDayPlan } from '../lib/followups';
import { WhatsAppButton } from './WhatsAppButton';

export type DayScope = 'meus' | 'equipe';

interface MyDayViewProps {
  clients: ClientCard[];
  activities: CrmActivity[];
  owners: Owner[];
  today: string;
  /** Id do dono no CRM do usuário logado; sem ele só existe a visão da equipe. */
  currentOwnerId: string | null;
  scope: DayScope;
  onChangeScope: (scope: DayScope) => void;
  userName: string;
  onToggleActivity: (activityId: string) => void;
  onCreateActivity: (data: Omit<CrmActivity, 'id' | 'completed'>) => void;
  onSelectClient: (client: ClientCard) => void;
  onWhatsApp: (client: ClientCard) => void;
}

const PREVIEW_LIMIT = 6;

function relativeLabel(today: string, dueDate: string): string {
  const diff = daysBetween(today, dueDate);
  if (diff === 0) return 'hoje';
  if (diff === 1) return 'amanhã';
  if (diff === -1) return 'ontem';
  if (diff < 0) return `${-diff} dias de atraso`;
  return `em ${diff} dias`;
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

const FOLLOWUP_OPTIONS: Array<{ label: string; days: number }> = [
  { label: 'Hoje', days: 0 },
  { label: 'Amanhã', days: 1 },
  { label: 'Em 3 dias', days: 3 },
  { label: 'Em 7 dias', days: 7 },
];

const FOLLOWUP_TYPES: Array<{ value: ActivityType; label: string }> = [
  { value: 'ligacao', label: 'Ligação' },
  { value: 'email', label: 'E-mail' },
  { value: 'reuniao', label: 'Reunião' },
  { value: 'proposta', label: 'Proposta' },
];

/** Painel inline: escolhe o tipo e clica em uma data para criar o follow-up. */
const QuickFollowUp: React.FC<{
  client: ClientCard;
  today: string;
  onCreate: (type: ActivityType, dueDate: string) => void;
  onCancel: () => void;
}> = ({ client, today, onCreate, onCancel }) => {
  const [type, setType] = useState<ActivityType>('ligacao');
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-[#27272A] bg-[#0E0E11] p-2">
      <label className="sr-only" htmlFor={`fu-type-${client.id}`}>
        Tipo do follow-up
      </label>
      <select
        id={`fu-type-${client.id}`}
        value={type}
        onChange={(e) => setType(e.target.value as ActivityType)}
        className="h-7 rounded border border-[#27272A] bg-[#141417] px-1.5 text-xs text-[#E4E4E7] focus:border-[#A3E635] focus:outline-none"
      >
        {FOLLOWUP_TYPES.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </select>
      <span className="text-[11px] text-[#71717A]">para</span>
      {FOLLOWUP_OPTIONS.map((option) => (
        <button
          key={option.label}
          type="button"
          onClick={() => onCreate(type, addDaysISO(today, option.days))}
          className="h-7 rounded border border-[#27272A] bg-[#141417] px-2 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-[#A3E635]/50 hover:text-[#BEF264]"
        >
          {option.label}
        </button>
      ))}
      <button
        type="button"
        onClick={onCancel}
        className="ml-auto h-7 rounded px-2 text-xs text-[#71717A] hover:text-[#FAFAFA]"
      >
        Cancelar
      </button>
    </div>
  );
};

const SectionCard: React.FC<{
  icon: React.ReactNode;
  title: string;
  hint?: string;
  count: number;
  tone: 'rose' | 'lime' | 'neutral' | 'amber';
  children: React.ReactNode;
}> = ({ icon, title, hint, count, tone, children }) => {
  const toneClass =
    tone === 'rose'
      ? 'text-[#FB7185]'
      : tone === 'lime'
      ? 'text-[#A3E635]'
      : tone === 'amber'
      ? 'text-[#FBBF24]'
      : 'text-[#A1A1AA]';
  return (
    <section
      aria-label={title}
      className="rounded-xl border border-[#222226] bg-[#0E0E11]"
    >
      <header className="flex items-center gap-2 border-b border-[#222226] px-4 py-3">
        <span className={toneClass}>{icon}</span>
        <h2 className="text-[13px] font-semibold text-[#FAFAFA]">{title}</h2>
        <span className="font-tabular rounded bg-[#18181B] px-1.5 py-0.5 text-[11px] font-medium text-[#A1A1AA]">
          {count}
        </span>
        {hint && <span className="ml-1 hidden truncate text-[11px] text-[#71717A] sm:inline">{hint}</span>}
      </header>
      <div className="divide-y divide-[#1B1B1F]">{children}</div>
    </section>
  );
};

const ShowMore: React.FC<{
  total: number;
  expanded: boolean;
  onToggle: () => void;
}> = ({ total, expanded, onToggle }) =>
  total > PREVIEW_LIMIT ? (
    <button
      type="button"
      onClick={onToggle}
      className="w-full px-4 py-2 text-left text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#A3E635]"
    >
      {expanded ? 'Mostrar menos' : `Ver todos (${total})`}
    </button>
  ) : null;

export const MyDayView: React.FC<MyDayViewProps> = ({
  clients,
  activities,
  owners,
  today,
  currentOwnerId,
  scope,
  onChangeScope,
  userName,
  onToggleActivity,
  onCreateActivity,
  onSelectClient,
  onWhatsApp,
}) => {
  const effectiveOwner = scope === 'meus' && currentOwnerId ? currentOwnerId : undefined;
  const plan = useMemo(
    () => getDayPlan(clients, activities, today, effectiveOwner),
    [clients, activities, today, effectiveOwner]
  );
  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const ownerName = useMemo(() => new Map(owners.map((o) => [o.id, o.shortName])), [owners]);

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [followUpFor, setFollowUpFor] = useState<string | null>(null);
  const toggleExpanded = (key: string) => setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));

  const createFollowUp = (client: ClientCard, type: ActivityType, dueDate: string) => {
    const contact = client.contactName && !/^a definir$/i.test(client.contactName) ? client.contactName : client.company;
    onCreateActivity({
      clientId: client.id,
      title: `Follow-up com ${contact}`,
      type,
      dueDate,
      ownerId: currentOwnerId ?? client.ownerId,
    });
    setFollowUpFor(null);
  };

  const today_total = plan.overdue.length + plan.dueToday.length;
  const allClear =
    plan.overdue.length === 0 &&
    plan.dueToday.length === 0 &&
    plan.upcoming.length === 0 &&
    plan.stale.length === 0 &&
    plan.noFollowUp.length === 0;

  const renderActivity = (activity: CrmActivity, tone: 'rose' | 'normal') => {
    const client = clientById.get(activity.clientId);
    return (
      <div key={activity.id} className="flex items-center gap-3 px-4 py-2.5">
        <button
          type="button"
          onClick={() => onToggleActivity(activity.id)}
          aria-label={`Concluir: ${activity.title}`}
          title="Marcar como concluída"
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[#3F3F46] text-transparent transition-colors hover:border-[#A3E635] hover:bg-[#A3E635]/10 hover:text-[#A3E635]"
        >
          <Check className="h-3.5 w-3.5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-[#FAFAFA]">{activity.title}</p>
          <p className="truncate text-xs text-[#71717A]">
            <span className="text-[#A1A1AA]">{getActivityTypeLabel(activity.type)}</span>
            {client ? ` · ${client.company}` : ''}
            {' · '}
            <span className={tone === 'rose' ? 'text-[#FB7185]' : ''}>
              {relativeLabel(today, activity.dueDate)} ({formatDateBR(activity.dueDate)})
            </span>
            {scope === 'equipe' && ownerName.get(activity.ownerId) ? ` · ${ownerName.get(activity.ownerId)}` : ''}
          </p>
        </div>
        {client && (
          <div className="flex shrink-0 items-center gap-1">
            <WhatsAppButton client={client} onOpen={onWhatsApp} variant="icon" className="h-7 w-7" />
            <button
              type="button"
              onClick={() => onSelectClient(client)}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-[#27272A] bg-[#141417] px-2 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-[#3F3F46] hover:text-[#FAFAFA]"
            >
              <User className="h-3 w-3" />
              Abrir
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderActivitySection = (
    key: string,
    list: CrmActivity[],
    tone: 'rose' | 'normal'
  ) => {
    const visible = expanded[key] ? list : list.slice(0, PREVIEW_LIMIT);
    return (
      <>
        {visible.map((a) => renderActivity(a, tone))}
        <ShowMore total={list.length} expanded={!!expanded[key]} onToggle={() => toggleExpanded(key)} />
      </>
    );
  };

  const renderClientRow = (client: ClientCard, note: string) => (
    <div key={client.id} className="px-4 py-2.5">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onSelectClient(client)}
            className="block max-w-full truncate text-left text-[13px] font-medium text-[#FAFAFA] hover:text-[#A3E635]"
          >
            {client.company}
          </button>
          <p className="truncate text-xs text-[#71717A]">
            {client.contactName ? `${client.contactName} · ` : ''}
            {getStageTitle(client.stageId)} · {note}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <WhatsAppButton client={client} onOpen={onWhatsApp} variant="icon" className="h-7 w-7" />
          <button
            type="button"
            onClick={() => setFollowUpFor((curr) => (curr === client.id ? null : client.id))}
            aria-expanded={followUpFor === client.id}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-[#27272A] bg-[#141417] px-2 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-[#A3E635]/50 hover:text-[#BEF264]"
          >
            <CalendarPlus className="h-3 w-3" />
            <span className="hidden sm:inline">Criar follow-up</span>
            <span className="sm:hidden">Follow-up</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectClient(client)}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-[#27272A] bg-[#141417] px-2 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-[#3F3F46] hover:text-[#FAFAFA]"
          >
            <User className="h-3 w-3" />
            Abrir
          </button>
        </div>
      </div>
      {followUpFor === client.id && (
        <QuickFollowUp
          client={client}
          today={today}
          onCreate={(type, dueDate) => createFollowUp(client, type, dueDate)}
          onCancel={() => setFollowUpFor(null)}
        />
      )}
    </div>
  );

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-[#FAFAFA]">
              {greeting()}, {userName}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#A1A1AA]">
              {today_total === 0
                ? 'Nada vence hoje nem está atrasado.'
                : `${today_total} ${today_total === 1 ? 'atividade pede' : 'atividades pedem'} atenção hoje.`}
            </p>
          </div>
          {currentOwnerId && (
            <div
              role="group"
              aria-label="Escopo do dia"
              className="inline-flex rounded-md border border-[#27272A] bg-[#0E0E11] p-0.5"
            >
              {(['meus', 'equipe'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={scope === option}
                  onClick={() => onChangeScope(option)}
                  className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                    scope === option
                      ? 'bg-[#A3E635]/12 text-[#BEF264]'
                      : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                  }`}
                >
                  {option === 'meus' ? 'Meus' : 'Equipe'}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: 'Atrasadas', value: plan.overdue.length, color: plan.overdue.length ? 'text-[#FB7185]' : 'text-[#FAFAFA]' },
            { label: 'Hoje', value: plan.dueToday.length, color: 'text-[#FAFAFA]' },
            { label: 'Próximos 7 dias', value: plan.upcoming.length, color: 'text-[#FAFAFA]' },
            { label: 'Parados', value: plan.stale.length, color: plan.stale.length ? 'text-[#FBBF24]' : 'text-[#FAFAFA]' },
          ].map((stat) => (
            <div key={stat.label} className="rounded-lg border border-[#222226] bg-[#0E0E11] px-3 py-2.5">
              <p className={`font-tabular text-xl font-semibold ${stat.color}`}>{stat.value}</p>
              <p className="text-[11px] text-[#71717A]">{stat.label}</p>
            </div>
          ))}
        </div>

        {allClear && (
          <div className="flex flex-col items-center rounded-xl border border-dashed border-[#27272A] bg-[#0E0E11] px-6 py-12 text-center">
            <PartyPopper className="h-8 w-8 text-[#A3E635]" />
            <p className="mt-3 text-sm font-semibold text-[#FAFAFA]">Seu dia está limpo</p>
            <p className="mt-1 max-w-sm text-xs text-[#A1A1AA]">
              Sem atividades pendentes, negócios parados ou clientes sem próximo passo. Aproveite para prospectar
              novos contatos.
            </p>
          </div>
        )}

        {!allClear && plan.overdue.length === 0 && plan.dueToday.length === 0 && (
          <div className="flex items-center gap-2 rounded-lg border border-[#A3E635]/20 bg-[#A3E635]/5 px-4 py-3 text-xs text-[#BEF264]">
            <CalendarCheck className="h-4 w-4 shrink-0" />
            Nada atrasado e nada vencendo hoje. Veja o que vem pela frente.
          </div>
        )}

        {plan.overdue.length > 0 && (
          <SectionCard
            icon={<AlertTriangle className="h-4 w-4" />}
            title="Atrasadas"
            hint="passaram do prazo e continuam abertas"
            count={plan.overdue.length}
            tone="rose"
          >
            {renderActivitySection('overdue', plan.overdue, 'rose')}
          </SectionCard>
        )}

        {plan.dueToday.length > 0 && (
          <SectionCard
            icon={<CalendarCheck className="h-4 w-4" />}
            title="Para hoje"
            count={plan.dueToday.length}
            tone="lime"
          >
            {renderActivitySection('today', plan.dueToday, 'normal')}
          </SectionCard>
        )}

        {plan.upcoming.length > 0 && (
          <SectionCard
            icon={<CalendarClock className="h-4 w-4" />}
            title="Próximos 7 dias"
            count={plan.upcoming.length}
            tone="neutral"
          >
            {renderActivitySection('upcoming', plan.upcoming, 'normal')}
          </SectionCard>
        )}

        {plan.stale.length > 0 && (
          <SectionCard
            icon={<Hourglass className="h-4 w-4" />}
            title="Negócios parados"
            hint="sem contato há muito tempo e sem nada agendado"
            count={plan.stale.length}
            tone="amber"
          >
            {(expanded.stale ? plan.stale : plan.stale.slice(0, PREVIEW_LIMIT)).map(({ client, daysIdle }) =>
              renderClientRow(client, `parado há ${daysIdle} ${daysIdle === 1 ? 'dia' : 'dias'}`)
            )}
            <ShowMore total={plan.stale.length} expanded={!!expanded.stale} onToggle={() => toggleExpanded('stale')} />
          </SectionCard>
        )}

        {plan.noFollowUp.length > 0 && (
          <SectionCard
            icon={<PhoneOff className="h-4 w-4" />}
            title="Sem follow-up"
            hint="nenhuma atividade aberta"
            count={plan.noFollowUp.length}
            tone="neutral"
          >
            {(expanded.none ? plan.noFollowUp : plan.noFollowUp.slice(0, PREVIEW_LIMIT)).map((client) =>
              renderClientRow(client, client.nextStep || 'sem próximo passo')
            )}
            <ShowMore
              total={plan.noFollowUp.length}
              expanded={!!expanded.none}
              onToggle={() => toggleExpanded('none')}
            />
          </SectionCard>
        )}
      </div>
    </div>
  );
};
