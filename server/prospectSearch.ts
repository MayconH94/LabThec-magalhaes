/**
 * Busca direta de prospects (tela "Radar de Leads"), sem passar pelo chat.
 * Usa a mesma busca e a mesma trava de cota da ferramenta do agente.
 * Não registra dedup: o front chama /api/dedup/register ao criar o card.
 */
import { searchProspectsWithoutWebsite } from './agent';
import { getOutscraperQuotaStatus, getQuotaConfig } from './outscraperQuota';
import { getExistingDedupKeys } from './supabaseServer';

const MAX_TEXT = 80;
const MAX_LIMIT = 10;

export interface ProspectSearchInput {
  segment: string;
  city: string;
  limit: number;
  onlyWithoutSite: boolean;
  requirePhone: boolean;
  clients: Array<{ company?: string; phone?: string }>;
}

export function parseProspectSearchInput(
  body: unknown
): { ok: true; value: ProspectSearchInput } | { ok: false; error: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

  const segment = text(b.segment);
  const city = text(b.city);
  if (!segment) return { ok: false, error: 'Informe o nicho ou a palavra-chave.' };
  if (!city) return { ok: false, error: 'Informe a cidade ou região.' };
  if (segment.length > MAX_TEXT || city.length > MAX_TEXT) {
    return { ok: false, error: `Nicho e cidade aceitam até ${MAX_TEXT} caracteres.` };
  }

  const rawLimit = Math.floor(Number(b.limit ?? MAX_LIMIT));
  const limit = Number.isFinite(rawLimit)
    ? Math.min(MAX_LIMIT, Math.max(1, rawLimit))
    : MAX_LIMIT;

  const clients = (Array.isArray(b.clients) ? b.clients : [])
    .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object')
    .map((c) => ({ company: text(c.company), phone: text(c.phone) }));

  return {
    ok: true,
    value: {
      segment,
      city,
      limit,
      onlyWithoutSite: b.onlyWithoutSite !== false,
      requirePhone: b.requirePhone !== false,
      clients,
    },
  };
}

export async function runProspectSearch(
  input: ProspectSearchInput
): Promise<Record<string, unknown>> {
  const dedup = await getExistingDedupKeys(input.clients);
  return searchProspectsWithoutWebsite(input.segment, input.city, input.limit, dedup, {
    details: true,
    onlyWithoutSite: input.onlyWithoutSite,
    requirePhone: input.requirePhone,
  });
}

export function getProspectQuota() {
  const usesOutscraper = !!(process.env.OUTSCRAPER_API_KEY ?? '').replace(/["'\s]/g, '');
  return {
    ok: true,
    provider: usesOutscraper ? ('outscraper' as const) : ('outro' as const),
    quota: usesOutscraper ? getOutscraperQuotaStatus() : null,
    maxPerSearch: getQuotaConfig().maxPerSearch,
  };
}
