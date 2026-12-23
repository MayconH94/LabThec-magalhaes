import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  LoaderCircle,
  MapPin,
  Radar,
  Search,
  Sparkles,
  Star,
  Store,
} from 'lucide-react';
import type { ClientCard, CrmActivity } from '../types/crm';
import {
  getRadarLeads,
  type RadarLead,
  type RadarProspect,
  type RadarQuota,
  type RadarStatus,
} from '../lib/radar';

interface RadarViewProps {
  clients: ClientCard[];
  activities: CrmActivity[];
  /** Cria os leads no funil (sem repetir). Devolve quantos entraram e quantos já existiam. */
  onAddProspects: (prospects: RadarProspect[]) => { created: number; existing: number };
  onReview: (client: ClientCard) => void;
}

type SearchState =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | { phase: 'done'; created: number; existing: number; found: number }
  | { phase: 'error'; message: string };

interface QuotaState {
  loaded: boolean;
  provider: string;
  quota: RadarQuota | null;
}

const SEARCH_LIMIT = 10;
const SEARCH_TIMEOUT_MS = 120_000;
const VISIBLE_LEADS = 5;

const STATUS_STYLES: Record<RadarStatus, string> = {
  Novo: 'border-[#3F3F46] bg-[#18181B] text-[#E4E4E7]',
  'Na Fila': 'border-[#FBBF24]/40 bg-[#FBBF24]/10 text-[#FBBF24]',
  Enviado: 'border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8]',
  Respondeu: 'border-[#A3E635]/40 bg-[#A3E635]/10 text-[#BEF264]',
};

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function readQuota(raw: unknown): RadarQuota | null {
  if (!raw || typeof raw !== 'object') return null;
  const q = raw as Record<string, unknown>;
  if (!isNumber(q.used) || !isNumber(q.limit) || !isNumber(q.remaining)) return null;
  return {
    used: q.used,
    limit: q.limit,
    remaining: q.remaining,
    windowDays: isNumber(q.windowDays) ? q.windowDays : 30,
    blocked: q.blocked === true,
  };
}

function readProspects(raw: unknown): RadarProspect[] {
  if (!Array.isArray(raw)) return [];
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const out: RadarProspect[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    const company = text(p.company);
    if (!company) continue;
    out.push({
      company,
      phone: text(p.phone),
      address: text(p.address),
      neighborhood: text(p.neighborhood),
      segment: text(p.segment),
      rating: isNumber(p.rating) ? p.rating : null,
      reviews: isNumber(p.reviews) ? p.reviews : 0,
      website: text(p.website) || null,
    });
  }
  return out;
}

const Toggle: React.FC<{
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}> = ({ checked, onChange, label, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className="group inline-flex select-none items-center gap-2.5 rounded-md text-left text-[13px] text-[#E4E4E7] disabled:opacity-60"
  >
    <span
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
        checked ? 'bg-[#A3E635]' : 'bg-[#3F3F46]'
      }`}
    >
      <span
        className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full transition-transform ${
          checked ? 'translate-x-4 bg-[#09090B]' : 'translate-x-0 bg-[#E4E4E7]'
        }`}
      />
    </span>
    <span>{label}</span>
  </button>
);

function QuotaChip({ state }: { state: QuotaState }) {
  const base =
    'inline-flex max-w-full select-none items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs';
  if (!state.loaded) {
    return (
      <span className={`${base} border-[#27272A] bg-[#141417] text-[#71717A]`}>
        <Sparkles className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">Verificando cota…</span>
      </span>
    );
  }
  const q = state.quota;
  if (state.provider === 'outscraper' && q) {
    const exhausted = q.blocked === true || q.remaining <= 0;
    const low = !exhausted && q.limit > 0 && q.remaining / q.limit <= 0.1;
    const tone = exhausted
      ? 'border-[#FB7185]/40 bg-[#FB7185]/10 text-[#FDA4AF]'
      : low
        ? 'border-[#FBBF24]/40 bg-[#FBBF24]/10 text-[#FBBF24]'
        : 'border-[#27272A] bg-[#141417] text-[#A1A1AA]';
    return (
      <span
        className={`${base} ${tone}`}
        title={`${q.used} usadas nos últimos ${q.windowDays} dias`}
      >
        <Sparkles className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">
          {exhausted
            ? 'Outscraper: cota esgotada'
            : `Outscraper: ${q.remaining} de ${q.limit} restantes`}
        </span>
      </span>
    );
  }
  return (
    <span className={`${base} border-[#27272A] bg-[#141417] text-[#A1A1AA]`}>
      <Sparkles className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">
        {state.provider ? 'Busca gratuita (sem cota)' : 'Cota indisponível'}
      </span>
    </span>
  );
}

