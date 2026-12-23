import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Menu, Plus, RotateCcw, Search, X } from 'lucide-react';
import type {
  AdCampaign,
  ClientCard,
  CrmActivity,
  NavSection,
  Owner,
  ProjectTraffic,
  StageId,
} from './types/crm';
import type {
  AgentChatMessage,
  AgentExecutionMode,
  AgentOperation,
} from './types/agent';
import {
  CURRENT_USER,
  INITIAL_ACTIVITIES,
  INITIAL_AD_CAMPAIGNS,
  INITIAL_CLIENTS,
  INITIAL_PROJECT_TRAFFIC,
  MONTHLY_GOAL,
  OWNERS,
  getStageTitle,
} from './data/initialData';
import { Sidebar } from './components/Sidebar';
import { KanbanBoard } from './components/KanbanBoard';
import { ClientsTableView } from './components/ClientsTableView';
import { ActivitiesView } from './components/ActivitiesView';
import { ReportsView } from './components/ReportsView';
import {
  AdsView,
  type DeleteProjectResult,
  type RegisterProjectInput,
  type RegisterProjectResult,
} from './components/AdsView';
import { ClientDrawer } from './components/ClientDrawer';
import { NewClientModal } from './components/NewClientModal';
import { AgentPanel } from './components/AgentPanel';
import { LoginScreen } from './components/LoginScreen';
import { MyDayView, type DayScope } from './components/MyDayView';
import { CommandPalette } from './components/CommandPalette';
import { WhatsAppModal } from './components/WhatsAppModal';
import { canonicalPhone } from './lib/whatsapp';
import { makeId } from './lib/ids';
import { loadMonthlyGoal, saveMonthlyGoal } from './lib/goal';
import { addDaysISO, todayISO } from './lib/dates';
import { RadarView } from './components/RadarView';
import {
  buildRadarNote,
  getRadarInfo,
  splitNewProspects,
  type RadarProspect,
} from './lib/radar';
import { getDayPlan } from './lib/followups';
import {
  deleteClientInSupabase,
  fetchAdCampaignsFromSupabase,
  fetchCrmDataFromSupabase,
  fetchProjectTrafficFromSupabase,
  insertNoteInSupabase,
  isSupabaseConfigured,
  registerDedupInBackground,
  supabase,
  updateActivityCompletedInSupabase,
  updateClientFieldsInSupabase,
  updateClientStageInSupabase,
  upsertActivityInSupabase,
  upsertAdCampaignInSupabase,
  upsertClientInSupabase,
} from './lib/supabase';

/** Resposta de GET /api/ads/traffic (contrato do back-end). */
interface AdsTrafficResponse {
  source: 'supabase' | 'memory';
  hasRealEvents: boolean;
  hasRegisteredProjects?: boolean;
  projects: ProjectTraffic[];
}

/** Resposta de POST /api/ads/projects (contrato do back-end). */
interface AdsProjectResponse {
  ok: boolean;
  project?: ProjectTraffic;
  stored?: 'supabase' | 'memory';
  error?: string;
}

/** Evento de GET /api/whatsapp/events (contrato do back-end). */
interface WhatsAppEvent {
  id: string;
  phone: string;
  normalizedPhone: string;
  message: string;
  senderName: string;
  matchedClientId: string | null;
  movedToQualificacao: boolean;
  receivedAt: string;
  noteContent: string;
  persisted: boolean;
}

const WHATSAPP_POLL_MS = 15_000;
// IDs de eventos já aplicados ficam salvos: um reload não reaplica uma resposta antiga
const WHATSAPP_PROCESSED_KEY = 'labthec_crm_wa_processed_v1';

const STORAGE_KEYS = {
  authUser: 'labthec_crm_auth_user_v1',
  clients: 'vertice_crm_clients_v1',
  activities: 'vertice_crm_activities_v1',
  adCampaigns: 'labthec_crm_ad_campaigns_v1',
  projectTraffic: 'labthec_crm_project_traffic_v1',
  sidebarCollapsed: 'vertice_crm_sidebar_collapsed_v1',
  agentMode: 'vertice_crm_agent_mode_v1',
};

const SECTION_TITLES: Record<NavSection, string> = {
  hoje: 'Meu dia',
  funil: 'Funil de Vendas',
  clientes: 'Clientes',
  radar: 'Radar de Leads',
  atividades: 'Atividades',
  relatorios: 'Relatórios',
  ads: 'Analytics',
};

interface UndoToastState {
  message: string;
  previousClients: ClientCard[];
}

