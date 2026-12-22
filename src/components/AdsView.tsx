import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  ExternalLink,
  Globe,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { AdCampaign, AdChannel, ProjectTraffic } from '../types/crm';
import { formatBRL } from '../data/initialData';
import { buildTrackingSnippet } from '../lib/trackingSnippet';

export interface RegisterProjectInput {
  name?: string;
  url?: string;
  slug?: string;
}

export interface RegisterProjectResult {
  ok: boolean;
  project: ProjectTraffic | null;
  error: string | null;
}

export interface DeleteProjectResult {
  ok: boolean;
  error: string | null;
}

interface AdsViewProps {
  campaigns: AdCampaign[];
  projects: ProjectTraffic[];
  /** true quando a telemetria vem de eventos reais (POST /api/track). */
  hasRealEvents: boolean;
  /** true quando há sites cadastrados em POST /api/ads/projects (mesmo sem visitas ainda). */
  hasRegisteredProjects: boolean;
  onRefreshTraffic: () => Promise<void>;
  onRegisterProject: (input: RegisterProjectInput) => Promise<RegisterProjectResult>;
  onDeleteProject: (slug: string) => Promise<DeleteProjectResult>;
  onToggleCampaignStatus: (campaignId: string) => void;
  onCreateCampaign: (campaign: Omit<AdCampaign, 'id'>) => void;
}

