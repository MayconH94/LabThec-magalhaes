import type { ClientCard, CrmActivity } from '../types/crm';
import { addDaysISO, daysBetween, isValidISODate } from './dates';

export const STALE_DAYS = 14;
const UPCOMING_DAYS = 7;

interface ClientHealth {
  lastTouch: string;
  daysIdle: number;
  isStale: boolean;
  hasOverdue: boolean;
  hasPending: boolean;
}

/** Calcula a saúde a partir das atividades que já são só deste cliente. */
function healthOf(client: ClientCard, own: CrmActivity[], today: string): ClientHealth {
  let lastTouch = '';
  const touch = (value: string) => {
    let date = (value ?? '').slice(0, 10);
    if (!isValidISODate(date)) return;
    if (date > today) date = today; // contato nunca fica no futuro
    if (date > lastTouch) lastTouch = date;
  };

  touch(client.createdAt);
  for (const note of client.notes ?? []) touch(note.createdAt);

  let hasOverdue = false;
  let hasPending = false;
  let hasFutureWork = false;
  for (const activity of own) {
    if (activity.completed) {
      touch(activity.dueDate);
      continue;
    }
    hasPending = true;
    if (activity.dueDate < today) hasOverdue = true;
    else hasFutureWork = true;
  }

  if (!lastTouch) lastTouch = today;
  const daysIdle = Math.max(0, daysBetween(lastTouch, today));
  const isStale = client.stageId !== 'fechado' && daysIdle >= STALE_DAYS && !hasFutureWork;

  return { lastTouch, daysIdle, isStale, hasOverdue, hasPending };
}

/**
 * `hasPending`: existe qualquer atividade não concluída (inclusive atrasada).
 * `activities` pode ser a lista completa; só as do cliente são consideradas.
 */
export function getClientHealth(
  client: ClientCard,
  activities: CrmActivity[],
  today: string
): ClientHealth {
  return healthOf(
    client,
    activities.filter((a) => a.clientId === client.id),
    today
  );
}

/**
 * Agenda do dia. Com `ownerId`, filtra atividades pelo dono da atividade e
 * clientes pelo dono do cliente (o histórico de contato considera todos).
 */
export function getDayPlan(
  clients: ClientCard[],
  activities: CrmActivity[],
  today: string,
  ownerId?: string
): {
  overdue: CrmActivity[];
  dueToday: CrmActivity[];
  upcoming: CrmActivity[];
  stale: { client: ClientCard; daysIdle: number }[];
  noFollowUp: ClientCard[];
} {
  const limit = addDaysISO(today, UPCOMING_DAYS);
  const byClient = new Map<string, CrmActivity[]>();
  const overdue: CrmActivity[] = [];
  const dueToday: CrmActivity[] = [];
  const upcoming: CrmActivity[] = [];

  for (const activity of activities) {
    const list = byClient.get(activity.clientId);
    if (list) list.push(activity);
    else byClient.set(activity.clientId, [activity]);

    if (activity.completed || (ownerId && activity.ownerId !== ownerId)) continue;
    if (activity.dueDate < today) overdue.push(activity);
    else if (activity.dueDate === today) dueToday.push(activity);
    else if (activity.dueDate <= limit) upcoming.push(activity);
  }

  const byDueDate = (a: CrmActivity, b: CrmActivity) => a.dueDate.localeCompare(b.dueDate);
  overdue.sort(byDueDate);
  upcoming.sort(byDueDate);

  const stale: { client: ClientCard; daysIdle: number }[] = [];
  const noFollowUp: ClientCard[] = [];
  for (const client of clients) {
    if (client.stageId === 'fechado' || (ownerId && client.ownerId !== ownerId)) continue;
    const health = healthOf(client, byClient.get(client.id) ?? [], today);
    if (health.isStale) stale.push({ client, daysIdle: health.daysIdle });
    if (!health.hasPending) noFollowUp.push(client);
  }
  stale.sort((a, b) => b.daysIdle - a.daysIdle);

  return { overdue, dueToday, upcoming, stale, noFollowUp };
}
