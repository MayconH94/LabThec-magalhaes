/**
 * Trava rígida de cota da Outscraper: nunca passar do limite de registros em
 * janela móvel de 30 dias (o plano gratuito cobra por registro retornado).
 *
 * - Uso persistido em JSON local (`.outscraper-usage.json` ou OUTSCRAPER_USAGE_FILE).
 * - Reserva em memória (`inFlightReserved`) para chamadas simultâneas não
 *   ultrapassarem o teto. A reserva é síncrona, então é atômica no Node.
 * - Se o arquivo estiver corrompido, bloqueia por segurança (não adivinha o uso).
 */
import fs from 'node:fs';
import path from 'node:path';

export const OUTSCRAPER_WINDOW_DAYS = 30;
const WINDOW_MS = OUTSCRAPER_WINDOW_DAYS * 24 * 60 * 60 * 1000;
const DEFAULT_MONTHLY_LIMIT = 500;
const DEFAULT_MAX_PER_SEARCH = 10;
const DEFAULT_USAGE_FILE = '.outscraper-usage.json';

export interface QuotaEntry {
  ts: string;
  count: number;
  query: string;
}

export interface OutscraperQuota {
  used: number;
  limit: number;
  remaining: number;
  windowDays: number;
  blocked?: boolean;
}

type EnvLike = Record<string, string | undefined>;

interface QuotaOptions {
  now?: number;
  env?: EnvLike;
}

export interface QuotaConfig {
  monthlyLimit: number;
  maxPerSearch: number;
  file: string;
}

/** Reservas de chamadas em andamento (ainda não contabilizadas no arquivo). */
let inFlightReserved = 0;
/** Uso que não conseguiu ser gravado em disco: continua valendo nesta execução. */
let memoryOnlyEntries: QuotaEntry[] = [];

function cleanEnv(value: string | undefined): string {
  return (value ?? '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim();
}

function parseNonNegativeInt(value: string | undefined, fallback: number): number {
  const raw = cleanEnv(value);
  if (!/^\d+$/.test(raw)) return fallback;
  return Number(raw);
}

export function getQuotaConfig(env: EnvLike = process.env): QuotaConfig {
  const maxPerSearch = parseNonNegativeInt(
    env.OUTSCRAPER_MAX_PER_SEARCH,
    DEFAULT_MAX_PER_SEARCH
  );
  return {
    monthlyLimit: parseNonNegativeInt(
      env.OUTSCRAPER_MONTHLY_LIMIT,
      DEFAULT_MONTHLY_LIMIT
    ),
    maxPerSearch: maxPerSearch > 0 ? maxPerSearch : DEFAULT_MAX_PER_SEARCH,
    file: path.resolve(
      cleanEnv(env.OUTSCRAPER_USAGE_FILE) || path.join(process.cwd(), DEFAULT_USAGE_FILE)
    ),
  };
}

function isEntry(x: unknown): x is QuotaEntry {
  if (!x || typeof x !== 'object') return false;
  const e = x as Record<string, unknown>;
  return (
    typeof e.ts === 'string' &&
    Number.isFinite(Date.parse(e.ts)) &&
    typeof e.count === 'number' &&
    Number.isFinite(e.count) &&
    e.count >= 0
  );
}

function pruneOld(entries: QuotaEntry[], now: number): QuotaEntry[] {
  return entries.filter((e) => now - Date.parse(e.ts) <= WINDOW_MS);
}

/** Lê o arquivo, descartando entradas com mais de 30 dias. */
function readEntries(
  file: string,
  now: number
): { entries: QuotaEntry[]; corrupt: boolean } {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return { entries: [], corrupt: false };
    }
    return { entries: [], corrupt: true };
  }
  if (!text.trim()) return { entries: [], corrupt: false };
  try {
    const parsed = JSON.parse(text) as { entries?: unknown };
    if (!parsed || !Array.isArray(parsed.entries) || !parsed.entries.every(isEntry)) {
      return { entries: [], corrupt: true };
    }
    return { entries: pruneOld(parsed.entries as QuotaEntry[], now), corrupt: false };
  } catch {
    return { entries: [], corrupt: true };
  }
}

function writeEntries(file: string, entries: QuotaEntry[]): boolean {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ entries }, null, 2), 'utf8');
    fs.renameSync(tmp, file);
    return true;
  } catch {
    return false;
  }
}

