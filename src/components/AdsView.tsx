import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ExternalLink,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { AdCampaign, AdChannel, ProjectTraffic } from '../types/crm';
import { formatBRL } from '../data/initialData';

interface AdsViewProps {
  campaigns: AdCampaign[];
  projects: ProjectTraffic[];
  /** true quando a telemetria vem de eventos reais (POST /api/track). */
  hasRealEvents: boolean;
  onRefreshTraffic: () => Promise<void>;
  onToggleCampaignStatus: (campaignId: string) => void;
  onCreateCampaign: (campaign: Omit<AdCampaign, 'id'>) => void;
}

const CHANNELS: AdChannel[] = [
  'Google Ads',
  'Meta Ads',
  'LinkedIn Ads',
  'Orgânico / Direto',
];

const CHANNEL_COLORS: Record<AdChannel, string> = {
  'Google Ads': '#38BDF8',
  'Meta Ads': '#A78BFA',
  'LinkedIn Ads': '#FBBF24',
  'Orgânico / Direto': '#A3E635',
};

const FUNNEL_COLORS = ['#38BDF8', '#A78BFA', '#A3E635', '#34D399'];

function formatNumberBR(val: number): string {
  return new Intl.NumberFormat('pt-BR').format(val);
}

export const AdsView: React.FC<AdsViewProps> = ({
  campaigns,
  projects,
  hasRealEvents,
  onRefreshTraffic,
  onToggleCampaignStatus,
  onCreateCampaign,
}) => {
  const [selectedProject, setSelectedProject] = useState<string>('todos');
  const [showNewForm, setShowNewForm] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [name, setName] = useState('');
  const [channel, setChannel] = useState<AdChannel>('Google Ads');
  const [project, setProject] = useState(projects[0]?.name ?? 'LabThec Cloud');
  const [spend, setSpend] = useState('2500');
  const [siteVisits, setSiteVisits] = useState('1050');
  const [freeTrials, setFreeTrials] = useState('68');

  // se a lista de projetos mudar (telemetria real ou demonstração), o seletor não pode apontar para um nome que sumiu
  useEffect(() => {
    if (projects.length === 0) return;
    if (!projects.some((p) => p.name === project)) setProject(projects[0].name);
    if (selectedProject !== 'todos' && !projects.some((p) => p.name === selectedProject)) {
      setSelectedProject('todos');
    }
  }, [projects, project, selectedProject]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshTraffic();
    } finally {
      setRefreshing(false);
    }
  };

  const filteredCampaigns = useMemo(() => {
    if (selectedProject === 'todos') return campaigns;
    const target = selectedProject.trim().toLowerCase();
    return campaigns.filter((c) => c.project.trim().toLowerCase() === target);
  }, [campaigns, selectedProject]);

  const filteredProjects = useMemo(() => {
    if (selectedProject === 'todos') return projects;
    const target = selectedProject.trim().toLowerCase();
    return projects.filter((p) => p.name.trim().toLowerCase() === target);
  }, [projects, selectedProject]);

  const metrics = useMemo(() => {
    const totalVisits = filteredProjects.reduce((s, p) => s + p.siteVisits, 0);
    const prevVisits = filteredProjects.reduce((s, p) => s + p.previousVisits, 0);
    const totalTrials = filteredProjects.reduce((s, p) => s + p.freeTrials, 0);
    const totalPaid = filteredProjects.reduce((s, p) => s + p.paidConversions, 0);

    const totalClicks = filteredCampaigns.reduce((s, c) => s + c.clicks, 0);
    const totalSpend = filteredCampaigns.reduce((s, c) => s + c.spend, 0);
    const campaignTrials = filteredCampaigns.reduce(
      (s, c) => s + c.freeTrials,
      0
    );

    const visitsDelta =
      prevVisits > 0
        ? Math.round(((totalVisits - prevVisits) / prevVisits) * 1000) / 10
        : 0;
    const trialRate =
      totalVisits > 0 ? ((totalTrials / totalVisits) * 100).toFixed(1) : '0.0';
    const costPerTrial =
      campaignTrials > 0 ? Math.round(totalSpend / campaignTrials) : 0;

    return {
      totalVisits,
      visitsDelta,
      totalTrials,
      totalPaid,
      totalClicks,
      totalSpend,
      trialRate,
      costPerTrial,
    };
  }, [filteredProjects, filteredCampaigns]);

  const funnelSteps = useMemo(() => {
    const maxVal = Math.max(
      1,
      metrics.totalClicks,
      metrics.totalVisits,
      metrics.totalTrials,
      metrics.totalPaid
    );
    return [
      {
        label: 'Cliques em Anúncios & Links',
        value: metrics.totalClicks,
        pctOfTop: Math.round((metrics.totalClicks / maxVal) * 100),
        sub: 'Origem paga + orgânica',
        color: FUNNEL_COLORS[0],
      },
      {
        label: 'Entradas no Site',
        value: metrics.totalVisits,
        pctOfTop: Math.round((metrics.totalVisits / maxVal) * 100),
        sub: 'Sessões válidas nos projetos',
        color: FUNNEL_COLORS[1],
      },
      {
        label: 'Chegaram ao Teste Grátis',
        value: metrics.totalTrials,
        pctOfTop: Math.round((metrics.totalTrials / maxVal) * 100),
        sub: `${metrics.trialRate}% das entradas no site`,
        color: FUNNEL_COLORS[2],
      },
      {
        label: 'Contas Convertidas (Pagas)',
        value: metrics.totalPaid,
        pctOfTop: Math.round((metrics.totalPaid / maxVal) * 100),
        sub:
          metrics.totalTrials > 0
            ? `${((metrics.totalPaid / metrics.totalTrials) * 100).toFixed(
                1
              )}% dos testes grátis`
            : '0% dos testes grátis',
        color: FUNNEL_COLORS[3],
      },
    ];
  }, [metrics]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const visitsCount = Math.max(0, Number(siteVisits) || 0);
    onCreateCampaign({
      name: name.trim(),
      channel,
      project,
      status: 'ativa',
      spend: Math.max(0, Number(spend) || 0),
      clicks: Math.round(visitsCount * 1.15),
      siteVisits: visitsCount,
      freeTrials: Math.max(0, Number(freeTrials) || 0),
    });
    setName('');
    setShowNewForm(false);
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-5 space-y-6">
      {/* Filter & Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#71717A]">Projeto:</span>
          <div className="inline-flex flex-wrap rounded-md border border-[#27272A] bg-[#141417] p-0.5">
            <button
              type="button"
              onClick={() => setSelectedProject('todos')}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                selectedProject === 'todos'
                  ? 'bg-[#A3E635] text-[#09090B] font-semibold'
                  : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
              }`}
            >
              Todos os projetos
            </button>
            {projects.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedProject(p.name)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedProject === p.name
                    ? 'bg-[#A3E635] text-[#09090B] font-semibold'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-medium ${
              hasRealEvents
                ? 'border-[#34D399]/30 text-[#34D399]'
                : 'border-[#27272A] text-[#A1A1AA]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${hasRealEvents ? 'bg-[#34D399]' : 'bg-[#71717A]'}`}
            />
            {hasRealEvents
              ? 'Telemetria ao vivo'
              : 'Dados demonstrativos (aguardando POST /api/track)'}
          </span>

          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-[#A1A1AA] hover:text-[#FAFAFA] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Atualizar
          </button>

          <button
            type="button"
            onClick={() => setShowNewForm((v) => !v)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#27272A] bg-[#141417] px-3 text-xs font-medium text-[#FAFAFA] hover:border-[#A3E635]/50 hover:text-[#A3E635]"
          >
            <Plus className="h-3.5 w-3.5" />
            Nova campanha ADS
          </button>
        </div>
      </div>

      {/* Inline New Campaign Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-3 rounded-lg border border-[#222226] bg-[#141417] p-4 sm:grid-cols-2 lg:grid-cols-8"
        >
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome da campanha (ex.: Search — Cloud Enterprise)"
            className="h-9 rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] placeholder:text-[#71717A] focus:border-[#A3E635] focus:outline-none lg:col-span-2"
          />
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value as AdChannel)}
            aria-label="Canal"
            className="h-9 rounded-md border border-[#27272A] bg-[#0E0E11] px-2.5 text-[13px] text-[#E4E4E7]"
          >
            {CHANNELS.map((ch) => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>
          <select
            value={project}
            onChange={(e) => setProject(e.target.value)}
            aria-label="Projeto"
            className="h-9 rounded-md border border-[#27272A] bg-[#0E0E11] px-2.5 text-[13px] text-[#E4E4E7]"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={0}
            value={spend}
            onChange={(e) => setSpend(e.target.value)}
            placeholder="Verba (R$)"
            title="Investimento em BRL"
            className="font-tabular h-9 rounded-md border border-[#27272A] bg-[#0E0E11] px-2.5 text-[13px] text-[#FAFAFA]"
          />
          <input
            type="number"
            min={0}
            value={siteVisits}
            onChange={(e) => setSiteVisits(e.target.value)}
            placeholder="Visitas"
            title="Entradas no site"
            className="font-tabular h-9 rounded-md border border-[#27272A] bg-[#0E0E11] px-2.5 text-[13px] text-[#FAFAFA]"
          />
          <input
            type="number"
            min={0}
            value={freeTrials}
            onChange={(e) => setFreeTrials(e.target.value)}
            placeholder="Testes grátis"
            title="Chegaram ao teste grátis"
            className="font-tabular h-9 rounded-md border border-[#27272A] bg-[#0E0E11] px-2.5 text-[13px] text-[#FAFAFA]"
          />
          <button
            type="submit"
            className="h-9 rounded-md bg-[#A3E635] px-3 text-xs font-semibold text-[#09090B] hover:bg-[#BEF264]"
          >
            Adicionar
          </button>
        </form>
      )}

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#222226] bg-[#141417] px-4 py-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Entradas no Site
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-tabular text-xl font-semibold text-[#38BDF8]">
              {formatNumberBR(metrics.totalVisits)}
            </span>
            <span
              className={`font-tabular inline-flex items-center gap-0.5 text-xs font-medium ${
                metrics.visitsDelta >= 0 ? 'text-[#A3E635]' : 'text-[#FB7185]'
              }`}
            >
              {metrics.visitsDelta >= 0 ? (
                <TrendingUp className="h-3.5 w-3.5" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5" />
              )}
              {metrics.visitsDelta >= 0 ? '+' : ''}
              {metrics.visitsDelta}%
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#71717A]">vs. período anterior</p>
        </div>

        <div className="rounded-lg border border-[#222226] bg-[#141417] px-4 py-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Chegaram ao Teste Grátis
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-tabular text-xl font-semibold text-[#A3E635]">
              {formatNumberBR(metrics.totalTrials)}
            </span>
            <span className="font-tabular text-xs text-[#34D399]">
              {metrics.totalPaid} pagos
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#71717A]">
            cadastros iniciados no trial
          </p>
        </div>

        <div className="rounded-lg border border-[#222226] bg-[#141417] px-4 py-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Taxa Visita → Teste Grátis
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-tabular text-xl font-semibold text-[#A78BFA]">
              {metrics.trialRate}%
            </span>
            <span className="text-xs text-[#71717A]">conversão</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#18181B]">
            <div
              className="h-full rounded-full bg-[#A78BFA]"
              style={{ width: `${Math.min(100, Number(metrics.trialRate) * 4)}%` }}
            />
          </div>
        </div>

        <div className="rounded-lg border border-[#222226] bg-[#141417] px-4 py-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Investimento / Custo por Teste
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-tabular text-xl font-semibold text-[#FBBF24]">
              {formatBRL(metrics.totalSpend)}
            </span>
            <span className="font-tabular text-xs font-medium text-[#E4E4E7]">
              {formatBRL(metrics.costPerTrial)}/trial
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#71717A]">
            {filteredCampaigns.filter((c) => c.status === 'ativa').length}{' '}
            campanhas ativas
          </p>
        </div>
      </div>

      {/* Funnel + Projects Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Acquisition Funnel */}
        <div className="rounded-lg border border-[#222226] bg-[#141417] p-5 lg:col-span-5">
          <h3 className="text-sm font-semibold text-[#FAFAFA]">
            Funil de Aquisição (Site → Teste Grátis)
          </h3>
          <p className="mb-4 text-xs text-[#71717A]">
            Conversão desde o clique até a chegada no teste gratuito
          </p>

          <div className="space-y-4">
            {funnelSteps.map((step, idx) => (
              <div key={step.label} className="space-y-1.5">
                <div className="flex items-baseline justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: step.color }}
                    />
                    <span className="font-medium text-[#FAFAFA]">
                      {idx + 1}. {step.label}
                    </span>
                  </div>
                  <span
                    className="font-tabular font-semibold"
                    style={{ color: step.color }}
                  >
                    {formatNumberBR(step.value)}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#18181B]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(5, step.pctOfTop)}%`,
                      backgroundColor: step.color,
                    }}
                  />
                </div>
                <p className="text-[11px] text-[#71717A]">{step.sub}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Project Visits */}
        <div className="rounded-lg border border-[#222226] bg-[#141417] p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#FAFAFA]">
                Visitas nos Projetos
              </h3>
              <p className="text-xs text-[#71717A]">
                Desempenho individual de cada produto e chegada ao teste grátis
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="border-b border-[#222226] text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                <tr>
                  <th className="pb-2.5 pr-3">Projeto</th>
                  <th className="pb-2.5 px-3 text-right">Visitas</th>
                  <th className="pb-2.5 px-3 text-right">Variação</th>
                  <th className="pb-2.5 px-3 text-right">Teste Grátis</th>
                  <th className="pb-2.5 px-3 text-right">Conv.</th>
                  <th className="pb-2.5 pl-3 text-right">Tempo Médio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222226]">
                {filteredProjects.map((proj) => {
                  const delta =
                    proj.previousVisits > 0
                      ? Math.round(
                          ((proj.siteVisits - proj.previousVisits) /
                            proj.previousVisits) *
                            1000
                        ) / 10
                      : 0;
                  const conv =
                    proj.siteVisits > 0
                      ? ((proj.freeTrials / proj.siteVisits) * 100).toFixed(1)
                      : '0.0';

                  return (
                    <tr
                      key={proj.id}
                      onClick={() =>
                        setSelectedProject((curr) =>
                          curr === proj.name ? 'todos' : proj.name
                        )
                      }
                      className="cursor-pointer transition-colors hover:bg-[#18181B]"
                    >
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-1.5 font-medium text-[#FAFAFA]">
                          <span>{proj.name}</span>
                          <ExternalLink className="h-3 w-3 text-[#71717A]" />
                        </div>
                        <span className="font-tabular text-[11px] text-[#71717A]">
                          {proj.slug}
                        </span>
                      </td>
                      <td className="font-tabular px-3 py-3 text-right font-semibold text-[#38BDF8]">
                        {formatNumberBR(proj.siteVisits)}
                      </td>
                      <td
                        className={`font-tabular px-3 py-3 text-right text-xs font-medium ${
                          delta >= 0 ? 'text-[#A3E635]' : 'text-[#FB7185]'
                        }`}
                      >
                        {delta >= 0 ? '+' : ''}
                        {delta}%
                      </td>
                      <td className="font-tabular px-3 py-3 text-right font-semibold text-[#A3E635]">
                        {formatNumberBR(proj.freeTrials)}
                      </td>
                      <td className="font-tabular px-3 py-3 text-right text-xs text-[#A78BFA]">
                        {conv}%
                      </td>
                      <td className="font-tabular py-3 pl-3 text-right text-xs text-[#A1A1AA]">
                        {proj.avgTimeOnPage}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Campaigns Table */}
      <div className="rounded-lg border border-[#222226] bg-[#141417]">
        <div className="flex items-center justify-between border-b border-[#222226] px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-[#FAFAFA]">
              Campanhas de ADS e Fontes de Tráfego
            </h3>
            <p className="text-xs text-[#71717A]">
              Controle de verba, cliques, entradas no site e conversão para teste grátis
            </p>
          </div>
          <span className="font-tabular text-xs text-[#71717A]">
            {filteredCampaigns.length} campanhas
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead className="border-b border-[#222226] bg-[#0E0E11] text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
              <tr>
                <th className="px-4 py-3">Campanha</th>
                <th className="px-4 py-3">Canal</th>
                <th className="px-4 py-3">Projeto</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Investimento</th>
                <th className="px-4 py-3 text-right">Entradas</th>
                <th className="px-4 py-3 text-right">Teste Grátis</th>
                <th className="px-4 py-3 text-right">Taxa</th>
                <th className="px-4 py-3 text-right">Custo/Teste</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#222226]">
              {filteredCampaigns.map((camp) => {
                const rate =
                  camp.siteVisits > 0
                    ? ((camp.freeTrials / camp.siteVisits) * 100).toFixed(1)
                    : '0.0';
                const cpa =
                  camp.freeTrials > 0 && camp.spend > 0
                    ? formatBRL(Math.round(camp.spend / camp.freeTrials))
                    : '—';

                return (
                  <tr
                    key={camp.id}
                    className="transition-colors hover:bg-[#18181B]"
                  >
                    <td className="px-4 py-3 font-medium text-[#FAFAFA]">
                      <div className="flex items-center gap-1.5">
                        <span>{camp.name}</span>
                        <ArrowUpRight className="h-3 w-3 text-[#71717A]" />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[#E4E4E7]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: CHANNEL_COLORS[camp.channel] }}
                        />
                        {camp.channel}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-[#A1A1AA]">
                      {camp.project}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onToggleCampaignStatus(camp.id)}
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                          camp.status === 'ativa'
                            ? 'bg-[#A3E635]/15 text-[#BEF264] hover:bg-[#A3E635]/25'
                            : 'bg-[#18181B] text-[#71717A] hover:text-[#FAFAFA]'
                        }`}
                      >
                        {camp.status === 'ativa' ? (
                          <PlayCircle className="h-3 w-3" />
                        ) : (
                          <PauseCircle className="h-3 w-3" />
                        )}
                        {camp.status === 'ativa' ? 'Ativa' : 'Pausada'}
                      </button>
                    </td>
                    <td className="font-tabular px-4 py-3 text-right text-xs text-[#FBBF24]">
                      {camp.spend > 0 ? formatBRL(camp.spend) : 'Orgânico'}
                    </td>
                    <td className="font-tabular px-4 py-3 text-right font-medium text-[#38BDF8]">
                      {formatNumberBR(camp.siteVisits)}
                    </td>
                    <td className="font-tabular px-4 py-3 text-right font-semibold text-[#A3E635]">
                      {formatNumberBR(camp.freeTrials)}
                    </td>
                    <td className="font-tabular px-4 py-3 text-right text-xs text-[#A78BFA]">
                      {rate}%
                    </td>
                    <td className="font-tabular px-4 py-3 text-right text-xs text-[#A1A1AA]">
                      {cpa}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
