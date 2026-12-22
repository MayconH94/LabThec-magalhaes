import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ProjectTraffic } from '../src/types/crm';

/**
 * Camada Supabase server-side do LabThec Magalhães.
 *
 * - Sem SUPABASE_URL/chave configurados: `getSupabaseServer()` devolve `null` e
 *   TODAS as funções abaixo funcionam 100% em memória (nada quebra).
 * - Com `SUPABASE_SERVICE_ROLE_KEY`: leitura/escrita completa (ignora RLS).
 * - Apenas com `VITE_SUPABASE_ANON_KEY`: o servidor só consegue INSERIR eventos em
 *   `tracking_events` (política anon). Dedup, leitura de funil e notas de WhatsApp
 *   ficam em memória, porque o RLS bloqueia anon.
 * - O cliente é criado de forma preguiçosa porque o `dotenv.config()` do server.ts
 *   roda depois dos imports (ESM).
 */

// ---------------------------------------------------------------------------
// Cliente Supabase
// ---------------------------------------------------------------------------

let cachedClient: SupabaseClient | null | undefined;
let cachedHasServiceRole = false;
const warned = new Set<string>();

function errText(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object' && 'message' in err) {
    return String((err as { message: unknown }).message);
  }
  return String(err);
}

function warnOnce(key: string, err: unknown): void {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`[supabaseServer] ${key}: ${errText(err)}`);
}

export function getSupabaseServer(): SupabaseClient | null {
  if (cachedClient !== undefined) return cachedClient;

  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY?.trim() || '';
  const key = serviceKey || anonKey;

  if (!url || !key) {
    cachedClient = null;
    cachedHasServiceRole = false;
    return null;
  }

  try {
    cachedClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    cachedHasServiceRole = Boolean(serviceKey);
    if (!cachedHasServiceRole) {
      console.warn(
        '[supabaseServer] SUPABASE_SERVICE_ROLE_KEY ausente: usando anon key. Só a gravação de eventos de /api/track é possível; dedup e WhatsApp usam memória.'
      );
    }
  } catch (err) {
    warnOnce('createClient', err);
    cachedClient = null;
    cachedHasServiceRole = false;
  }
  return cachedClient;
}

/** Cliente com permissão total (service role) ou null. */
function getFullAccessClient(): SupabaseClient | null {
  const sb = getSupabaseServer();
  return sb && cachedHasServiceRole ? sb : null;
}

export function getSupabaseServerMode(): 'service_role' | 'anon' | 'memory' {
  const sb = getSupabaseServer();
  if (!sb) return 'memory';
  return cachedHasServiceRole ? 'service_role' : 'anon';
}

