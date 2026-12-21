import React, { useMemo } from 'react';
import type { ClientCard, Owner } from '../types/crm';
import { PIPELINE_STAGES, formatBRL } from '../data/initialData';
import { Avatar } from './Avatar';

interface ReportsViewProps {
  clients: ClientCard[];
  owners: Owner[];
}

export const ReportsView: React.FC<ReportsViewProps> = ({ clients, owners }) => {
  const stageBreakdown = useMemo(() => {
    return PIPELINE_STAGES.map((stage) => {
      const stageClients = clients.filter((c) => c.stageId === stage.id);
      const totalValue = stageClients.reduce((sum, c) => sum + c.value, 0);
      const weightedValue = Math.round((totalValue * stage.probability) / 100);
      return {
        ...stage,
        count: stageClients.length,
        totalValue,
        weightedValue,
      };
    });
  }, [clients]);

  const maxStageValue = Math.max(
    1,
    ...stageBreakdown.map((s) => s.totalValue)
  );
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
      .map(([segment, stats]) => ({ segment, ...stats }))
      .sort((a, b) => b.value - a.value);
  }, [clients]);

  return (
    <div className="h-full overflow-y-auto px-6 py-5 space-y-6">
      {/* Summary Header */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
            Carteira Bruta Total
          </p>
          <p className="font-tabular mt-1 text-xl font-semibold text-[#0F172A]">
            {formatBRL(totalGross)}
          </p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
            Previsão Ponderada (Prob.)
          </p>
          <p className="font-tabular mt-1 text-xl font-semibold text-[#2563EB]">
            {formatBRL(totalWeighted)}
          </p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
            Contas Ativas no Relatório
          </p>
          <p className="font-tabular mt-1 text-xl font-semibold text-[#0F172A]">
            {clients.length}
          </p>
        </div>
      </div>

      {/* Weighted Funnel */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Funil Ponderado por Probabilidade
            </h3>
            <p className="text-xs text-[#64748B]">
              Comparativo entre valor bruto da etapa e receita ponderada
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
                    <span className="font-medium text-[#0F172A]">{stage.title}</span>
                    <span className="font-tabular text-[#64748B]">
                      ({stage.count} · {stage.probability}%)
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-tabular">
                    <span className="text-[#64748B]">
                      Bruto: <strong className="text-[#0F172A]">{formatBRL(stage.totalValue)}</strong>
                    </span>
                    <span className="text-[#2563EB] font-medium">
                      Ponderado: {formatBRL(stage.weightedValue)}
                    </span>
                  </div>
                </div>

                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-[#CBD5E1]"
                    style={{ width: `${grossPct}%` }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-[#2563EB]"
                    style={{ width: `${weightedPct}%` }}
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
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Carteira por Responsável
          </h3>
          <p className="mb-4 text-xs text-[#64748B]">
            Fechado ganho (escuro) vs. pipeline em aberto (azul)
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
                      <span className="font-medium text-[#0F172A]">
                        {item.owner.name}
                      </span>
                      <span className="font-tabular text-[#64748B]">
                        ({item.count})
                      </span>
                    </div>
                    <span className="font-tabular font-semibold text-[#0F172A]">
                      {formatBRL(item.total)}
                    </span>
                  </div>

                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                    <div
                      className="h-full bg-[#0F172A]"
                      style={{ width: `${wonPct}%` }}
                      title={`Fechado: ${formatBRL(item.wonValue)}`}
                    />
                    <div
                      className="h-full bg-[#2563EB]"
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
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Receita por Segmento
          </h3>
          <p className="mb-4 text-xs text-[#64748B]">
            Distribuição do pipeline por vertical de atuação
          </p>

          <div className="divide-y divide-[#F1F5F9]">
            {segmentBreakdown.map((seg) => (
              <div
                key={seg.segment}
                className="flex items-center justify-between py-2.5 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="font-medium text-[#0F172A]">{seg.segment}</span>
                  <span className="font-tabular rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[11px] text-[#64748B]">
                    {seg.count}
                  </span>
                </div>
                <span className="font-tabular font-semibold text-[#0F172A]">
                  {formatBRL(seg.value)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