/** Aceita "belacore.com.br" sem esquema e devolve uma URL http(s) válida, ou null. */
function normalizeSiteUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname.includes('.')) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Sugere o nome a partir do domínio: https://www.belacore.com.br/ → "Belacore". */
function suggestNameFromUrl(raw: string): string {
  const url = normalizeSiteUrl(raw);
  if (!url) return '';
  const host = new URL(url).hostname.replace(/^www\./, '');
  const label = host.split('.')[0] ?? '';
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : '';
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
  hasRegisteredProjects,
  onRefreshTraffic,
  onRegisterProject,
  onDeleteProject,
  onToggleCampaignStatus,
  onCreateCampaign,
}) => {
  const [selectedProject, setSelectedProject] = useState<string>('todos');
  const [showNewForm, setShowNewForm] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Sites reais (cadastrados ou com eventos) habilitam Código e Remover; a demonstração não.
  const projectsFromServer = hasRealEvents || hasRegisteredProjects;

  const [showRegister, setShowRegister] = useState(false);
  const [siteUrl, setSiteUrl] = useState('');
  const [siteName, setSiteName] = useState('');
  const [siteNameTouched, setSiteNameTouched] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);

  const [codeTarget, setCodeTarget] = useState<{ slug: string; name: string } | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'ok' | 'fail'>('idle');
  const [removingSlug, setRemovingSlug] = useState<string | null>(null);

  const snippet = useMemo(
    () => (codeTarget ? buildTrackingSnippet({ slug: codeTarget.slug, name: codeTarget.name }) : null),
    [codeTarget]
  );

  useEffect(() => {
    if (copyState !== 'ok') return;
    const timer = setTimeout(() => setCopyState('idle'), 2000);
    return () => clearTimeout(timer);
  }, [copyState]);

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = normalizeSiteUrl(siteUrl);
    if (!url) {
      setRegisterError('Informe uma URL válida, ex.: https://www.seusite.com.br/');
      return;
    }
    setRegistering(true);
    setRegisterError(null);
    try {
      const result = await onRegisterProject({
        url,
        name: siteName.trim() || suggestNameFromUrl(url) || undefined,
      });
      if (!result.ok || !result.project) {
        setRegisterError(result.error ?? 'Não foi possível registrar o site. Tente de novo.');
        return;
      }
      setCodeTarget({ slug: result.project.slug, name: result.project.name });
      setCopyState('idle');
      setSiteUrl('');
      setSiteName('');
      setSiteNameTouched(false);
      setShowRegister(false);
    } finally {
      setRegistering(false);
    }
  };

  const handleToggleCode = (proj: ProjectTraffic) => {
    setCopyState('idle');
    setCodeTarget((curr) =>
      curr?.slug === proj.slug ? null : { slug: proj.slug, name: proj.name }
    );
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopyState('ok');
    } catch {
      setCopyState('fail');
    }
  };

  const handleDeleteProject = async (proj: ProjectTraffic) => {
    if (!window.confirm(`Remover "${proj.name}" da lista de sites monitorados?`)) return;
    setRemovingSlug(proj.slug);
    try {
      const result = await onDeleteProject(proj.slug);
      if (result.ok && codeTarget?.slug === proj.slug) setCodeTarget(null);
    } finally {
      setRemovingSlug(null);
    }
  };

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
    <div className="h-full overflow-y-auto px-4 py-4 space-y-4 sm:px-6 sm:py-5 sm:space-y-6">
      {/* Filter & Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#71717A]">Projeto:</span>
          <div className="flex max-w-full items-center overflow-x-auto rounded-md border border-[#27272A] bg-[#141417] p-0.5 sm:inline-flex">
            <button
              type="button"
              onClick={() => setSelectedProject('todos')}
              className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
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
                className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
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
              : hasRegisteredProjects
                ? 'Aguardando primeiras visitas'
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
            onClick={() => {
              setShowRegister((v) => !v);
              setRegisterError(null);
            }}
            aria-expanded={showRegister}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#27272A] bg-[#141417] px-3 text-xs font-medium text-[#FAFAFA] hover:border-[#A3E635]/50 hover:text-[#A3E635]"
          >
            <Globe className="h-3.5 w-3.5" />
            + Registrar site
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

      {/* Inline Register Site Form */}
      {showRegister && (
        <form
          onSubmit={(e) => void handleRegisterSubmit(e)}
          className="flex flex-wrap items-end gap-3 rounded-lg border border-[#222226] bg-[#141417] p-4"
        >
          <label className="flex min-w-[220px] flex-1 flex-col gap-1">
            <span className="text-[11px] font-medium text-[#71717A]">URL do site</span>
            <input
              type="text"
              inputMode="url"
              required
              value={siteUrl}
              onChange={(e) => {
                setSiteUrl(e.target.value);
                if (!siteNameTouched) setSiteName(suggestNameFromUrl(e.target.value));
              }}
              placeholder="https://www.belacore.com.br/"
              className="h-9 rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] placeholder:text-[#71717A] focus:border-[#A3E635] focus:outline-none"
            />
          </label>
          <label className="flex w-[200px] flex-col gap-1">
            <span className="text-[11px] font-medium text-[#71717A]">Nome do site</span>
            <input
              type="text"
              value={siteName}
              onChange={(e) => {
                setSiteName(e.target.value);
                setSiteNameTouched(true);
              }}
              placeholder="Belacore"
              className="h-9 rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] placeholder:text-[#71717A] focus:border-[#A3E635] focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={registering}
            className="h-9 rounded-md bg-[#A3E635] px-3 text-xs font-semibold text-[#09090B] hover:bg-[#BEF264] disabled:opacity-50"
          >
            {registering ? 'Registrando…' : 'Registrar e gerar código'}
          </button>
          {registerError && (
            <p role="alert" className="w-full text-xs text-[#FB7185]">
              {registerError}
            </p>
          )}
        </form>
      )}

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
                  {projectsFromServer && (
                    <th className="pb-2.5 pl-3 text-right">Instalação</th>
                  )}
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
                      {projectsFromServer && (
                        <td className="py-3 pl-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleCode(proj);
                              }}
                              aria-expanded={codeTarget?.slug === proj.slug}
                              className={`inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors ${
                                codeTarget?.slug === proj.slug
                                  ? 'bg-[#A3E635]/15 text-[#BEF264]'
                                  : 'text-[#A1A1AA] hover:text-[#A3E635]'
                              }`}
                            >
                              <Code2 className="h-3.5 w-3.5" />
                              Código
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDeleteProject(proj);
                              }}
                              disabled={removingSlug === proj.slug}
                              aria-label={`Remover ${proj.name}`}
                              title="Remover site"
                              className="inline-flex h-7 w-7 items-center justify-center rounded text-[#71717A] transition-colors hover:text-[#FB7185] disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {codeTarget && snippet && (
            <div className="mt-4 rounded-md border border-[#27272A] bg-[#0E0E11] p-4">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#FAFAFA]">
                    Código de instalação: {codeTarget.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#71717A]">
                    {snippet.mode === 'supabase'
                      ? 'Cole dentro do head do site. As visitas vão direto ao Supabase, 24h por dia, mesmo com o CRM fechado.'
                      : 'Supabase não configurado neste CRM: o script envia para /api/track. Só funciona se o site alcançar este CRM por uma URL pública.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyCode(snippet.code)}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-[#A3E635] px-3 text-xs font-semibold text-[#09090B] hover:bg-[#BEF264]"
                >
                  {copyState === 'ok' ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copyState === 'ok' ? 'Copiado!' : 'Copiar código'}
                </button>
              </div>
              <pre className="max-h-64 overflow-auto rounded-md bg-[#09090B] p-3 text-[11px] leading-relaxed text-[#E4E4E7]">
                <code>{snippet.code}</code>
              </pre>
              {copyState === 'fail' && (
                <p role="alert" className="mt-2 text-[11px] text-[#FB7185]">
                  Não foi possível copiar. Selecione o código e copie manualmente.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Campaigns Table */}
      <div className="rounded-lg border border-[#222226] bg-[#141417]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222226] px-4 py-3 sm:px-5 sm:py-3.5">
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