function persistedUsed(cfg: QuotaConfig, now: number): { used: number; corrupt: boolean } {
  const { entries, corrupt } = readEntries(cfg.file, now);
  memoryOnlyEntries = pruneOld(memoryOnlyEntries, now);
  const used =
    entries.reduce((s, e) => s + e.count, 0) +
    memoryOnlyEntries.reduce((s, e) => s + e.count, 0);
  return { used, corrupt };
}

function buildQuota(
  cfg: QuotaConfig,
  used: number,
  blocked?: boolean
): OutscraperQuota {
  const quota: OutscraperQuota = {
    used,
    limit: cfg.monthlyLimit,
    remaining: Math.max(0, cfg.monthlyLimit - used),
    windowDays: OUTSCRAPER_WINDOW_DAYS,
  };
  if (blocked) quota.blocked = true;
  return quota;
}

/** Situação atual da cota (usado já gravado + reservas em andamento). */
export function getOutscraperQuotaStatus(opts: QuotaOptions = {}): OutscraperQuota {
  const cfg = getQuotaConfig(opts.env);
  const now = opts.now ?? Date.now();
  const { used, corrupt } = persistedUsed(cfg, now);
  if (corrupt) return buildQuota(cfg, cfg.monthlyLimit, true);
  return buildQuota(cfg, used + inFlightReserved);
}

export type QuotaReservation =
  | {
      allowed: true;
      fetchLimit: number;
      /** Libera a reserva em andamento (chamar em `finally`). */
      release: () => void;
      quota: OutscraperQuota;
    }
  | { allowed: false; reason: 'exhausted' | 'corrupt'; quota: OutscraperQuota };

/**
 * Decide quantos registros podem ser pedidos e já reserva essa quantidade.
 * fetchLimit = min(restante, máximo por busca, máx(1, maxResults * 2)).
 */
export function reserveOutscraperQuota(
  maxResults: number,
  opts: QuotaOptions = {}
): QuotaReservation {
  const cfg = getQuotaConfig(opts.env);
  const now = opts.now ?? Date.now();
  const { used: persisted, corrupt } = persistedUsed(cfg, now);

  if (corrupt) {
    return {
      allowed: false,
      reason: 'corrupt',
      quota: buildQuota(cfg, cfg.monthlyLimit, true),
    };
  }

  const used = persisted + inFlightReserved;
  const remaining = Math.max(0, cfg.monthlyLimit - used);
  if (remaining <= 0) {
    return {
      allowed: false,
      reason: 'exhausted',
      quota: buildQuota(cfg, used, true),
    };
  }

  const fetchLimit = Math.min(
    remaining,
    cfg.maxPerSearch,
    Math.max(1, Math.floor(maxResults) * 2)
  );
  inFlightReserved += fetchLimit;
  let released = false;
  return {
    allowed: true,
    fetchLimit,
    quota: buildQuota(cfg, used),
    release: () => {
      if (released) return;
      released = true;
      inFlightReserved = Math.max(0, inFlightReserved - fetchLimit);
    },
  };
}

/**
 * Soma `count` registros ao uso (a Outscraper cobra por registro retornado,
 * antes de qualquer filtro nosso) e devolve a cota atualizada.
 */
export function recordOutscraperUsage(
  count: number,
  query: string,
  opts: QuotaOptions = {}
): OutscraperQuota {
  const cfg = getQuotaConfig(opts.env);
  const now = opts.now ?? Date.now();
  const safeCount = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));

  const { entries, corrupt } = readEntries(cfg.file, now);
  if (safeCount > 0) {
    const entry: QuotaEntry = {
      ts: new Date(now).toISOString(),
      count: safeCount,
      query: query.slice(0, 200),
    };
    // Arquivo corrompido: não sobrescreve, guarda só em memória até ser corrigido.
    const saved = !corrupt && writeEntries(cfg.file, [...entries, entry]);
    if (!saved) memoryOnlyEntries.push(entry);
  } else if (!corrupt) {
    // Aproveita para limpar entradas antigas do arquivo.
    writeEntries(cfg.file, entries);
  }

  const { used } = persistedUsed(cfg, now);
  return buildQuota(cfg, Math.max(used, 0) + inFlightReserved);
}

/** Só para testes: zera o estado em memória. */
export function resetOutscraperQuotaMemory(): void {
  inFlightReserved = 0;
  memoryOnlyEntries = [];
}

export function getInFlightReserved(): number {
  return inFlightReserved;
}