function nowFormatted(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function App() {
  const [authUser, setAuthUser] = useState<Owner | null>(() =>
    loadFromStorage<Owner | null>(STORAGE_KEYS.authUser, null)
  );
  const [clients, setClients] = useState<ClientCard[]>(() =>
    loadFromStorage(STORAGE_KEYS.clients, INITIAL_CLIENTS)
  );
  const [activities, setActivities] = useState<CrmActivity[]>(() =>
    loadFromStorage(STORAGE_KEYS.activities, INITIAL_ACTIVITIES)
  );
  const [adCampaigns, setAdCampaigns] = useState<AdCampaign[]>(() =>
    loadFromStorage(STORAGE_KEYS.adCampaigns, INITIAL_AD_CAMPAIGNS)
  );
  const [projectTraffic, setProjectTraffic] = useState<ProjectTraffic[]>(() =>
    loadFromStorage(STORAGE_KEYS.projectTraffic, INITIAL_PROJECT_TRAFFIC)
  );
  const [hasRealEvents, setHasRealEvents] = useState(false);
  const [hasRegisteredProjects, setHasRegisteredProjects] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const clientsRef = useRef(clients);
  const waSinceRef = useRef<string | null>(null);
  const waProcessedRef = useRef<Set<string>>(
    new Set(loadFromStorage<string[]>(WHATSAPP_PROCESSED_KEY, []))
  );
  const [activeSection, setActiveSection] = useState<NavSection>('hoje');
  const [today, setToday] = useState<string>(() => todayISO());
  const [monthlyGoal, setMonthlyGoal] = useState<number>(() => loadMonthlyGoal(MONTHLY_GOAL));
  const [dayScope, setDayScope] = useState<DayScope>('meus');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [whatsAppClientId, setWhatsAppClientId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    loadFromStorage(STORAGE_KEYS.sidebarCollapsed, false)
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [newClientModal, setNewClientModal] = useState<{
    open: boolean;
    stageId: StageId;
  }>({ open: false, stageId: 'prospeccao' });

  const [agentOpen, setAgentOpen] = useState(false);
  const [agentMode, setAgentMode] = useState<AgentExecutionMode>(() =>
    loadFromStorage(STORAGE_KEYS.agentMode, 'auto')
  );
  const [agentMessages, setAgentMessages] = useState<AgentChatMessage[]>([]);
  const [agentLoading, setAgentLoading] = useState(false);
  const [agentDraftPrompt, setAgentDraftPrompt] = useState('');

  const [toast, setToast] = useState<UndoToastState | null>(null);

  useEffect(() => {
    if (authUser) {
      localStorage.setItem(STORAGE_KEYS.authUser, JSON.stringify(authUser));
    } else {
      localStorage.removeItem(STORAGE_KEYS.authUser);
    }
  }, [authUser]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        const u = data.session.user;
        const name = (u.user_metadata?.full_name as string) || u.email?.split('@')[0] || 'Usuário';
        const initials = name
          .split(/\s+/)
          .map((p) => p[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();
        setAuthUser({
          id: u.id,
          name,
          shortName: name.split(' ')[0],
          role: (u.user_metadata?.role as string) || 'Prospecção B2B',
          email: u.email ?? '',
          avatarUrl: '',
          initials,
        });
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        setAuthUser(null);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!authUser || !isSupabaseConfigured) return;
    fetchCrmDataFromSupabase().then(({ clients: remoteClients, activities: remoteActivities }) => {
      if (remoteClients && remoteClients.length > 0) setClients(remoteClients);
      if (remoteActivities && remoteActivities.length > 0) setActivities(remoteActivities);
    });
    // campanhas remotas; o efeito de localStorage abaixo guarda o fallback local
    fetchAdCampaignsFromSupabase().then((remoteCampaigns) => {
      if (remoteCampaigns && remoteCampaigns.length > 0) setAdCampaigns(remoteCampaigns);
    });
  }, [authUser]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.projectTraffic, JSON.stringify(projectTraffic));
  }, [projectTraffic]);

  useEffect(() => {
    clientsRef.current = clients;
  }, [clients]);

  /** Busca a telemetria real (GET /api/ads/traffic); sem eventos reais cai no Supabase e depois na demonstração. */
  const refreshTraffic = useCallback(async (): Promise<void> => {
    let data: AdsTrafficResponse | null = null;
    try {
      const res = await fetch('/api/ads/traffic');
      if (res.ok) data = (await res.json()) as AdsTrafficResponse;
    } catch {
      // servidor indisponível: mantém o que está na tela
    }
    if (!data) return;

    const hasServerProjects = Array.isArray(data.projects) && data.projects.length > 0;
    if (hasServerProjects && (data.hasRealEvents || data.hasRegisteredProjects)) {
      setProjectTraffic(data.projects);
      setHasRealEvents(Boolean(data.hasRealEvents));
      setHasRegisteredProjects(Boolean(data.hasRegisteredProjects));
      return;
    }

    setHasRealEvents(false);
    setHasRegisteredProjects(false);
    const remote = isSupabaseConfigured ? await fetchProjectTrafficFromSupabase() : null;
    setProjectTraffic(remote && remote.length > 0 ? remote : INITIAL_PROJECT_TRAFFIC);
  }, []);

  /** Cadastra um site (POST /api/ads/projects) e atualiza a telemetria na tela. */
  const handleRegisterProject = useCallback(
    async (input: RegisterProjectInput): Promise<RegisterProjectResult> => {
      let res: Response;
      try {
        res = await fetch('/api/ads/projects', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
      } catch {
        return { ok: false, project: null, error: 'Servidor do CRM indisponível. Tente de novo em instantes.' };
      }
      const data = (await res.json().catch(() => null)) as AdsProjectResponse | null;
      if (!res.ok || !data?.ok || !data.project) {
        return {
          ok: false,
          project: null,
          error: data?.error || 'Não foi possível registrar o site. Tente de novo.',
        };
      }
      const project = data.project;
      setNotice(
        data.stored === 'memory'
          ? `Site ${project.name} registrado, mas só na memória do servidor: some ao reiniciar o CRM`
          : `Site ${project.name} registrado`
      );
      await refreshTraffic();
      return { ok: true, project, error: null };
    },
    [refreshTraffic]
  );

  /** Remove um site do monitoramento (DELETE /api/ads/projects/:slug). */
  const handleDeleteProject = useCallback(
    async (slug: string): Promise<DeleteProjectResult> => {
      let res: Response;
      try {
        res = await fetch(`/api/ads/projects/${encodeURIComponent(slug)}`, { method: 'DELETE' });
      } catch {
        const error = 'Servidor do CRM indisponível. Tente de novo em instantes.';
        setNotice(error);
        return { ok: false, error };
      }
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        const error = data?.error || 'Não foi possível remover o site.';
        setNotice(error);
        return { ok: false, error };
      }
      setNotice('Site removido do monitoramento');
      await refreshTraffic();
      return { ok: true, error: null };
    },
    [refreshTraffic]
  );

  useEffect(() => {
    if (authUser) void refreshTraffic();
  }, [authUser, refreshTraffic]);

  const isAdsTab = activeSection === 'ads';
  useEffect(() => {
    if (authUser && isAdsTab) void refreshTraffic();
  }, [isAdsTab, authUser, refreshTraffic]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  /**
   * Polling leve das respostas do WhatsApp: adiciona a nota, move prospecção → qualificação
   * e, se o Supabase estiver ligado e o servidor não tiver gravado, persiste a nota e a etapa.
   */
  useEffect(() => {
    if (!authUser) return;
    let cancelled = false;

    const poll = async () => {
      let events: WhatsAppEvent[] = [];
      try {
        const qs = waSinceRef.current ? `?since=${encodeURIComponent(waSinceRef.current)}` : '';
        const res = await fetch(`/api/whatsapp/events${qs}`);
        if (!res.ok) return;
        const data = (await res.json()) as { events?: WhatsAppEvent[] };
        events = data.events ?? [];
      } catch {
        return;
      }
      if (cancelled || events.length === 0) return;

      const latest = events.reduce((max, e) => (e.receivedAt > max ? e.receivedAt : max), '');
      if (latest) waSinceRef.current = latest;

      const fresh = events.filter((e) => !waProcessedRef.current.has(e.id));
      if (fresh.length === 0) return;
      localStorage.setItem(
        WHATSAPP_PROCESSED_KEY,
        JSON.stringify([...waProcessedRef.current, ...fresh.map((e) => e.id)].slice(-500))
      );

      const working = [...clientsRef.current];
      const changedNames: string[] = [];
      const pendingPersist: Array<() => void> = [];

      for (const ev of fresh) {
        waProcessedRef.current.add(ev.id);
        const idx = working.findIndex((c) =>
          ev.matchedClientId
            ? c.id === ev.matchedClientId
            : canonicalPhone(c.phone) !== '' && canonicalPhone(c.phone) === canonicalPhone(ev.phone)
        );
        if (idx === -1) continue;

        const client = working[idx];
        const text = (ev.noteContent ?? '').trim();
        const alreadyNoted = text !== '' && client.notes.some((n) => n.content === text);
        // qualquer resposta de lead em prospecção o leva para qualificação (o flag do servidor só existe com Supabase)
        const moveToQualificacao = client.stageId === 'prospeccao';
        const addNote = text !== '' && !alreadyNoted;
        if (!addNote && !moveToQualificacao) continue;

        const note = addNote
          ? { id: `note-wa-${ev.id}`, authorId: client.ownerId, content: text, createdAt: nowFormatted() }
          : null;
        const stageId = moveToQualificacao ? 'qualificacao' : client.stageId;
        working[idx] = {
          ...client,
          stageId,
          notes: note ? [note, ...client.notes] : client.notes,
        };
        changedNames.push(client.company);

        // grava só o que o servidor ainda não gravou (evita escrita dupla)
        const persistNote = isSupabaseConfigured && !ev.persisted && note !== null;
        const persistStage = isSupabaseConfigured && moveToQualificacao && !ev.movedToQualificacao;
        if (persistNote || persistStage) {
          const clientId = client.id;
          pendingPersist.push(() => {
            if (persistNote && note) void insertNoteInSupabase(clientId, note);
            if (persistStage) void updateClientStageInSupabase(clientId, 'qualificacao');
          });
        }
      }

      if (changedNames.length === 0) return;
      clientsRef.current = working;
      setClients(working);
      pendingPersist.forEach((persist) => persist());
      setNotice(
        changedNames.length === 1
          ? `${changedNames[0]} respondeu no WhatsApp`
          : `${changedNames.length} leads responderam no WhatsApp`
      );
    };

    void poll();
    const timer = window.setInterval(() => void poll(), WHATSAPP_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [authUser]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.clients, JSON.stringify(clients));
  }, [clients]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.activities, JSON.stringify(activities));
  }, [activities]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.adCampaigns, JSON.stringify(adCampaigns));
  }, [adCampaigns]);

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEYS.sidebarCollapsed,
      JSON.stringify(sidebarCollapsed)
    );
  }, [sidebarCollapsed]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.agentMode, JSON.stringify(agentMode));
  }, [agentMode]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) ?? null,
    [clients, selectedClientId]
  );

  const closedWonValue = useMemo(
    () =>
      clients
        .filter((c) => c.stageId === 'fechado')
        .reduce((sum, c) => sum + c.value, 0),
    [clients]
  );

  const pendingActivitiesCount = useMemo(
    () => activities.filter((a) => !a.completed).length,
    [activities]
  );

  // a data de "hoje" acompanha a virada do dia com a aba aberta
  useEffect(() => {
    const timer = window.setInterval(() => setToday(todayISO()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Ctrl+K / Cmd+K abre a busca rápida
  useEffect(() => {
    if (!authUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authUser]);

  // só quem existe na equipe tem "Meus"; no Supabase o id do login pode não ser um dono do CRM
  const currentOwnerId = useMemo(
    () => OWNERS.find((o) => o.id === authUser?.id)?.id ?? null,
    [authUser]
  );
  const dayOwnerId = dayScope === 'meus' && currentOwnerId ? currentOwnerId : undefined;
  const todayCount = useMemo(() => {
    const plan = getDayPlan(clients, activities, today, dayOwnerId);
    return plan.overdue.length + plan.dueToday.length;
  }, [clients, activities, today, dayOwnerId]);
  const radarCount = useMemo(
    () => clients.reduce((n, c) => (getRadarInfo(c) ? n + 1 : n), 0),
    [clients]
  );

  const whatsAppClient = useMemo(
    () => clients.find((c) => c.id === whatsAppClientId) ?? null,
    [clients, whatsAppClientId]
  );

  const handleChangeMonthlyGoal = (value: number) => {
    saveMonthlyGoal(value);
    setMonthlyGoal(loadMonthlyGoal(value));
  };

  const handleStageCommitted = useCallback(
    (
      clientId: string,
      _fromStageId: StageId,
      toStageId: StageId,
      previousSnapshot: ClientCard[]
    ) => {
      const client = previousSnapshot.find((c) => c.id === clientId);
      void updateClientStageInSupabase(clientId, toStageId);
      setToast({
        message: `${client?.company ?? 'Conta'} movida para ${getStageTitle(
          toStageId
        )}`,
        previousClients: previousSnapshot,
      });
    },
    []
  );

  const handleUndoToast = () => {
    if (!toast) return;
    // persiste no Supabase apenas as etapas que mudaram em relação ao estado atual
    for (const prev of toast.previousClients) {
      const current = clients.find((c) => c.id === prev.id);
      if (current && current.stageId !== prev.stageId) {
        void updateClientStageInSupabase(prev.id, prev.stageId);
      }
    }
    setClients(toast.previousClients);
    setToast(null);
  };

  const handleSaveClient = (updated: ClientCard) => {
    setClients((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c))
    );
    void upsertClientInSupabase(updated);
  };

  const handleDeleteClient = (clientId: string) => {
    setClients((prev) => prev.filter((c) => c.id !== clientId));
    setActivities((prev) => prev.filter((a) => a.clientId !== clientId));
    setSelectedClientId(null);
    void deleteClientInSupabase(clientId);
  };

  const handleAddNote = (clientId: string, content: string) => {
    const note = {
      id: makeId('note'),
      authorId: authUser?.id ?? CURRENT_USER.id,
      content,
      createdAt: nowFormatted(),
    };
    setClients((prev) =>
      prev.map((c) =>
        c.id === clientId ? { ...c, notes: [note, ...c.notes] } : c
      )
    );
    void insertNoteInSupabase(clientId, note);
  };

  const handleCreateClient = (
    data: Omit<ClientCard, 'id' | 'createdAt' | 'notes'>
  ) => {
    const created: ClientCard = {
      ...data,
      id: makeId('cli'),
      createdAt: todayISO(),
      notes: [],
    };
    setClients((prev) => [created, ...prev]);
    void upsertClientInSupabase(created);
    registerDedupInBackground(created.company, created.phone, created.id);
  };

  /** Cria os clientes aprovados na prévia do CSV e grava cada um (Supabase + deduplicação). */
  const handleImportClients = (list: Array<Omit<ClientCard, 'id' | 'createdAt' | 'notes'>>) => {
    if (list.length === 0) return;
    const created: ClientCard[] = list.map((data) => ({
      ...data,
      id: makeId('cli'),
      createdAt: todayISO(),
      notes: [],
    }));
    setClients((prev) => [...created, ...prev]);
    for (const client of created) {
      void upsertClientInSupabase(client);
      registerDedupInBackground(client.company, client.phone, client.id);
    }
    setNotice(
      created.length === 1 ? '1 cliente importado' : `${created.length} clientes importados`
    );
  };

  /**
   * Leads do Radar entram direto em Prospecção, sem repetir quem já está no funil.
   * A nota "[Radar] …" só é gravada depois que o cliente existe no banco (chave estrangeira).
   */
  const handleAddRadarProspects = (
    prospects: RadarProspect[]
  ): { created: number; existing: number } => {
    const { fresh, existing } = splitNewProspects(prospects, clientsRef.current);
    if (fresh.length === 0) return { created: 0, existing };

    const ownerId = currentOwnerId ?? OWNERS[0].id;
    const authorId = authUser?.id ?? CURRENT_USER.id;
    const stamp = nowFormatted();
    const created: ClientCard[] = fresh.map((p) => ({
      id: makeId('cli'),
      company: p.company,
      contactName: 'A definir',
      contactRole: '',
      email: '',
      phone: p.phone,
      segment: p.segment || 'Comércio local',
      value: 0,
      stageId: 'prospeccao',
      priority: 'media',
      ownerId,
      expectedClose: addDaysISO(todayISO(), 30),
      nextStep: 'Realizar contato inicial',
      createdAt: todayISO(),
      notes: [{ id: makeId('note'), authorId, content: buildRadarNote(p), createdAt: stamp }],
    }));

    clientsRef.current = [...created, ...clientsRef.current];
    setClients((prev) => [...created, ...prev]);
    for (const client of created) {
      void upsertClientInSupabase(client)
        .then(() => insertNoteInSupabase(client.id, client.notes[0]))
        .catch(() => {});
      registerDedupInBackground(client.company, client.phone, client.id);
    }
    setNotice(
      created.length === 1
        ? '1 lead do Radar adicionado em Prospecção'
        : `${created.length} leads do Radar adicionados em Prospecção`
    );
    return { created: created.length, existing };
  };

  /** O WhatsApp já foi aberto em outra aba (quem envia é o usuário); aqui só o registro opcional. */
  const handleWhatsAppOpened = (client: ClientCard, message: string, registerNote: boolean) => {
    if (!registerNote) return;
    const preview = message.length > 500 ? `${message.slice(0, 500)}…` : message;
    handleAddNote(client.id, `WhatsApp aberto com a mensagem: ${preview}`);
    setNotice(`Anotação registrada em ${client.company}`);
  };

  const handleChangeStageFromTable = (clientId: string, stageId: StageId) => {
    const target = clients.find((c) => c.id === clientId);
    if (target && target.stageId !== stageId) void updateClientStageInSupabase(clientId, stageId);
    setClients((prev) => {
      const snapshot = prev;
      const target = prev.find((c) => c.id === clientId);
      if (target && target.stageId !== stageId) {
        setToast({
          message: `${target.company} movida para ${getStageTitle(stageId)}`,
          previousClients: snapshot,
        });
      }
      return prev.map((c) => (c.id === clientId ? { ...c, stageId } : c));
    });
  };

  const handleToggleActivity = (activityId: string) => {
    setActivities((prev) =>
      prev.map((a) => {
        if (a.id !== activityId) return a;
        const next = { ...a, completed: !a.completed };
        void upsertActivityInSupabase(next);
        return next;
      })
    );
  };

  const handleCreateActivity = (
    data: Omit<CrmActivity, 'id' | 'completed'>
  ) => {
    const created: CrmActivity = {
      ...data,
      id: makeId('act'),
      completed: false,
    };
    setActivities((prev) => [created, ...prev]);
    void upsertActivityInSupabase(created);
  };

  const handleTriggerAgentForClient = (client: ClientCard) => {
    setAgentOpen(true);
    setAgentDraftPrompt(
      `Analise a conta ${client.company} (etapa atual: ${getStageTitle(
        client.stageId
      )}, valor: R$ ${client.value}) e sugira ou crie o próximo follow-up ideal.`
    );
  };

  const applyAgentOperation = useCallback((op: AgentOperation) => {
    const p = op.payload;
    switch (op.type) {
      case 'move_client_stage': {
        if (!p.clientId || !p.stageId) return;
        setClients((prev) =>
          prev.map((c) =>
            c.id === p.clientId
              ? {
                  ...c,
                  stageId: p.stageId!,
                  nextStep: p.nextStep ?? c.nextStep,
                }
              : c
          )
        );
        void updateClientStageInSupabase(p.clientId, p.stageId);
        if (p.nextStep) void updateClientFieldsInSupabase(p.clientId, { nextStep: p.nextStep });
        break;
      }
      case 'create_client': {
        if (!p.company || !p.contactName || !p.stageId) return;
        const created: ClientCard = {
          id: makeId('cli'),
          company: p.company,
          contactName: p.contactName,
          contactRole: p.contactRole || 'Decisor',
          email: p.email || '',
          phone: p.phone || '',
          segment: p.segment || 'Tecnologia',
          value: p.value ?? 0,
          stageId: p.stageId,
          priority: p.priority || 'media',
          ownerId: p.ownerId || CURRENT_USER.id,
          expectedClose: p.expectedClose || '2027-01-20',
          nextStep: p.nextStep || 'Realizar contato inicial',
          createdAt: todayISO(),
          notes: [],
        };
        setClients((prev) => [created, ...prev]);
        void upsertClientInSupabase(created);
        registerDedupInBackground(created.company, created.phone, created.id);
        break;
      }
      case 'update_client': {
        if (!p.clientId) return;
        setClients((prev) =>
          prev.map((c) =>
            c.id === p.clientId
              ? {
                  ...c,
                  value: p.value ?? c.value,
                  priority: p.priority ?? c.priority,
                  ownerId: p.ownerId ?? c.ownerId,
                  expectedClose: p.expectedClose ?? c.expectedClose,
                  nextStep: p.nextStep ?? c.nextStep,
                  email: p.email ?? c.email,
                  phone: p.phone ?? c.phone,
                }
              : c
          )
        );
        void updateClientFieldsInSupabase(p.clientId, {
          value: p.value,
          priority: p.priority,
          ownerId: p.ownerId,
          expectedClose: p.expectedClose,
          nextStep: p.nextStep,
          email: p.email,
          phone: p.phone,
        });
        break;
      }
      case 'add_client_note': {
        if (!p.clientId || !p.noteContent) return;
        const note = {
          id: makeId('note'),
          authorId: CURRENT_USER.id,
          content: p.noteContent,
          createdAt: nowFormatted(),
        };
        setClients((prev) =>
          prev.map((c) =>
            c.id === p.clientId ? { ...c, notes: [note, ...c.notes] } : c
          )
        );
        void insertNoteInSupabase(p.clientId, note);
        break;
      }
      case 'create_activity': {
        if (!p.clientId || !p.activityTitle || !p.activityType || !p.dueDate)
          return;
        const created: CrmActivity = {
          id: makeId('act'),
          clientId: p.clientId,
          title: p.activityTitle,
          type: p.activityType,
          dueDate: p.dueDate,
          ownerId: p.ownerId || CURRENT_USER.id,
          completed: false,
        };
        setActivities((prev) => [created, ...prev]);
        void upsertActivityInSupabase(created);
        break;
      }
      case 'complete_activity': {
        if (!p.activityId) return;
        setActivities((prev) =>
          prev.map((a) =>
            a.id === p.activityId ? { ...a, completed: true } : a
          )
        );
        void updateActivityCompletedInSupabase(p.activityId, true);
        break;
      }
      case 'delete_client': {
        if (!p.clientId) return;
        setClients((prev) => prev.filter((c) => c.id !== p.clientId));
        setActivities((prev) => prev.filter((a) => a.clientId !== p.clientId));
        setSelectedClientId((curr) => (curr === p.clientId ? null : curr));
        void deleteClientInSupabase(p.clientId);
        break;
      }
      case 'send_whatsapp_prospect': {
        if (!p.phone || !p.whatsappMessage) return;
        void fetch('/api/whatsapp/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: p.phone,
            message: p.whatsappMessage,
          }),
        })
          .then((r) => r.json())
          .then((data: { mode?: string; waUrl?: string }) => {
            if (data.mode === 'wa_me' && data.waUrl) {
              window.open(data.waUrl, '_blank', 'noopener,noreferrer');
            }
          })
          .catch(() => {});
        break;
      }
    }
  }, []);

  const handleSendAgentMessage = async (text: string) => {
    const userMsg: AgentChatMessage = {
      id: makeId('msg'),
      role: 'user',
      content: text,
      timestamp: nowFormatted().slice(11),
    };
    setAgentMessages((prev) => [...prev, userMsg]);
    setAgentLoading(true);

    try {
      const response = await fetch('/api/agent/operate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: agentMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          clients,
          activities,
          mode: agentMode,
          currentDate: todayISO(),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Erro ao consultar agente.');
      }

      const operations: AgentOperation[] = data.operations ?? [];
      for (const op of operations) {
        if (op.status === 'executed') {
          applyAgentOperation(op);
        }
      }

      const assistantMsg: AgentChatMessage = {
        id: makeId('msg'),
        role: 'assistant',
        content: data.reply || 'Concluído.',
        timestamp: nowFormatted().slice(11),
        operations,
      };
      setAgentMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Falha na comunicação com o servidor.';
      setAgentMessages((prev) => [
        ...prev,
        {
          id: makeId('msg'),
          role: 'assistant',
          content: `Não foi possível concluir: ${message}`,
          timestamp: nowFormatted().slice(11),
        },
      ]);
    } finally {
      setAgentLoading(false);
    }
  };

  const handleApproveOperation = (messageId: string, operationId: string) => {
    setAgentMessages((prev) =>
      prev.map((msg) => {
        if (msg.id !== messageId || !msg.operations) return msg;
        return {
          ...msg,
          operations: msg.operations.map((op) => {
            if (op.id !== operationId || op.status !== 'pending') return op;
            applyAgentOperation(op);
            return { ...op, status: 'executed' };
          }),
        };
      })
    );
  };

  const handleRejectOperation = (messageId: string, operationId: string) => {
    setAgentMessages((prev) =>
      prev.map((msg) => {
        if (msg.id !== messageId || !msg.operations) return msg;
        return {
          ...msg,
          operations: msg.operations.map((op) =>
            op.id === operationId && op.status === 'pending'
              ? { ...op, status: 'rejected' }
              : op
          ),
        };
      })
    );
  };

  const handleApproveAll = (messageId: string) => {
    setAgentMessages((prev) =>
      prev.map((msg) => {
        if (msg.id !== messageId || !msg.operations) return msg;
        return {
          ...msg,
          operations: msg.operations.map((op) => {
            if (op.status !== 'pending') return op;
            applyAgentOperation(op);
            return { ...op, status: 'executed' };
          }),
        };
      })
    );
  };

  const handleUndoMoveOperation = (op: AgentOperation) => {
    if (!op.payload.clientId || !op.payload.previousStageId) return;
    void updateClientStageInSupabase(op.payload.clientId, op.payload.previousStageId);
    setClients((prev) =>
      prev.map((c) =>
        c.id === op.payload.clientId
          ? { ...c, stageId: op.payload.previousStageId! }
          : c
      )
    );
  };

  const handleToggleCampaignStatus = (campaignId: string) => {
    const target = adCampaigns.find((c) => c.id === campaignId);
    if (target) {
      void upsertAdCampaignInSupabase({
        ...target,
        status: target.status === 'ativa' ? 'pausada' : 'ativa',
      });
    }
    setAdCampaigns((prev) =>
      prev.map((c) =>
        c.id === campaignId
          ? { ...c, status: c.status === 'ativa' ? 'pausada' : 'ativa' }
          : c
      )
    );
  };

  const handleCreateCampaign = (data: Omit<AdCampaign, 'id'>) => {
    const created: AdCampaign = {
      ...data,
      id: makeId('camp'),
    };
    setAdCampaigns((prev) => [created, ...prev]);
    void upsertAdCampaignInSupabase(created);
  };

  const handleLogout = async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    setAuthUser(null);
  };

  if (!authUser) {
    return <LoginScreen onAuthenticated={setAuthUser} />;
  }

  return (
    <div className="bg-hero-grid flex h-dvh w-full overflow-hidden text-[#FAFAFA]">
      {/* Sidebar */}
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        counts={{
          hoje: todayCount,
          funil: clients.length,
          clientes: clients.length,
          radar: radarCount,
          atividades: pendingActivitiesCount,
          relatorios: 0,
          ads: adCampaigns.filter((c) => c.status === 'ativa').length,
        }}
        closedWonValue={closedWonValue}
        monthlyGoal={monthlyGoal}
        onChangeMonthlyGoal={handleChangeMonthlyGoal}
        currentUser={authUser}
        onLogout={() => void handleLogout()}
      />

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#222226] bg-[#0E0E11] px-3 sm:px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu"
              className="rounded-md p-1.5 text-[#A1A1AA] hover:bg-[#18181B] hover:text-[#FAFAFA] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-[13px]">
              <span className="hidden font-medium text-[#71717A] sm:inline">
                LabThec Magalhães
              </span>
              <span className="hidden text-[#3F3F46] sm:inline">/</span>
              <h1 className="truncate font-semibold text-[#FAFAFA]">
                {SECTION_TITLES[activeSection]}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Busca rápida (Ctrl+K)"
              title="Busca rápida (Ctrl+K)"
              className="inline-flex h-9 select-none items-center gap-2 rounded-md border border-[#27272A] bg-[#141417] px-2.5 text-xs text-[#A1A1AA] transition-colors hover:border-[#3F3F46] hover:text-[#FAFAFA]"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Buscar…</span>
              <kbd className="hidden rounded border border-[#27272A] px-1.5 py-0.5 text-[10px] text-[#71717A] md:inline">
                Ctrl K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setAgentOpen((o) => !o)}
              aria-label="Agente IA"
              className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors sm:px-3 ${
                agentOpen
                  ? 'border-[#A3E635]/40 bg-[#A3E635]/12 text-[#BEF264]'
                  : 'border-[#27272A] bg-[#141417] text-[#E4E4E7] hover:border-[#3F3F46] hover:text-[#FAFAFA]'
              }`}
            >
              <Bot className="h-3.5 w-3.5 text-[#A3E635]" />
              <span className="hidden sm:inline">Agente IA</span>
              <span className="sm:hidden">IA</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setNewClientModal({ open: true, stageId: 'prospeccao' })
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#A3E635] px-2.5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#BEF264] sm:px-3.5"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Novo cliente</span>
              <span className="sm:hidden">Novo</span>
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 overflow-hidden">
          {activeSection === 'hoje' && (
            <MyDayView
              clients={clients}
              activities={activities}
              owners={OWNERS}
              today={today}
              currentOwnerId={currentOwnerId}
              scope={dayScope}
              onChangeScope={setDayScope}
              userName={authUser.shortName || authUser.name}
              onToggleActivity={handleToggleActivity}
              onCreateActivity={handleCreateActivity}
              onSelectClient={(c) => setSelectedClientId(c.id)}
              onWhatsApp={(c) => setWhatsAppClientId(c.id)}
            />
          )}
          {activeSection === 'funil' && (
            <KanbanBoard
              clients={clients}
              activities={activities}
              today={today}
              onWhatsApp={(c) => setWhatsAppClientId(c.id)}
              owners={OWNERS}
              onSetClients={setClients}
              onStageCommitted={handleStageCommitted}
              onSelectClient={(c) => setSelectedClientId(c.id)}
              onQuickAdd={(stageId) => setNewClientModal({ open: true, stageId })}
            />
          )}
          {activeSection === 'clientes' && (
            <ClientsTableView
              clients={clients}
              owners={OWNERS}
              defaultOwnerId={currentOwnerId ?? OWNERS[0].id}
              onSelectClient={(c) => setSelectedClientId(c.id)}
              onChangeStage={handleChangeStageFromTable}
              onWhatsApp={(c) => setWhatsAppClientId(c.id)}
              onImportClients={handleImportClients}
            />
          )}
          {activeSection === 'radar' && (
            <RadarView
              clients={clients}
              activities={activities}
              onAddProspects={handleAddRadarProspects}
              onReview={(c) => setSelectedClientId(c.id)}
            />
          )}
          {activeSection === 'atividades' && (
            <ActivitiesView
              activities={activities}
              clients={clients}
              owners={OWNERS}
              onToggleActivity={handleToggleActivity}
              onCreateActivity={handleCreateActivity}
              onSelectClient={(c) => setSelectedClientId(c.id)}
            />
          )}
          {activeSection === 'relatorios' && (
            <ReportsView clients={clients} owners={OWNERS} />
          )}
          {activeSection === 'ads' && (
            <AdsView
              campaigns={adCampaigns}
              projects={projectTraffic}
              hasRealEvents={hasRealEvents}
              hasRegisteredProjects={hasRegisteredProjects}
              onRefreshTraffic={refreshTraffic}
              onRegisterProject={handleRegisterProject}
              onDeleteProject={handleDeleteProject}
              onToggleCampaignStatus={handleToggleCampaignStatus}
              onCreateCampaign={handleCreateCampaign}
            />
          )}
        </main>
      </div>

      {/* Right Operational Agent Panel */}
      <AgentPanel
        open={agentOpen}
        onClose={() => setAgentOpen(false)}
        mode={agentMode}
        onChangeMode={setAgentMode}
        messages={agentMessages}
        loading={agentLoading}
        draftPrompt={agentDraftPrompt}
        onDraftPromptConsumed={() => setAgentDraftPrompt('')}
        onSendMessage={handleSendAgentMessage}
        onApproveOperation={handleApproveOperation}
        onRejectOperation={handleRejectOperation}
        onApproveAll={handleApproveAll}
        onUndoMoveOperation={handleUndoMoveOperation}
      />

      {/* Client Edit Drawer */}
      <ClientDrawer
        client={selectedClient}
        owners={OWNERS}
        onClose={() => setSelectedClientId(null)}
        onSave={handleSaveClient}
        onDelete={handleDeleteClient}
        onAddNote={handleAddNote}
        onTriggerAgent={handleTriggerAgentForClient}
        onWhatsApp={(c) => setWhatsAppClientId(c.id)}
      />

      {/* WhatsApp com modelos (abre o wa.me; quem envia é o usuário) */}
      <WhatsAppModal
        client={whatsAppClient}
        senderName={authUser.shortName || authUser.name}
        onClose={() => setWhatsAppClientId(null)}
        onOpened={handleWhatsAppOpened}
      />

      {/* Busca rápida Ctrl+K */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        clients={clients}
        onSelectClient={(c) => setSelectedClientId(c.id)}
        onGoToSection={setActiveSection}
        onNewClient={() => setNewClientModal({ open: true, stageId: 'prospeccao' })}
        onOpenAgent={() => setAgentOpen(true)}
      />

      {/* New Client Modal */}
      <NewClientModal
        open={newClientModal.open}
        initialStageId={newClientModal.stageId}
        owners={OWNERS}
        onClose={() =>
          setNewClientModal((prev) => ({ ...prev, open: false }))
        }
        onCreate={handleCreateClient}
      />

      {/* Aviso discreto de resposta do WhatsApp (sem desfazer) */}
      {notice && !toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-40 max-w-xs rounded-lg border border-[#27272A] bg-[#141417] px-3.5 py-2 text-xs text-[#E4E4E7] shadow-xl"
        >
          {notice}
        </div>
      )}

      {/* Undo Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-[#27272A] bg-[#141417] px-4 py-2.5 text-xs text-[#FAFAFA] shadow-2xl"
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={handleUndoToast}
            className="inline-flex items-center gap-1 rounded bg-[#A3E635] px-2 py-1 font-semibold text-[#09090B] hover:bg-[#BEF264]"
          >
            <RotateCcw className="h-3 w-3" />
            Desfazer
          </button>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Fechar aviso"
            className="text-[#71717A] hover:text-[#FAFAFA]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
