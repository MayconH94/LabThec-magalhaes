import React, { useMemo } from 'react';
import type { ClientCard, Owner, StageId } from '../types/crm';
import { PIPELINE_STAGES, formatBRL } from '../data/initialData';
import { Avatar } from './Avatar';

interface ReportsViewProps {
  clients: ClientCard[];
  owners: Owner[];
}

const STAGE_COLORS: Record<StageId, string> = {
  prospeccao: '#38BDF8',
  qualificacao: '#A78BFA',
  proposta: '#FBBF24',
  negociacao: '#FB7185',
  fechado: '#A3E635',
};

const SEGMENT_PALETTE = [
  '#A3E635',
  '#38BDF8',
  '#A78BFA',
  '#FBBF24',
  '#FB7185',
  '#34D399',
  '#F472B6',
  '#60A5FA',
];

export const ReportsView: React.FC<ReportsViewProps> = ({ clients, owners }) => {
  const stageBreakdown = useMemo(() => {
    return PIPELINE_STAGES.map((stage) => {
      const stageClients = clients.filter((c) => c.stageId === stage.id);
      const totalValue = stageClients.reduce((sum, c) => sum + c.value, 0);
      const weightedValue = Math.round((totalValue * stage.probability) / 100);
      return {
        ...stage,
        color: STAGE_COLORS[stage.id],
        count: stageClients.length,
        totalValue,
        weightedValue,
      };
    });
  }, [clients]);

  const maxStageValue = Math.max(1, ...stageBreakdown.map((s) => s.totalValue));
  const totalWeighted = stageBreakdown.reduce((sum, s) => sum + s.weightedValue, 0);
  const totalGross = stageBreakdown.reduce((sum, s) => sum + s.totalValue, 0);

  const ownerPerformance = useMemo(() => {
    return owners
      .map((owner) => {
        const owned = clients.filter((c) => c.ownerId === owner.id);
        const wonValue = owned
          .filter((c) => c.stageId === 'fechado')
          .reduce((sum, c) => sum + c.value, 0);
        const openValue = owned
          .filter((c) => c.stageId !== 'fechado')
          .reduce((sum, c) => sum + c.value, 0);
        return {
          owner,
          count: owned.length,
          wonValue,
          openValue,
          total: wonValue + openValue,
        };
      })
      .sort((a, b) => b.total - a.total);
  }, [clients, owners]);

  const maxOwnerTotal = Math.max(1, ...ownerPerformance.map((o) => o.total));

  const segmentBreakdown = useMemo(() => {
    const map = new Map<string, { count: number; value: number }>();
    for (const c of clients) {
      const current = map.get(c.segment) ?? { count: 0, value: 0 };
      map.set(c.segment, {
        count: current.count + 1,
        value: current.value + c.value,
      });
    }
    return Array.from(map.entries())
      .map(([segment, stats], idx) => ({
        segment,
        color: SEGMENT_PALETTE[idx % SEGMENT_PALETTE.length],
        ...stats,
      }))
      .sort((a, b) => b.value - a.value);
  }, [clients]);

  const maxSegmentValue = Math.max(1, ...segmentBreakdown.map((s) => s.value));

  return (
    <div className="h-full overflow-y-auto px-4 py-4 space-y-4 sm:px-6 sm:py-5 sm:space-y-6">
      {/* Summary Header */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-[#222226] bg-[#141417] p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Carteira Bruta Total
          </p>
          <p className="font-tabular mt-1 text-xl font-semibold text-[#FAFAFA]">
            {formatBRL(totalGross)}
          </p>
        </div>
        <div className="rounded-lg border border-[#222226] bg-[#141417] p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Previsão Ponderada (Prob.)
          </p>
          <p className="font-tabular mt-1 text-xl font-semibold text-[#A3E635]">
            {formatBRL(totalWeighted)}
          </p>
        </div>
        <div className="rounded-lg border border-[#222226] bg-[#141417] p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Contas Ativas no Relatório
          </p>
          <p className="font-tabular mt-1 text-xl font-semibold text-[#38BDF8]">
            {clients.length}
          </p>
        </div>
      </div>

      {/* Weighted Funnel */}
      <div className="rounded-lg border border-[#222226] bg-[#141417] p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#FAFAFA]">
              Funil Ponderado por Probabilidade
            </h3>
            <p className="text-xs text-[#71717A]">
              Comparativo entre valor bruto da etapa (translúcido) e receita ponderada (sólido)
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {stageBreakdown.map((stage) => {
            const grossPct = Math.round((stage.totalValue / maxStageValue) * 100);
            const weightedPct = Math.round((stage.weightedValue / maxStageValue) * 100);

            return (
              <div key={stage.id} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: stage.color }}
                    />
                    <span className="font-medium text-[#FAFAFA]">{stage.title}</span>
                    <span className="font-tabular text-[#71717A]">
                      ({stage.count} · {stage.probability}%)
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-tabular">
                    <span className="text-[#71717A]">
                      Bruto: <strong className="text-[#E4E4E7]">{formatBRL(stage.totalValue)}</strong>
                    </span>
                    <span className="font-medium" style={{ color: stage.color }}>
                      Ponderado: {formatBRL(stage.weightedValue)}
                    </span>
                  </div>
                </div>

                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#18181B]">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full opacity-25"
                    style={{ width: `${grossPct}%`, backgroundColor: stage.color }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 rounded-full"
                    style={{ width: `${weightedPct}%`, backgroundColor: stage.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom 2 columns: Owner & Segment */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Owner Portfolio */}
        <div className="rounded-lg border border-[#222226] bg-[#141417] p-5">
          <h3 className="text-sm font-semibold text-[#FAFAFA]">
            Carteira por Responsável
          </h3>
          <p className="mb-4 text-xs text-[#71717A]">
            <span className="text-[#A3E635]">Fechado ganho</span> vs.{' '}
            <span className="text-[#38BDF8]">pipeline em aberto</span>
          </p>

          <div className="space-y-4">
            {ownerPerformance.map((item) => {
              const wonPct = Math.round((item.wonValue / maxOwnerTotal) * 100);
              const openPct = Math.round((item.openValue / maxOwnerTotal) * 100);

              return (
                <div key={item.owner.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <Avatar
                        name={item.owner.name}
                        initials={item.owner.initials}
                        size="xs"
                      />
                      <span className="font-medium text-[#FAFAFA]">
                        {item.owner.name}
                      </span>
                      <span className="font-tabular text-[#71717A]">
                        ({item.count})
                      </span>
                    </div>
                    <span className="font-tabular font-semibold text-[#FAFAFA]">
                      {formatBRL(item.total)}
                    </span>
                  </div>

                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#18181B]">
                    <div
                      className="h-full bg-[#A3E635]"
                      style={{ width: `${wonPct}%` }}
                      title={`Fechado: ${formatBRL(item.wonValue)}`}
                    />
                    <div
                      className="h-full bg-[#38BDF8]"
                      style={{ width: `${openPct}%` }}
                      title={`Em aberto: ${formatBRL(item.openValue)}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Segment Revenue */}
        <div className="rounded-lg border border-[#222226] bg-[#141417] p-5">
          <h3 className="text-sm font-semibold text-[#FAFAFA]">
            Receita por Segmento
          </h3>
          <p className="mb-4 text-xs text-[#71717A]">
            Distribuição colorida do pipeline por vertical de atuação
          </p>

          <div className="space-y-3.5">
            {segmentBreakdown.map((seg) => {
              const pct = Math.round((seg.value / maxSegmentValue) * 100);
              return (
                <div key={seg.segment} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="font-medium text-[#FAFAFA]">{seg.segment}</span>
                      <span className="font-tabular rounded bg-[#18181B] px-1.5 py-0.5 text-[11px] text-[#A1A1AA]">
                        {seg.count}
                      </span>
                    </div>
                    <span className="font-tabular font-semibold text-[#FAFAFA]">
                      {formatBRL(seg.value)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#18181B]">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: seg.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
