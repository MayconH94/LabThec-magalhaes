const DAY_MS = 86_400_000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Dia (contado em UTC) de um 'YYYY-MM-DD' ou 'YYYY-MM-DD HH:mm'; NaN se a data não existir. */
function dayNumber(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/.exec(iso ?? '');
  if (!m) return NaN;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return NaN;
  return date.getTime() / DAY_MS;
}

/** Data de hoje no fuso LOCAL, no formato YYYY-MM-DD. */
export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Dias de calendário de `fromISO` até `toISO` (negativo se `toISO` for antes). Data inválida: 0. */
export function daysBetween(fromISO: string, toISO: string): number {
  const diff = dayNumber(toISO) - dayNumber(fromISO);
  return Number.isNaN(diff) ? 0 : diff;
}

export function isValidISODate(iso: string): boolean {
  return !Number.isNaN(dayNumber(iso));
}

/** Soma dias a uma data YYYY-MM-DD. Data inválida é devolvida como veio. */
export function addDaysISO(iso: string, days: number): string {
  const day = dayNumber(iso);
  if (Number.isNaN(day)) return iso;
  return new Date((day + days) * DAY_MS).toISOString().slice(0, 10);
}
