import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AdCampaign,
  AdChannel,
  ClientCard,
  CrmActivity,
  ProjectTraffic,
  StageId,
} from '../types/crm';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export async function fetchCrmDataFromSupabase(): Promise<{
  clients: ClientCard[] | null;
  activities: CrmActivity[] | null;
}> {
  if (!supabase) return { clients: null, activities: null };

  try {
    const [{ data: clientsRows, error: cErr }, { data: notesRows }, { data: actRows, error: aErr }] =
      await Promise.all([
        supabase.from('clients').select('*').order('created_at', { ascending: false }),
        supabase.from('client_notes').select('*').order('created_at', { ascending: false }),
        supabase.from('activities').select('*').order('due_date', { ascending: true }),
      ]);

    if (cErr || aErr) {
      return { clients: null, activities: null };
    }

    const notesByClient = new Map<string, ClientCard['notes']>();
    for (const n of notesRows ?? []) {
      const list = notesByClient.get(n.client_id) ?? [];
      list.push({
        id: n.id,
        authorId: n.author_id || 'owner-1',
        content: n.content,
        createdAt: String(n.created_at).slice(0, 16).replace('T', ' '),
      });
      notesByClient.set(n.client_id, list);
    }

    const clients: ClientCard[] = (clientsRows ?? []).map((r) => ({
      id: r.id,
      company: r.company,
      contactName: r.contact_name,
      contactRole: r.contact_role ?? '',
      email: r.email ?? '',
      phone: r.phone ?? '',
      segment: r.segment ?? 'B2B',
      value: Number(r.value) || 0,
      stageId: r.stage_id,
      priority: r.priority ?? 'media',
      ownerId: r.owner_id ?? 'owner-1',
      expectedClose: r.expected_close ?? '',
      nextStep: r.next_step ?? '',
      createdAt: String(r.created_at).slice(0, 10),
      notes: notesByClient.get(r.id) ?? [],
    }));

    const activities: CrmActivity[] = (actRows ?? []).map((a) => ({
      id: a.id,
      clientId: a.client_id,
      title: a.title,
      type: a.type,
      dueDate: a.due_date,
      ownerId: a.owner_id ?? 'owner-1',
      completed: Boolean(a.completed),
    }));

    return { clients, activities };
  } catch {
    return { clients: null, activities: null };
  }
}

export async function upsertClientInSupabase(client: ClientCard): Promise<void> {
  if (!supabase) return;
  await supabase.from('clients').upsert({
    id: client.id,
    company: client.company,
    contact_name: client.contactName,
    contact_role: client.contactRole,
    email: client.email,
    phone: client.phone,
    segment: client.segment,
    value: client.value,
    stage_id: client.stageId,
    priority: client.priority,
    owner_id: client.ownerId,
    expected_close: client.expectedClose || null,
    next_step: client.nextStep,
  });
}

export async function deleteClientInSupabase(clientId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('clients').delete().eq('id', clientId);
}

export async function insertNoteInSupabase(
  clientId: string,
  note: { id: string; authorId: string; content: string }
): Promise<void> {
  if (!supabase) return;
  await supabase.from('client_notes').insert({
    id: note.id,
    client_id: clientId,
    author_id: note.authorId,
    content: note.content,
  });
}

export async function upsertActivityInSupabase(activity: CrmActivity): Promise<void> {
  if (!supabase) return;
  await supabase.from('activities').upsert({
    id: activity.id,
    client_id: activity.clientId,
    title: activity.title,
    type: activity.type,
    due_date: activity.dueDate,
    owner_id: activity.ownerId,
    completed: activity.completed,
  });
}

export async function updateActivityCompletedInSupabase(
  activityId: string,
  completed: boolean
): Promise<void> {
  if (!supabase) return;
  await supabase.from('activities').update({ completed }).eq('id', activityId);
}

/** Move apenas a etapa do cliente (Kanban, tabela, undo e agente). */
export async function updateClientStageInSupabase(clientId: string, stageId: StageId): Promise<void> {
  if (!supabase) return;
  await supabase.from('clients').update({ stage_id: stageId }).eq('id', clientId);
}

/** Atualiza só os campos informados (ignora undefined), sem reenviar o cliente inteiro. */
export async function updateClientFieldsInSupabase(
  clientId: string,
  patch: Partial<Pick<ClientCard, 'value' | 'priority' | 'ownerId' | 'expectedClose' | 'nextStep' | 'email' | 'phone'>>
): Promise<void> {
  if (!supabase) return;
  const row: Record<string, unknown> = {};
  if (patch.value !== undefined) row.value = patch.value;
  if (patch.priority !== undefined) row.priority = patch.priority;
  if (patch.ownerId !== undefined) row.owner_id = patch.ownerId;
  if (patch.expectedClose !== undefined) row.expected_close = patch.expectedClose || null;
  if (patch.nextStep !== undefined) row.next_step = patch.nextStep;
  if (patch.email !== undefined) row.email = patch.email;
  if (patch.phone !== undefined) row.phone = patch.phone;
  if (Object.keys(row).length === 0) return;
  await supabase.from('clients').update(row).eq('id', clientId);
}

export async function fetchAdCampaignsFromSupabase(): Promise<AdCampaign[] | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('ad_campaigns')
      .select('*')
      .order('created_at', { ascending: false });
    if (error || !data) return null;

    return data.map((r) => ({
      id: r.id,
      name: r.name,
      channel: r.channel as AdChannel,
      project: r.project,
      status: r.status === 'pausada' ? 'pausada' : 'ativa',
      spend: Number(r.spend) || 0,
      clicks: Number(r.clicks) || 0,
      siteVisits: Number(r.site_visits) || 0,
      freeTrials: Number(r.free_trials) || 0,
      conversions: Number(r.conversions) || 0,
    }));
  } catch {
    return null;
  }
}

export async function upsertAdCampaignInSupabase(campaign: AdCampaign): Promise<void> {
  if (!supabase) return;
  await supabase.from('ad_campaigns').upsert({
    id: campaign.id,
    name: campaign.name,
    channel: campaign.channel,
    project: campaign.project,
    status: campaign.status,
    spend: campaign.spend,
    clicks: campaign.clicks,
    site_visits: campaign.siteVisits,
    free_trials: campaign.freeTrials,
    conversions: campaign.conversions ?? 0,
  });
}

export async function fetchProjectTrafficFromSupabase(): Promise<ProjectTraffic[] | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('project_traffic')
      .select('*')
      .order('name', { ascending: true });
    if (error || !data) return null;

    return data.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      siteVisits: Number(r.site_visits) || 0,
      previousVisits: Number(r.previous_visits) || 0,
      freeTrials: Number(r.free_trials) || 0,
      paidConversions: Number(r.paid_conversions) || 0,
      avgTimeOnPage: String(r.avg_time_on_page ?? '0m 00s'),
    }));
  } catch {
    return null;
  }
}

/** Registra o prospect no dedup do servidor (fire-and-forget; erro é ignorado). */
export function registerDedupInBackground(company: string, phone: string, clientId: string): void {
  fetch('/api/dedup/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ company, phone, clientId }),
  }).catch(() => {});
}
