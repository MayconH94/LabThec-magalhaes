const GOAL_KEY = 'labthec_crm_monthly_goal_v1';

function isValidGoal(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

export function loadMonthlyGoal(fallback: number): number {
  try {
    const value = Number(localStorage.getItem(GOAL_KEY));
    return isValidGoal(value) ? value : fallback;
  } catch {
    return fallback; // localStorage indisponível
  }
}

export function saveMonthlyGoal(value: number): void {
  if (!isValidGoal(value)) return;
  try {
    localStorage.setItem(GOAL_KEY, String(value));
  } catch {
    // cota cheia ou armazenamento bloqueado: a meta só não persiste
  }
}
