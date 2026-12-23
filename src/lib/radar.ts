import type { ClientCard, CrmActivity } from '../types/crm';
import { canonicalPhone } from './whatsapp';

/** Marca que o Radar grava no início da nota de cada lead (sem mudar o esquema do banco). */
export const RADAR_TAG = '[Radar]';
const LEAD_REPLY_TAG = '[WhatsApp Lead]';
const WHATSAPP_OPENED_TEXT = 'WhatsApp aberto com a mensagem:';
const SEP = ' · ';
const EMPTY = '—';

/** Resultado de um comércio vindo de POST /api/prospects/search. */
export interface RadarProspect {
  company: string;
  phone: string;
  address: string;
  neighborhood: string;
  segment: string;
  rating: number | null;
  reviews: number;
  website: string | null;
}

export interface RadarQuota {
  used: number;
  limit: number;
  remaining: number;
  windowDays: number;
  blocked?: boolean;
}

export type RadarStatus = 'Novo' | 'Na Fila' | 'Enviado' | 'Respondeu';

export interface RadarNoteInfo {
  /** `true` quando a nota diz "Sem site". */
  noSite: boolean;
  site: string | null;
  rating: number | null;
  neighborhood: string;
  address: string;
  createdAt: string;
}

export interface RadarLead {
  client: ClientCard;
  info: RadarNoteInfo;
  status: RadarStatus;
}

const clean = (value: unknown): string =>
  String(value ?? '')
    .replace(/\s*·\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();

function compactSite(url: string): string {
  const host = url
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/+$/, '');
  return host.length > 60 ? `${host.slice(0, 59)}…` : host;
}

/** "[Radar] Sem site (ou site) · nota e avaliações · bairro · endereço". Campo vazio vira "—". */
export function buildRadarNote(p: RadarProspect): string {
  const site = clean(p.website) ? `Site: ${compactSite(clean(p.website))}` : 'Sem site';
  const hasRating = typeof p.rating === 'number' && Number.isFinite(p.rating);
  const reviews = Number.isFinite(p.reviews) && p.reviews > 0 ? Math.round(p.reviews) : 0;
  const rating = hasRating
    ? `nota ${(p.rating as number).toFixed(1)}${
        reviews > 0 ? ` (${reviews} ${reviews === 1 ? 'avaliação' : 'avaliações'})` : ''
      }`
    : 'sem avaliações';
  return [
    `${RADAR_TAG} ${site}`,
    rating,
    clean(p.neighborhood) || EMPTY,
    clean(p.address) || EMPTY,
  ].join(SEP);
}

/** Lê de volta a nota gravada por `buildRadarNote`. `null` se não for uma nota do Radar. */
export function parseRadarNote(content: string, createdAt = ''): RadarNoteInfo | null {
  const text = (content ?? '').trim();
  if (!text.startsWith(RADAR_TAG)) return null;
  const parts = text.slice(RADAR_TAG.length).split(SEP).map((s) => s.trim());
  const siteText = parts[0] ?? '';
  const ratingMatch = /nota\s+(\d+(?:[.,]\d+)?)/i.exec(parts[1] ?? '');
  const orEmpty = (s: string | undefined) => (!s || s === EMPTY ? '' : s);
  const siteMatch = /^site:\s*(.+)$/i.exec(siteText);
  return {
    noSite: /^sem site/i.test(siteText),
    site: siteMatch ? siteMatch[1] : null,
    rating: ratingMatch ? Number(ratingMatch[1].replace(',', '.')) : null,
    neighborhood: orEmpty(parts[2]),
    address: orEmpty(parts.slice(3).join(SEP)),
    createdAt,
  };
}

/** Nota mais recente do Radar do cliente (as notas ficam da mais nova para a mais antiga). */
export function getRadarInfo(client: ClientCard): RadarNoteInfo | null {
  for (const note of client.notes) {
    const info = parseRadarNote(note.content, note.createdAt);
    if (info) return info;
  }
  return null;
}

/**
 * Clientes com nota do Radar, do mais novo para o mais antigo.
 * Status: Respondeu > Enviado > Na Fila (atividade pendente) > Novo.
 */
export function getRadarLeads(clients: ClientCard[], activities: CrmActivity[]): RadarLead[] {
  const pending = new Set(activities.filter((a) => !a.completed).map((a) => a.clientId));
  const leads: Array<RadarLead & { order: number }> = [];
  clients.forEach((client, order) => {
    const info = getRadarInfo(client);
    if (!info) return;
    const status: RadarStatus = client.notes.some((n) => n.content.includes(LEAD_REPLY_TAG))
      ? 'Respondeu'
      : client.notes.some((n) => n.content.includes(WHATSAPP_OPENED_TEXT))
        ? 'Enviado'
        : pending.has(client.id)
          ? 'Na Fila'
          : 'Novo';
    leads.push({ client, info, status, order });
  });
  // empate (mesmo minuto): a lista de clientes já vem com os mais novos primeiro
  leads.sort((a, b) => b.info.createdAt.localeCompare(a.info.createdAt) || a.order - b.order);
  return leads.map(({ client, info, status }) => ({ client, info, status }));
}

const companyKey = (name: string): string =>
  (name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const phoneKey = (phone: string): string => {
  const d = canonicalPhone(phone);
  return d.length >= 8 ? d : '';
};

/**
 * Separa o que é novo do que já está no funil (mesmo telefone OU mesmo nome de empresa)
 * e remove repetidos dentro do próprio lote. `existing` conta tudo que foi descartado.
 */
export function splitNewProspects(
  prospects: RadarProspect[],
  clients: ClientCard[]
): { fresh: RadarProspect[]; existing: number } {
  const companies = new Set<string>();
  const phones = new Set<string>();
  for (const c of clients) {
    const ck = companyKey(c.company);
    const pk = phoneKey(c.phone);
    if (ck) companies.add(ck);
    if (pk) phones.add(pk);
  }
  const fresh: RadarProspect[] = [];
  let existing = 0;
  for (const p of prospects) {
    const ck = companyKey(p.company);
    if (!ck) continue; // sem nome não dá para criar um cliente
    const pk = phoneKey(p.phone);
    if (companies.has(ck) || (pk && phones.has(pk))) {
      existing++;
      continue;
    }
    companies.add(ck);
    if (pk) phones.add(pk);
    fresh.push(p);
  }
  return { fresh, existing };
}
