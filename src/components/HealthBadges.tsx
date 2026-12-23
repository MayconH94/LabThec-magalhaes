import React from 'react';
import type { ClientCard } from '../types/crm';
import type { getClientHealth } from '../lib/followups';

export type ClientHealthInfo = ReturnType<typeof getClientHealth>;

interface HealthBadgesProps {
  client: Pick<ClientCard, 'stageId'>;
  health: ClientHealthInfo | undefined;
  className?: string;
}

const BASE =
  'inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium leading-none';

/**
 * Selos discretos de saúde do cliente. Negócios fechados não mostram nada
 * (não precisam mais de follow-up).
 */
export const HealthBadges: React.FC<HealthBadgesProps> = ({ client, health, className = '' }) => {
  if (!health || client.stageId === 'fechado') return null;

  const showStale = health.isStale;
  const showOverdue = health.hasOverdue;
  const showNone = !health.hasPending;
  if (!showStale && !showOverdue && !showNone) return null;

  return (
    <div className={`flex flex-wrap items-center gap-1 ${className}`}>
      {showOverdue && (
        <span className={`${BASE} border-[#FB7185]/30 bg-[#FB7185]/10 text-[#FDA4AF]`}>Atrasado</span>
      )}
      {showStale && (
        <span className={`${BASE} border-[#FBBF24]/30 bg-[#FBBF24]/10 text-[#FCD34D]`}>
          Parado há {health.daysIdle} {health.daysIdle === 1 ? 'dia' : 'dias'}
        </span>
      )}
      {showNone && (
        <span className={`${BASE} border-[#3F3F46] bg-[#18181B] text-[#A1A1AA]`}>Sem follow-up</span>
      )}
    </div>
  );
};