async function fetchAllRows<T>(
  sb: SupabaseClient,
  table: string,
  columns: string,
  orderBy: string,
  maxRows = 20000
): Promise<T[]> {
  const pageSize = 1000;
  const rows: T[] = [];
  for (let from = 0; from < maxRows; from += pageSize) {
    const { data, error } = await sb
      .from(table)
      .select(columns)
      .order(orderBy, { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const page = (data ?? []) as unknown as T[];
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Normalização
// ---------------------------------------------------------------------------

/** Só dígitos; remove o DDI 55 quando o número tem 12+ dígitos (com DDI). */
export function normalizePhone(phone?: string): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length >= 12 && digits.startsWith('55')) return digits.slice(2);
  return digits;
}

/** Sem acentos, minúsculo, sem pontuação e com espaços colapsados. */
export function normalizeCompany(company?: string): string {
  return (company ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`´]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Comparação tolerante para respostas de WhatsApp (nono dígito presente/ausente). */
export function phonesMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  return (
    a.length >= 10 &&
    b.length >= 10 &&
    a.slice(0, 2) === b.slice(0, 2) &&
    a.slice(-8) === b.slice(-8)
  );
}

// ---------------------------------------------------------------------------
// Deduplicação de prospects (Frente C)
// ---------------------------------------------------------------------------

export interface DedupKeys {
  phones: Set<string>;
  companies: Set<string>;
}

const memoryDedup: DedupKeys = { phones: new Set(), companies: new Set() };
/** normalizedPhone -> cliente conhecido (alimentado por localClients/registro). */
const knownClientsByPhone = new Map<string, { id: string; company: string }>();

const REMOTE_DEDUP_TTL_MS = 15_000;
let remoteDedupCache: { at: number; keys: DedupKeys } | null = null;

async function loadRemoteDedupKeys(sb: SupabaseClient): Promise<DedupKeys | null> {
  if (remoteDedupCache && Date.now() - remoteDedupCache.at < REMOTE_DEDUP_TTL_MS) {
    return remoteDedupCache.keys;
  }
  try {
    const [clients, dedup] = await Promise.all([
      fetchAllRows<{ id: string; company: string | null; phone: string | null }>(
        sb,
        'clients',
        'id,company,phone',
        'id'
      ),
      fetchAllRows<{ normalized_phone: string | null; normalized_company: string | null }>(
        sb,
        'prospect_dedup',
        'normalized_phone,normalized_company',
        'id'
      ),
    ]);
    const keys: DedupKeys = { phones: new Set(), companies: new Set() };
    for (const c of clients) {
      const p = normalizePhone(c.phone ?? '');
      const n = normalizeCompany(c.company ?? '');
      if (p) {
        keys.phones.add(p);
        knownClientsByPhone.set(p, { id: c.id, company: c.company ?? '' });
      }
      if (n) keys.companies.add(n);
    }
    for (const d of dedup) {
      if (d.normalized_phone) keys.phones.add(d.normalized_phone);
      if (d.normalized_company) keys.companies.add(d.normalized_company);
    }
    remoteDedupCache = { at: Date.now(), keys };
    return keys;
  } catch (err) {
    warnOnce('getExistingDedupKeys', err);
    return null;
  }
}

/**
 * Une clientes locais (enviados pelo front) + clientes e prospect_dedup do Supabase
 * (se service role configurado) + cache em memória de prospects já registrados.
 */
export async function getExistingDedupKeys(
  localClients: Array<{ id?: string; company?: string; phone?: string }> = []
): Promise<DedupKeys> {
  const phones = new Set<string>(memoryDedup.phones);
  const companies = new Set<string>(memoryDedup.companies);

  for (const c of localClients ?? []) {
    const p = normalizePhone(c.phone);
    const n = normalizeCompany(c.company);
    if (p) {
      phones.add(p);
      if (c.id) knownClientsByPhone.set(p, { id: c.id, company: c.company ?? '' });
    }
    if (n) companies.add(n);
  }

  const sb = getFullAccessClient();
  if (sb) {
    const remote = await loadRemoteDedupKeys(sb);
    if (remote) {
      remote.phones.forEach((p) => phones.add(p));
      remote.companies.forEach((n) => companies.add(n));
    }
  }

  return { phones, companies };
}

/** Registra prospect na memória e em `prospect_dedup` (ignora conflitos). */
export async function registerDedupProspect(
  company: string,
  phone?: string,
  clientId?: string
): Promise<void> {
  const normalizedCompany = normalizeCompany(company);
  if (!normalizedCompany) return;
  const normalizedPhone = normalizePhone(phone);

  memoryDedup.companies.add(normalizedCompany);
  if (normalizedPhone) {
    memoryDedup.phones.add(normalizedPhone);
    if (clientId) {
      knownClientsByPhone.set(normalizedPhone, { id: clientId, company });
    }
  }
  remoteDedupCache = null;

  const sb = getFullAccessClient();
  if (!sb) return;

  const base = {
    normalized_company: normalizedCompany,
    normalized_phone: normalizedPhone || null,
    client_id: clientId ?? null,
    source: 'agent',
  };

  // Tentativas progressivas: telefone já registrado (23505) ou client_id inexistente (23503).
  const attempts: Array<Record<string, unknown>> = [
    base,
    { ...base, client_id: null },
    { ...base, client_id: null, normalized_phone: null },
  ];
  for (const row of attempts) {
    try {
      const { error } = await sb
        .from('prospect_dedup')
        .upsert(row, { onConflict: 'normalized_company', ignoreDuplicates: true });
      if (!error) return;
      const code = (error as { code?: string }).code;
      if (code !== '23505' && code !== '23503') {
        warnOnce('registerDedupProspect', error);
        return;
      }
    } catch (err) {
      warnOnce('registerDedupProspect', err);
      return;
    }
  }
}

// ---------------------------------------------------------------------------
// Telemetria de ADS (Frente B)
// ---------------------------------------------------------------------------

export type TrackingEventType = 'page_view' | 'free_trial_started' | 'paid_conversion';

export const TRACKING_EVENT_TYPES: readonly TrackingEventType[] = [
  'page_view',
  'free_trial_started',
  'paid_conversion',
];

export interface TrackingEventInput {
  projectSlug: string;
  projectName?: string;
  eventType: TrackingEventType;
  durationSeconds?: number | null;
  referrer?: string;
  sessionId?: string;
}

interface MemoryTrackingEvent {
  slug: string;
  name: string;
  type: TrackingEventType;
  durationSeconds: number | null;
  at: number;
}

export interface AggregatedProjectTraffic {
  source: 'supabase' | 'memory';
  hasRealEvents: boolean;
  hasRegisteredProjects: boolean;
  projects: ProjectTraffic[];
}

const DAY_MS = 86_400_000;
const WINDOW_MS = 30 * DAY_MS;
const MAX_MEMORY_EVENTS = 20_000;
const SNAPSHOT_THROTTLE_MS = 30_000;

const memoryEvents: MemoryTrackingEvent[] = [];
const memoryProjects = new Map<string, { id: string; name: string; slug: string }>();
const knownSlugs = new Set<string>();
const lastSnapshotAt = new Map<string, number>();

function cleanString(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function slugifyProject(value: unknown): string {
  return cleanString(value, 120)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function titleFromSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function extractDomainLabel(rawUrl: unknown): string {
  const cleaned = cleanString(rawUrl, 300);
  if (!cleaned) return '';
  try {
    const withProto = /^[a-z][a-z0-9+.-]*:\/\//i.test(cleaned)
      ? cleaned
      : `https://${cleaned}`;
    const host = new URL(withProto).hostname.replace(/^www\./i, '');
    const firstLabel = host.split('.')[0] ?? '';
    return slugifyProject(firstLabel || host);
  } catch {
    return slugifyProject(cleaned);
  }
}

export function deriveProjectIdentity(input: {
  name?: unknown;
  slug?: unknown;
  url?: unknown;
}): { ok: true; name: string; slug: string } | { ok: false; error: string } {
  const rawName = cleanString(input?.name, 120);
  const rawSlug = cleanString(input?.slug, 120);
  const urlLabel = extractDomainLabel(input?.url);

  const slug = slugifyProject(rawSlug || rawName || urlLabel);
  if (!slug) {
    return {
      ok: false,
      error: 'Informe o nome ou a URL válida do site (ex.: https://www.belacore.com.br/).',
    };
  }
  const name = rawName || titleFromSlug(slug);
  return { ok: true, name, slug };
}

/** Cadastra ou atualiza um site monitorado em project_traffic (Supabase + fallback em memória). */
export async function registerTrackedProject(input: {
  name?: unknown;
  slug?: unknown;
  url?: unknown;
}): Promise<
  | { ok: true; project: ProjectTraffic; stored: 'supabase' | 'memory' }
  | { ok: false; error: string }
> {
  const derived = deriveProjectIdentity(input);
  if (!derived.ok) return derived;

  const { name, slug } = derived;
  const id = `proj-${slug}`;
  memoryProjects.set(slug, { id, name, slug });

  const sb = getFullAccessClient();
  let stored: 'supabase' | 'memory' = 'memory';
  let agg: SlugAggregate = {
    siteVisits: 0,
    previousVisits: 0,
    freeTrials: 0,
    paidConversions: 0,
    avgTimeOnPage: '0m 00s',
  };

  if (sb) {
    try {
      const { error } = await sb
        .from('project_traffic')
        .upsert({ id, name, slug }, { onConflict: 'slug' });
      if (error) {
        warnOnce('project_traffic.registerProject', error);
      } else {
        stored = 'supabase';
        knownSlugs.add(slug);
        agg = await computeSlugAggregate(sb, slug);
        await writeSnapshot(sb, { id, name, slug }, agg);
      }
    } catch (err) {
      warnOnce('project_traffic.registerProject', err);
    }
  }

  return {
    ok: true,
    stored,
    project: {
      id,
      name,
      slug,
      ...agg,
    },
  };
}

/** Remove um site cadastrado de project_traffic (e do registro em memória). */
export async function deleteTrackedProject(
  rawSlug: unknown
): Promise<{ ok: true; slug: string } | { ok: false; error: string }> {
  const slug = slugifyProject(rawSlug);
  if (!slug) {
    return { ok: false, error: 'Slug do site inválido.' };
  }

  memoryProjects.delete(slug);
  knownSlugs.delete(slug);
  lastSnapshotAt.delete(slug);

  const sb = getFullAccessClient();
  if (sb) {
    try {
      const { error } = await sb.from('project_traffic').delete().eq('slug', slug);
      if (error) warnOnce('project_traffic.deleteProject', error);
    } catch (err) {
      warnOnce('project_traffic.deleteProject', err);
    }
  }

  return { ok: true, slug };
}

/** Valida o corpo do POST /api/track (aceita camelCase e snake_case). */
export function parseTrackingInput(
  body: unknown
): { ok: true; value: TrackingEventInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Corpo inválido: envie um JSON.' };
  }
  const b = body as Record<string, unknown>;

  const rawSlug = b.projectSlug ?? b.project_slug;
  if (typeof rawSlug !== 'string' || !rawSlug.trim()) {
    return { ok: false, error: 'projectSlug é obrigatório (string não vazia).' };
  }
  const projectSlug = slugifyProject(rawSlug);
  if (!projectSlug) {
    return { ok: false, error: 'projectSlug inválido.' };
  }

  const eventType = b.eventType ?? b.event_type;
  if (
    typeof eventType !== 'string' ||
    !TRACKING_EVENT_TYPES.includes(eventType as TrackingEventType)
  ) {
    return {
      ok: false,
      error: "eventType inválido. Use 'page_view', 'free_trial_started' ou 'paid_conversion'.",
    };
  }

  const rawDuration = b.durationSeconds ?? b.duration_seconds;
  let durationSeconds: number | null = null;
  if (rawDuration !== undefined && rawDuration !== null && rawDuration !== '') {
    const n = Number(rawDuration);
    if (Number.isFinite(n) && n >= 0) {
      durationSeconds = Math.min(86_400, Math.round(n));
    }
  }

  return {
    ok: true,
    value: {
      projectSlug,
      projectName: cleanString(b.projectName ?? b.project_name, 120),
      eventType: eventType as TrackingEventType,
      durationSeconds,
      referrer: cleanString(b.referrer, 300),
      sessionId: cleanString(b.sessionId ?? b.session_id, 100),
    },
  };
}

function formatAvgTime(avgSeconds: number): string {
  const total = Math.max(0, Math.round(avgSeconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

interface SlugAggregate {
  siteVisits: number;
  previousVisits: number;
  freeTrials: number;
  paidConversions: number;
  avgTimeOnPage: string;
}

async function countEvents(
  sb: SupabaseClient,
  slug: string,
  type: TrackingEventType,
  fromIso: string,
  toIso?: string
): Promise<number> {
  let q = sb
    .from('tracking_events')
    .select('id', { count: 'exact', head: true })
    .eq('project_slug', slug)
    .eq('event_type', type)
    .gte('created_at', fromIso);
  if (toIso) q = q.lt('created_at', toIso);
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

async function computeSlugAggregate(sb: SupabaseClient, slug: string): Promise<SlugAggregate> {
  const now = Date.now();
  const since30 = new Date(now - WINDOW_MS).toISOString();
  const since60 = new Date(now - 2 * WINDOW_MS).toISOString();

  const [siteVisits, previousVisits, freeTrials, paidConversions, durations] =
    await Promise.all([
      countEvents(sb, slug, 'page_view', since30),
      countEvents(sb, slug, 'page_view', since60, since30),
      countEvents(sb, slug, 'free_trial_started', since30),
      countEvents(sb, slug, 'paid_conversion', since30),
      sb
        .from('tracking_events')
        .select('duration_seconds')
        .eq('project_slug', slug)
        .eq('event_type', 'page_view')
        .not('duration_seconds', 'is', null)
        .gte('created_at', since30)
        .order('created_at', { ascending: false })
        .limit(1000),
    ]);
  if (durations.error) throw durations.error;

  const values = ((durations.data ?? []) as Array<{ duration_seconds: number | null }>)
    .map((d) => d.duration_seconds)
    .filter((d): d is number => typeof d === 'number');
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;

  return {
    siteVisits,
    previousVisits,
    freeTrials,
    paidConversions,
    avgTimeOnPage: values.length ? formatAvgTime(avg) : '0m 00s',
  };
}

const registering = new Map<string, Promise<void>>();

function ensureProjectRegistered(
  sb: SupabaseClient,
  slug: string,
  name: string
): Promise<void> {
  if (knownSlugs.has(slug)) return Promise.resolve();
  const inFlight = registering.get(slug);
  if (inFlight) return inFlight;

  // O primeiro evento (que costuma trazer projectName) define o nome do projeto.
  const job = (async () => {
    const { error } = await sb.from('project_traffic').upsert(
      { id: `proj-${slug}`, name: name || titleFromSlug(slug), slug },
      { onConflict: 'slug', ignoreDuplicates: true }
    );
    if (error) warnOnce('project_traffic.register', error);
    else knownSlugs.add(slug);
  })().finally(() => registering.delete(slug));
  registering.set(slug, job);
  return job;
}

async function writeSnapshot(
  sb: SupabaseClient,
  row: { id: string; name?: string; slug: string },
  agg: SlugAggregate
): Promise<void> {
  const metrics = {
    site_visits: agg.siteVisits,
    previous_visits: agg.previousVisits,
    free_trials: agg.freeTrials,
    paid_conversions: agg.paidConversions,
    avg_time_on_page: agg.avgTimeOnPage,
    updated_at: new Date().toISOString(),
  };

  // Sem `name`, usa UPDATE para preservar o nome já cadastrado sem violar NOT NULL no INSERT do upsert.
  const { error } = row.name
    ? await sb
        .from('project_traffic')
        .upsert({ id: row.id, name: row.name, slug: row.slug, ...metrics }, { onConflict: 'slug' })
    : await sb.from('project_traffic').update(metrics).eq('slug', row.slug);

  if (error) warnOnce('project_traffic.snapshot', error);
}

async function refreshProjectSnapshot(
  sb: SupabaseClient,
  slug: string,
  force: boolean
): Promise<void> {
  const last = lastSnapshotAt.get(slug) ?? 0;
  if (!force && Date.now() - last < SNAPSHOT_THROTTLE_MS) return;
  lastSnapshotAt.set(slug, Date.now());
  const agg = await computeSlugAggregate(sb, slug);
  await writeSnapshot(sb, { id: `proj-${slug}`, slug }, agg);
}

/** Grava o evento (Supabase quando possível, memória como fallback). */
export async function recordTrackingEvent(
  input: TrackingEventInput
): Promise<{ stored: 'supabase' | 'memory' }> {
  const slug = slugifyProject(input.projectSlug);
  const name = cleanString(input.projectName, 120);
  const duration =
    typeof input.durationSeconds === 'number' && Number.isFinite(input.durationSeconds)
      ? Math.max(0, Math.round(input.durationSeconds))
      : null;

  let storedRemotely = false;
  const sb = getSupabaseServer();
  if (sb) {
    try {
      const { error } = await sb.from('tracking_events').insert({
        project_slug: slug,
        project_name: name,
        event_type: input.eventType,
        duration_seconds: duration,
        referrer: cleanString(input.referrer, 300),
        session_id: cleanString(input.sessionId, 100),
      });
      if (error) warnOnce('tracking_events.insert', error);
      else storedRemotely = true;
    } catch (err) {
      warnOnce('tracking_events.insert', err);
    }
  }

  // Memória: fallback quando o Supabase falha/ausente, e também no modo anon
  // (anon não consegue LER depois, então a agregação usa a memória).
  if (!storedRemotely || !cachedHasServiceRole) {
    memoryEvents.push({
      slug,
      name,
      type: input.eventType,
      durationSeconds: duration,
      at: Date.now(),
    });
    if (memoryEvents.length > MAX_MEMORY_EVENTS) {
      memoryEvents.splice(0, memoryEvents.length - MAX_MEMORY_EVENTS);
    }
  }

  const full = getFullAccessClient();
  if (full && storedRemotely) {
    // Atualiza o snapshot em project_traffic sem atrasar a resposta do /api/track.
    void (async () => {
      try {
        await ensureProjectRegistered(full, slug, name);
        await refreshProjectSnapshot(full, slug, input.eventType !== 'page_view');
      } catch (err) {
        warnOnce('project_traffic.refresh', err);
      }
    })();
  }

  return { stored: storedRemotely ? 'supabase' : 'memory' };
}

function aggregateFromMemory(): AggregatedProjectTraffic {
  const now = Date.now();
  const since30 = now - WINDOW_MS;
  const since60 = now - 2 * WINDOW_MS;

  const bySlug = new Map<string, MemoryTrackingEvent[]>();
  for (const ev of memoryEvents) {
    const list = bySlug.get(ev.slug) ?? [];
    list.push(ev);
    bySlug.set(ev.slug, list);
  }

  const allSlugs = new Set<string>([...memoryProjects.keys(), ...bySlug.keys()]);
  const projects: ProjectTraffic[] = [];
  for (const slug of allSlugs) {
    const events = bySlug.get(slug) ?? [];
    const registered = memoryProjects.get(slug);
    const current = events.filter((e) => e.at >= since30);
    const durations = current
      .filter((e) => e.type === 'page_view' && e.durationSeconds !== null)
      .map((e) => e.durationSeconds as number);
    const lastName = [...events].reverse().find((e) => e.name)?.name;
    projects.push({
      id: registered?.id ?? `proj-${slug}`,
      name: registered?.name || lastName || titleFromSlug(slug),
      slug,
      siteVisits: current.filter((e) => e.type === 'page_view').length,
      previousVisits: events.filter(
        (e) => e.type === 'page_view' && e.at >= since60 && e.at < since30
      ).length,
      freeTrials: current.filter((e) => e.type === 'free_trial_started').length,
      paidConversions: current.filter((e) => e.type === 'paid_conversion').length,
      avgTimeOnPage: durations.length
        ? formatAvgTime(durations.reduce((a, b) => a + b, 0) / durations.length)
        : '0m 00s',
    });
  }
  projects.sort((a, b) => b.siteVisits - a.siteVisits || a.name.localeCompare(b.name));
  return {
    source: 'memory',
    hasRealEvents: memoryEvents.length > 0,
    hasRegisteredProjects: projects.length > 0,
    projects,
  };
}

async function aggregateFromSupabase(sb: SupabaseClient): Promise<AggregatedProjectTraffic> {
  const since60 = new Date(Date.now() - 2 * WINDOW_MS).toISOString();
  const [registry, recentEvents] = await Promise.all([
    sb.from('project_traffic').select('id,name,slug'),
    sb
      .from('tracking_events')
      .select('project_slug,project_name')
      .gte('created_at', since60)
      .order('created_at', { ascending: false })
      .limit(2000),
  ]);
  if (registry.error) throw registry.error;
  if (recentEvents.error) throw recentEvents.error;

  const rows = [...((registry.data ?? []) as Array<{ id: string; name: string; slug: string }>)];
  const existingSlugs = new Set(rows.map((r) => r.slug));

  // Descobre automaticamente sites que gravaram direto em tracking_events (ex.: script no site público).
  const discovered = new Map<string, string>();
  for (const ev of (recentEvents.data ?? []) as Array<{
    project_slug: string | null;
    project_name: string | null;
  }>) {
    const slug = slugifyProject(ev.project_slug);
    if (!slug || existingSlugs.has(slug)) continue;
    const evName = cleanString(ev.project_name, 120);
    if (!discovered.has(slug) || (!discovered.get(slug) && evName)) {
      discovered.set(slug, evName);
    }
  }

  if (discovered.size > 0) {
    await Promise.all(
      [...discovered.entries()].map(async ([slug, evName]) => {
        const displayName = evName || titleFromSlug(slug);
        await ensureProjectRegistered(sb, slug, displayName);
        rows.push({ id: `proj-${slug}`, name: displayName, slug });
      })
    );
  }

  const aggregates = await Promise.all(rows.map((r) => computeSlugAggregate(sb, r.slug)));

  const projects: ProjectTraffic[] = rows.map((r, i) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    ...aggregates[i],
  }));
  projects.sort((a, b) => b.siteVisits - a.siteVisits || a.name.localeCompare(b.name));

  // Persiste o snapshot em project_traffic (no máximo 1x por janela de throttle).
  const now = Date.now();
  rows.forEach((r, i) => {
    if (now - (lastSnapshotAt.get(r.slug) ?? 0) >= SNAPSHOT_THROTTLE_MS) {
      lastSnapshotAt.set(r.slug, now);
      void writeSnapshot(sb, r, aggregates[i]);
    }
  });

  const hasRecent = (recentEvents.data ?? []).length > 0;
  let hasRealEvents = hasRecent;
  if (!hasRealEvents) {
    const anyEvent = await sb.from('tracking_events').select('id').limit(1);
    if (!anyEvent.error) hasRealEvents = (anyEvent.data ?? []).length > 0;
  }

  return {
    source: 'supabase',
    hasRealEvents,
    hasRegisteredProjects: projects.length > 0,
    projects,
  };
}

export async function getAggregatedProjectTraffic(): Promise<AggregatedProjectTraffic> {
  const sb = getFullAccessClient();
  if (sb) {
    try {
      return await aggregateFromSupabase(sb);
    } catch (err) {
      warnOnce('getAggregatedProjectTraffic', err);
    }
  }
  return aggregateFromMemory();
}

// ---------------------------------------------------------------------------
// Webhook WhatsApp: respostas de leads (Frente C)
// ---------------------------------------------------------------------------

export interface WhatsAppUpdate {
  id: string;
  phone: string;
  normalizedPhone: string;
  message: string;
  senderName: string;
  matchedClientId: string | null;
  movedToQualificacao: boolean;
  receivedAt: string;
  /** Texto da nota registrada (o front em modo local deve gravar a mesma nota). */
  noteContent: string;
  /** true quando a nota/etapa foram gravadas no Supabase. */
  persisted: boolean;
}

const MAX_WHATSAPP_EVENTS = 200;
const MAX_SEEN_MESSAGE_IDS = 5000;
const whatsappUpdates: WhatsAppUpdate[] = [];
const seenMessageIds = new Set<string>();

async function findClientBySupabase(
  sb: SupabaseClient,
  normalizedPhone: string
): Promise<{ id: string; stageId: string; ownerId: string } | null> {
  const rows = await fetchAllRows<{
    id: string;
    phone: string | null;
    stage_id: string;
    owner_id: string | null;
  }>(sb, 'clients', 'id,phone,stage_id,owner_id', 'id');

  let loose: { id: string; stageId: string; ownerId: string } | null = null;
  for (const r of rows) {
    const p = normalizePhone(r.phone ?? '');
    if (!p) continue;
    const hit = { id: r.id, stageId: r.stage_id, ownerId: r.owner_id || 'owner-1' };
    if (p === normalizedPhone) return hit;
    if (!loose && phonesMatch(p, normalizedPhone)) loose = hit;
  }
  return loose;
}

function findClientInMemory(normalizedPhone: string): string | null {
  const exact = knownClientsByPhone.get(normalizedPhone);
  if (exact) return exact.id;
  for (const [p, c] of knownClientsByPhone) {
    if (phonesMatch(p, normalizedPhone)) return c.id;
  }
  return null;
}

/**
 * Registra a resposta de um lead: acha o cliente pelo telefone, grava a nota
 * "[WhatsApp Lead] ..." e move prospeccao -> qualificacao. Sempre enfileira o
 * evento para o front sincronizar (modo local). Retorna null se ignorada
 * (telefone/mensagem vazios ou mensagem já processada).
 */
export async function processInboundWhatsAppReply(input: {
  phone: string;
  message: string;
  senderName?: string;
  messageId?: string;
}): Promise<WhatsAppUpdate | null> {
  const normalizedPhone = normalizePhone(input.phone);
  const message = cleanString(input.message, 2000);
  if (!normalizedPhone || !message) return null;

  if (input.messageId) {
    if (seenMessageIds.has(input.messageId)) return null;
    seenMessageIds.add(input.messageId);
    if (seenMessageIds.size > MAX_SEEN_MESSAGE_IDS) {
      const oldest = seenMessageIds.values().next().value;
      if (oldest !== undefined) seenMessageIds.delete(oldest);
    }
  }

  const noteContent = `[WhatsApp Lead] ${message}`;
  const receivedAt = new Date().toISOString();
  let matchedClientId: string | null = null;
  let movedToQualificacao = false;
  let persisted = false;

  const sb = getFullAccessClient();
  if (sb) {
    try {
      const client = await findClientBySupabase(sb, normalizedPhone);
      if (client) {
        matchedClientId = client.id;
        const noteId = `note-wa-${Date.now().toString(36)}-${Math.random()
          .toString(36)
          .slice(2, 7)}`;
        const noteRes = await sb.from('client_notes').insert({
          id: noteId,
          client_id: client.id,
          author_id: client.ownerId,
          content: noteContent,
        });
        if (noteRes.error) {
          warnOnce('whatsapp.note', noteRes.error);
        } else {
          persisted = true;
        }

        if (client.stageId === 'prospeccao') {
          const stageRes = await sb
            .from('clients')
            .update({ stage_id: 'qualificacao' })
            .eq('id', client.id);
          if (stageRes.error) warnOnce('whatsapp.stage', stageRes.error);
          else movedToQualificacao = true;
        }
      }
    } catch (err) {
      warnOnce('processInboundWhatsAppReply', err);
    }
  }

  if (!matchedClientId) matchedClientId = findClientInMemory(normalizedPhone);

  const update: WhatsAppUpdate = {
    id: `wa-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    phone: input.phone,
    normalizedPhone,
    message,
    senderName: cleanString(input.senderName, 120),
    matchedClientId,
    movedToQualificacao,
    receivedAt,
    noteContent,
    persisted,
  };

  whatsappUpdates.push(update);
  if (whatsappUpdates.length > MAX_WHATSAPP_EVENTS) {
    whatsappUpdates.splice(0, whatsappUpdates.length - MAX_WHATSAPP_EVENTS);
  }
  return update;
}

export function getRecentWhatsAppUpdates(sinceIso?: string): WhatsAppUpdate[] {
  const since = sinceIso ? Date.parse(sinceIso) : NaN;
  if (Number.isNaN(since)) return [...whatsappUpdates];
  return whatsappUpdates.filter((u) => Date.parse(u.receivedAt) > since);
}
