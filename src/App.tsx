import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bot, Menu, Plus, RotateCcw, X } from 'lucide-react';
import type {
  AdCampaign,
  ClientCard,
  CrmActivity,
  NavSection,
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
import { AdsView } from './components/AdsView';
import { ClientDrawer } from './components/ClientDrawer';
import { NewClientModal } from './components/NewClientModal';
import { AgentPanel } from './components/AgentPanel';

const STORAGE_KEYS = {
  clients: 'vertice_crm_clients_v1',
  activities: 'vertice_crm_activities_v1',
  adCampaigns: 'labthec_crm_ad_campaigns_v1',
  projectTraffic: 'labthec_crm_project_traffic_v1',
  sidebarCollapsed: 'vertice_crm_sidebar_collapsed_v1',
  agentMode: 'vertice_crm_agent_mode_v1',
};

const SECTION_TITLES: Record<NavSection, string> = {
  funil: 'Funil de Vendas',
  clientes: 'Clientes',
  atividades: 'Atividades',
  relatorios: 'Relatórios',
  ads: 'ADS & Tráfego',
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
  const [clients, setClients] = useState<ClientCard[]>(() =>
    loadFromStorage(STORAGE_KEYS.clients, INITIAL_CLIENTS)
  );
  const [activities, setActivities] = useState<CrmActivity[]>(() =>
    loadFromStorage(STORAGE_KEYS.activities, INITIAL_ACTIVITIES)
  );
  const [adCampaigns, setAdCampaigns] = useState<AdCampaign[]>(() =>
    loadFromStorage(STORAGE_KEYS.adCampaigns, INITIAL_AD_CAMPAIGNS)
  );
  const [projectTraffic] = useState<ProjectTraffic[]>(() =>
    loadFromStorage(STORAGE_KEYS.projectTraffic, INITIAL_PROJECT_TRAFFIC)
  );
  const [activeSection, setActiveSection] = useState<NavSection>('funil');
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

  const handleStageCommitted = useCallback(
    (
      clientId: string,
      _fromStageId: StageId,
      toStageId: StageId,
      previousSnapshot: ClientCard[]
    ) => {
      const client = previousSnapshot.find((c) => c.id === clientId);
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
    setClients(toast.previousClients);
    setToast(null);
  };

  const handleSaveClient = (updated: ClientCard) => {
    setClients((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c))
    );
  };

  const handleDeleteClient = (clientId: string) => {
    setClients((prev) => prev.filter((c) => c.id !== clientId));
    setActivities((prev) => prev.filter((a) => a.clientId !== clientId));
    setSelectedClientId(null);
  };

  const handleAddNote = (clientId: string, content: string) => {
    const note = {
      id: `note-${Date.now()}`,
      authorId: CURRENT_USER.id,
      content,
      createdAt: nowFormatted(),
    };
    setClients((prev) =>
      prev.map((c) =>
        c.id === clientId ? { ...c, notes: [note, ...c.notes] } : c
      )
    );
  };

  const handleCreateClient = (
    data: Omit<ClientCard, 'id' | 'createdAt' | 'notes'>
  ) => {
    const created: ClientCard = {
      ...data,
      id: `cli-${Date.now().toString().slice(-5)}`,
      createdAt: new Date().toISOString().slice(0, 10),
      notes: [],
    };
    setClients((prev) => [created, ...prev]);
  };

  const handleChangeStageFromTable = (clientId: string, stageId: StageId) => {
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
      prev.map((a) =>
        a.id === activityId ? { ...a, completed: !a.completed } : a
      )
    );
  };

  const handleCreateActivity = (
    data: Omit<CrmActivity, 'id' | 'completed'>
  ) => {
    const created: CrmActivity = {
      ...data,
      id: `act-${Date.now().toString().slice(-5)}`,
      completed: false,
    };
    setActivities((prev) => [created, ...prev]);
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
        break;
      }
      case 'create_client': {
        if (!p.company || !p.contactName || !p.stageId) return;
        const created: ClientCard = {
          id: `cli-${Date.now().toString().slice(-5)}`,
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
          createdAt: new Date().toISOString().slice(0, 10),
          notes: [],
        };
        setClients((prev) => [created, ...prev]);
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
        break;
      }
      case 'add_client_note': {
        if (!p.clientId || !p.noteContent) return;
        const note = {
          id: `note-${Date.now()}`,
          authorId: CURRENT_USER.id,
          content: p.noteContent,
          createdAt: nowFormatted(),
        };
        setClients((prev) =>
          prev.map((c) =>
            c.id === p.clientId ? { ...c, notes: [note, ...c.notes] } : c
          )
        );
        break;
      }
      case 'create_activity': {
        if (!p.clientId || !p.activityTitle || !p.activityType || !p.dueDate)
          return;
        const created: CrmActivity = {
          id: `act-${Date.now().toString().slice(-5)}`,
          clientId: p.clientId,
          title: p.activityTitle,
          type: p.activityType,
          dueDate: p.dueDate,
          ownerId: p.ownerId || CURRENT_USER.id,
          completed: false,
        };
        setActivities((prev) => [created, ...prev]);
        break;
      }
      case 'complete_activity': {
        if (!p.activityId) return;
        setActivities((prev) =>
          prev.map((a) =>
            a.id === p.activityId ? { ...a, completed: true } : a
          )
        );
        break;
      }
      case 'delete_client': {
        if (!p.clientId) return;
        setClients((prev) => prev.filter((c) => c.id !== p.clientId));
        setActivities((prev) => prev.filter((a) => a.clientId !== p.clientId));
        setSelectedClientId((curr) => (curr === p.clientId ? null : curr));
        break;
      }
    }
  }, []);

  const handleSendAgentMessage = async (text: string) => {
    const userMsg: AgentChatMessage = {
      id: `msg-${Date.now()}`,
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
          currentDate: new Date().toISOString().slice(0, 10),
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
        id: `msg-${Date.now() + 1}`,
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
          id: `msg-${Date.now() + 1}`,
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
    setClients((prev) =>
      prev.map((c) =>
        c.id === op.payload.clientId
          ? { ...c, stageId: op.payload.previousStageId! }
          : c
      )
    );
  };

  const handleToggleCampaignStatus = (campaignId: string) => {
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
      id: `camp-${Date.now().toString().slice(-5)}`,
    };
    setAdCampaigns((prev) => [created, ...prev]);
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#F8FAFC] text-[#0F172A]">
      {/* Sidebar */}
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        counts={{
          funil: clients.length,
          clientes: clients.length,
          atividades: pendingActivitiesCount,
          relatorios: 0,
          ads: adCampaigns.filter((c) => c.status === 'ativa').length,
        }}
        closedWonValue={closedWonValue}
        monthlyGoal={MONTHLY_GOAL}
        currentUser={CURRENT_USER}
      />

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#E2E8F0] bg-white px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu"
              className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2 text-[13px] truncate">
              <span className="font-medium text-[#64748B]">LabThec Magalhães</span>
              <span className="text-[#CBD5E1]">/</span>
              <h1 className="font-semibold text-[#0F172A] truncate">
                {SECTION_TITLES[activeSection]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setAgentOpen((o) => !o)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${
                agentOpen
                  ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-[#E2E8F0] bg-white text-[#334155] hover:border-[#CBD5E1] hover:text-[#0F172A]'
              }`}
            >
              <Bot className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>Agente IA</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setNewClientModal({ open: true, stageId: 'prospeccao' })
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#2563EB] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Novo cliente</span>
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 overflow-hidden">
          {activeSection === 'funil' && (
            <KanbanBoard
              clients={clients}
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
              onSelectClient={(c) => setSelectedClientId(c.id)}
              onChangeStage={handleChangeStageFromTable}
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

      {/* Undo Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-[#334155] bg-[#0F172A] px-4 py-2.5 text-xs text-white shadow-lg"
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={handleUndoToast}
            className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 font-medium text-white hover:bg-white/20"
          >
            <RotateCcw className="h-3 w-3" />
            Desfazer
          </button>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Fechar aviso"
            className="text-[#94A3B8] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