const LeadRow: React.FC<{ lead: RadarLead; onReview: (client: ClientCard) => void }> = ({
  lead,
  onReview,
}) => {
  const { client, info, status } = lead;
  const meta = [client.segment, info.neighborhood].filter(Boolean);
  return (
    <li className="flex items-center gap-3 px-4 py-3.5 sm:gap-4 sm:px-6 sm:py-4">
      <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#27272A] bg-[#141417] text-[#A1A1AA] min-[400px]:flex">
        <Store className="h-4 w-4" />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-semibold text-[#FAFAFA]" title={client.company}>
            {client.company}
          </span>
          {info.noSite && (
            <span className="shrink-0 rounded border border-[#FB7185]/40 bg-[#FB7185]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#FB7185]">
              Sem Site
            </span>
          )}
        </div>
        <div className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-[#71717A]">
          {meta.map((part, i) => (
            <React.Fragment key={`${part}-${i}`}>
              {i > 0 && <span aria-hidden="true">•</span>}
              <span className="min-w-0 truncate" title={part}>
                {part}
              </span>
            </React.Fragment>
          ))}
          {info.rating !== null && (
            <>
              {meta.length > 0 && <span aria-hidden="true">•</span>}
              <span className="inline-flex shrink-0 items-center gap-1 text-[#E4E4E7]">
                <Star className="h-3 w-3 fill-[#FBBF24] text-[#FBBF24]" aria-hidden="true" />
                <span className="sr-only">Nota </span>
                {info.rating.toFixed(1)}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-3">
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${STATUS_STYLES[status]}`}
        >
          {status}
        </span>
        <button
          type="button"
          onClick={() => onReview(client)}
          aria-label={`Revisar ${client.company}`}
          className="select-none rounded-md bg-[#222226] px-3 py-1.5 text-xs font-medium text-[#E4E4E7] transition-colors hover:bg-[#2C2C31] hover:text-[#FAFAFA]"
        >
          Revisar
        </button>
      </div>
    </li>
  );
};

export const RadarView: React.FC<RadarViewProps> = ({
  clients,
  activities,
  onAddProspects,
  onReview,
}) => {
  const [segment, setSegment] = useState('');
  const [city, setCity] = useState('');
  const [onlyWithoutSite, setOnlyWithoutSite] = useState(true);
  const [requirePhone, setRequirePhone] = useState(true);
  const [search, setSearch] = useState<SearchState>({ phase: 'idle' });
  const [formError, setFormError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [quota, setQuota] = useState<QuotaState>({ loaded: false, provider: '', quota: null });
  const [showAll, setShowAll] = useState(false);

  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);
  const clientsRef = useRef(clients);
  clientsRef.current = clients;

  const loadQuota = useCallback(async () => {
    try {
      const res = await fetch('/api/prospects/quota');
      const data = (await res.json()) as {
        ok?: boolean;
        provider?: string;
        quota?: unknown;
      };
      if (!mountedRef.current) return;
      if (!res.ok || data.ok === false) throw new Error('quota');
      setQuota({
        loaded: true,
        provider: typeof data.provider === 'string' ? data.provider : 'outro',
        quota: readQuota(data.quota),
      });
    } catch {
      if (mountedRef.current) setQuota({ loaded: true, provider: '', quota: null });
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void loadQuota();
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, [loadQuota]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyRef.current) return;

    const seg = segment.trim();
    const place = city.trim();
    if (!seg || !place) {
      setFormError(
        !seg && !place
          ? 'Informe o nicho e a cidade para iniciar a varredura.'
          : !seg
            ? 'Informe o nicho ou a palavra-chave (ex.: Barbearia).'
            : 'Informe a cidade ou região (ex.: Belo Horizonte, MG).'
      );
      return;
    }

    busyRef.current = true;
    setFormError(null);
    setWarning(null);
    setSearch({ phase: 'loading' });

    const controller = new AbortController();
    abortRef.current = controller;
    const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);

    try {
      const res = await fetch('/api/prospects/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          segment: seg,
          city: place,
          limit: SEARCH_LIMIT,
          onlyWithoutSite,
          requirePhone,
          clients: clientsRef.current.map((c) => ({ company: c.company, phone: c.phone })),
        }),
      });

      let data: Record<string, unknown> | null = null;
      try {
        data = (await res.json()) as Record<string, unknown>;
      } catch {
        data = null;
      }
      if (!mountedRef.current) return;

      if (!data) {
        throw new Error('O servidor não respondeu como esperado. Tente de novo em instantes.');
      }
      if (!res.ok || data.ok === false) {
        throw new Error(
          typeof data.error === 'string' && data.error
            ? data.error
            : 'Não foi possível concluir a varredura.'
        );
      }

      if (typeof data.outscraperWarning === 'string' && data.outscraperWarning) {
        setWarning(data.outscraperWarning);
      }
      const freshQuota = readQuota(data.outscraperQuota);
      if (freshQuota) setQuota({ loaded: true, provider: 'outscraper', quota: freshQuota });
      else void loadQuota();

      let prospects = readProspects(data.prospects);
      if (requirePhone) prospects = prospects.filter((p) => p.phone !== '');
      const serverSkipped = isNumber(data.skippedDuplicates) ? data.skippedDuplicates : 0;
      const { created, existing } = onAddProspects(prospects);
      setSearch({
        phase: 'done',
        created,
        existing: existing + serverSkipped,
        found: prospects.length + serverSkipped,
      });
    } catch (err) {
      if (!mountedRef.current) return;
      const aborted = err instanceof DOMException && err.name === 'AbortError';
      setSearch({
        phase: 'error',
        message: aborted
          ? 'A varredura demorou demais e foi cancelada. Tente de novo ou use uma cidade menor.'
          : err instanceof Error && err.message
            ? err.message
            : 'Falha de conexão com o servidor.',
      });
    } finally {
      clearTimeout(timer);
      busyRef.current = false;
    }
  };

  const leads = useMemo(() => getRadarLeads(clients, activities), [clients, activities]);
  const visibleLeads = showAll ? leads : leads.slice(0, VISIBLE_LEADS);
  const loading = search.phase === 'loading';

  const inputClass =
    'h-11 w-full min-w-0 rounded-lg border border-[#222226] bg-[#09090B] pl-10 pr-3 text-sm text-[#FAFAFA] placeholder:text-[#52525B] focus:border-[#A3E635]/60 focus:outline-none disabled:opacity-60';

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-3 py-5 sm:px-6 sm:py-6">
        {/* Radar de Busca */}
        <section
          aria-labelledby="radar-busca-title"
          className="overflow-hidden rounded-2xl border border-[#222226] bg-[#0E0E11]"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#222226] px-4 py-5 sm:px-6">
            <div className="min-w-0">
              <h2
                id="radar-busca-title"
                className="flex items-center gap-2.5 text-[15px] font-semibold text-[#FAFAFA]"
              >
                <Radar className="h-5 w-5 shrink-0 text-[#A3E635]" aria-hidden="true" />
                <span>Radar de Busca (Google Maps)</span>
              </h2>
              <p className="mt-1 text-[13px] text-[#71717A]">
                Encontre comércios locais sem site próprio e envie direto para o seu funil.
              </p>
            </div>
            <QuotaChip state={quota} />
          </div>

          <form onSubmit={handleSearch} noValidate className="space-y-5 px-4 py-5 sm:px-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="radar-segment" className="mb-2 block text-xs font-medium text-[#A1A1AA]">
                  Nicho / Palavra-chave
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
                  <input
                    id="radar-segment"
                    value={segment}
                    onChange={(e) => setSegment(e.target.value)}
                    disabled={loading}
                    placeholder="Ex.: Barbearia"
                    autoComplete="off"
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="min-w-0">
                <label htmlFor="radar-city" className="mb-2 block text-xs font-medium text-[#A1A1AA]">
                  Cidade / Região
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
                  <input
                    id="radar-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    disabled={loading}
                    placeholder="Ex.: Belo Horizonte, MG"
                    autoComplete="off"
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <Toggle
                  checked={onlyWithoutSite}
                  onChange={setOnlyWithoutSite}
                  label="Filtrar apenas empresas sem site"
                  disabled={loading}
                />
                <Toggle
                  checked={requirePhone}
                  onChange={setRequirePhone}
                  label="Exigir WhatsApp / Telefone"
                  disabled={loading}
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-11 w-full select-none items-center justify-center gap-2 rounded-lg bg-[#FAFAFA] px-5 text-sm font-semibold text-[#09090B] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
              >
                {loading ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Radar className="h-4 w-4" aria-hidden="true" />
                )}
                {loading ? 'Varrendo…' : 'Iniciar Varredura'}
              </button>
            </div>

            {formError && (
              <p role="alert" className="text-xs text-[#FDA4AF]">
                {formError}
              </p>
            )}

            <div aria-live="polite" className="space-y-2">
              {loading && (
                <p className="text-xs text-[#A1A1AA]">
                  Buscando comércios no mapa. Isso pode levar até 1 minuto.
                </p>
              )}
              {warning && (
                <p
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-3 py-2 text-xs text-[#FCD34D]"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">{warning}</span>
                </p>
              )}
              {search.phase === 'error' && (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[#FB7185]/30 bg-[#FB7185]/10 px-3 py-2 text-xs text-[#FDA4AF]"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">{search.message}</span>
                </p>
              )}
              {search.phase === 'done' && search.created > 0 && (
                <p
                  role="status"
                  className="rounded-lg border border-[#A3E635]/30 bg-[#A3E635]/10 px-3 py-2 text-xs text-[#D9F99D]"
                >
                  {search.created === 1
                    ? '1 lead novo entrou no funil, em Prospecção'
                    : `${search.created} leads novos entraram no funil, em Prospecção`}
                  {search.existing > 0 &&
                    (search.existing === 1
                      ? ' · 1 já existia'
                      : ` · ${search.existing} já existiam`)}
                  .
                </p>
              )}
              {search.phase === 'done' && search.created === 0 && (
                <p
                  role="status"
                  className="rounded-lg border border-[#27272A] bg-[#141417] px-3 py-2 text-xs text-[#A1A1AA]"
                >
                  {search.found === 0
                    ? 'Nenhum comércio encontrado com esses filtros. Tente outro nicho, uma região maior ou desligue um dos filtros.'
                    : `Todos os ${search.found} resultados já estavam no funil. Tente outro nicho ou outra região.`}
                </p>
              )}
            </div>
          </form>
        </section>

        {/* Últimos Leads Qualificados */}
        <section
          aria-labelledby="radar-leads-title"
          className="overflow-hidden rounded-2xl border border-[#222226] bg-[#0E0E11]"
        >
          <div className="flex items-start justify-between gap-3 px-4 py-5 sm:px-6">
            <div className="min-w-0">
              <h2 id="radar-leads-title" className="text-[15px] font-semibold text-[#FAFAFA]">
                Últimos Leads Qualificados
              </h2>
              <p className="mt-1 text-[13px] text-[#71717A]">
                Comércios recém-identificados sem website ativo.
              </p>
            </div>
            {leads.length > VISIBLE_LEADS && (
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                aria-expanded={showAll}
                className="inline-flex shrink-0 select-none items-center gap-1 rounded-md py-1 text-xs font-medium text-[#E4E4E7] transition-colors hover:text-[#BEF264]"
              >
                {showAll ? 'Ver menos' : `Ver todos (${leads.length})`}
                <ChevronRight
                  className={`h-3.5 w-3.5 transition-transform ${showAll ? 'rotate-90' : ''}`}
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          {leads.length === 0 ? (
            <div className="border-t border-[#222226] px-4 py-10 text-center sm:px-6">
              <Radar className="mx-auto h-6 w-6 text-[#3F3F46]" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-[#E4E4E7]">Nenhum lead do Radar ainda</p>
              <p className="mt-1 text-xs text-[#71717A]">
                Faça uma varredura acima e os comércios encontrados aparecem aqui.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#222226] border-t border-[#222226]">
              {visibleLeads.map((lead) => (
                <LeadRow key={lead.client.id} lead={lead} onReview={onReview} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
