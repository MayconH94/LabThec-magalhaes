import type {
  ActivityType,
  AdCampaign,
  ClientCard,
  CrmActivity,
  Owner,
  PipelineStage,
  Priority,
  ProjectTraffic,
  StageId,
} from '../types/crm';

export const MONTHLY_GOAL = 450_000;

export const PIPELINE_STAGES: PipelineStage[] = [
  {
    id: 'prospeccao',
    title: 'Prospecção',
    description: 'Contas mapeadas e primeiro contato iniciado',
    probability: 15,
  },
  {
    id: 'qualificacao',
    title: 'Qualificação',
    description: 'Diagnóstico de dor, orçamento e decisor validados',
    probability: 35,
  },
  {
    id: 'proposta',
    title: 'Proposta Enviada',
    description: 'Escopo comercial e precificação formal apresentados',
    probability: 60,
  },
  {
    id: 'negociacao',
    title: 'Negociação',
    description: 'Revisão jurídica, SLA e termos finais de contrato',
    probability: 80,
  },
  {
    id: 'fechado',
    title: 'Fechado Ganho',
    description: 'Contrato assinado e onboarding liberado',
    probability: 100,
  },
];

export const OWNERS: Owner[] = [
  {
    id: 'owner-1',
    name: 'Marina Duarte',
    shortName: 'Marina D.',
    role: 'Head Comercial',
    email: 'marina@labthecmagalhaes.com.br',
    avatarUrl: '',
    initials: 'MD',
  },
  {
    id: 'owner-2',
    name: 'Rafael Costa',
    shortName: 'Rafael C.',
    role: 'Executivo Enterprise',
    email: 'rafael@labthecmagalhaes.com.br',
    avatarUrl: '',
    initials: 'RC',
  },
  {
    id: 'owner-3',
    name: 'Beatriz Almeida',
    shortName: 'Beatriz A.',
    role: 'Executiva Mid-Market',
    email: 'beatriz@labthecmagalhaes.com.br',
    avatarUrl: '',
    initials: 'BA',
  },
  {
    id: 'owner-4',
    name: 'Lucas Ferreira',
    shortName: 'Lucas F.',
    role: 'SDR Sênior',
    email: 'lucas@labthecmagalhaes.com.br',
    avatarUrl: '',
    initials: 'LF',
  },
];

export const CURRENT_USER = OWNERS[0];

export const INITIAL_CLIENTS: ClientCard[] = [
  {
    id: 'cli-1',
    company: 'Grupo Alvorada Logística',
    contactName: 'Henrique Tavares',
    contactRole: 'Diretor de Operações',
    email: 'henrique.tavares@alvoradalog.com.br',
    phone: '(11) 98412-3301',
    segment: 'Logística',
    value: 92000,
    stageId: 'negociacao',
    priority: 'alta',
    ownerId: 'owner-2',
    expectedClose: '2026-12-28',
    nextStep: 'Validar cláusula de SLA com jurídico até quinta',
    createdAt: '2026-11-10',
    notes: [
      {
        id: 'note-1',
        authorId: 'owner-2',
        content: 'Diretoria aprovou orçamento anual. Falta apenas revisão da minuta padrão.',
        createdAt: '2026-12-18 14:20',
      },
    ],
  },
  {
    id: 'cli-2',
    company: 'NorteSul Energia Solar',
    contactName: 'Camila Vasconcelos',
    contactRole: 'Gerente de Suprimentos',
    email: 'camila@nortesulenergia.com.br',
    phone: '(31) 99104-7782',
    segment: 'Energia',
    value: 68500,
    stageId: 'proposta',
    priority: 'alta',
    ownerId: 'owner-1',
    expectedClose: '2026-12-30',
    nextStep: 'Apresentar comparativo de ROI para o CFO',
    createdAt: '2026-11-18',
    notes: [
      {
        id: 'note-2',
        authorId: 'owner-1',
        content: 'Proposta v2 enviada com implantação em 2 fases.',
        createdAt: '2026-12-16 11:05',
      },
    ],
  },
  {
    id: 'cli-3',
    company: 'Kora Biotecnologia',
    contactName: 'Dr. Eduardo Mendes',
    contactRole: 'VP de Tecnologia',
    email: 'eduardo@korabio.com.br',
    phone: '(19) 99640-1120',
    segment: 'Saúde',
    value: 118000,
    stageId: 'fechado',
    priority: 'alta',
    ownerId: 'owner-2',
    expectedClose: '2026-12-15',
    nextStep: 'Kickoff de implantação agendado para janeiro',
    createdAt: '2026-10-22',
    notes: [
      {
        id: 'note-3',
        authorId: 'owner-2',
        content: 'Contrato assinado via DocuSign. Faturamento programado.',
        createdAt: '2026-12-15 17:45',
      },
    ],
  },
  {
    id: 'cli-4',
    company: 'Vanguarda Metalúrgica',
    contactName: 'Paulo Sérgio Rocha',
    contactRole: 'Coordenador Industrial',
    email: 'paulo.rocha@vanguardametal.com.br',
    phone: '(41) 98821-5490',
    segment: 'Indústria',
    value: 44000,
    stageId: 'qualificacao',
    priority: 'media',
    ownerId: 'owner-3',
    expectedClose: '2027-01-14',
    nextStep: 'Mapear integrações com ERP legado',
    createdAt: '2026-12-01',
    notes: [],
  },
  {
    id: 'cli-5',
    company: 'Plataforma Ágil Fintech',
    contactName: 'Juliana Paiva',
    contactRole: 'Head de Receita',
    email: 'juliana@agilfintech.com.br',
    phone: '(11) 97230-8841',
    segment: 'Finanças',
    value: 76000,
    stageId: 'negociacao',
    priority: 'alta',
    ownerId: 'owner-1',
    expectedClose: '2026-12-26',
    nextStep: 'Fechar condição de pagamento semestral',
    createdAt: '2026-11-12',
    notes: [
      {
        id: 'note-4',
        authorId: 'owner-1',
        content: 'Solicitaram desconto de 6% para fechamento ainda em dezembro.',
        createdAt: '2026-12-19 09:30',
      },
    ],
  },
  {
    id: 'cli-6',
    company: 'Rede Sul Supermercados',
    contactName: 'Fernando Bastos',
    contactRole: 'Diretor Comercial',
    email: 'fbastos@redesul.com.br',
    phone: '(51) 99311-2240',
    segment: 'Varejo',
    value: 54000,
    stageId: 'proposta',
    priority: 'media',
    ownerId: 'owner-3',
    expectedClose: '2027-01-08',
    nextStep: 'Follow-up sobre piloto em 4 lojas',
    createdAt: '2026-11-27',
    notes: [],
  },
  {
    id: 'cli-7',
    company: 'Atlas Agroindustrial',
    contactName: 'Gustavo Nogueira',
    contactRole: 'Gerente de TI',
    email: 'gustavo@atlasagro.com.br',
    phone: '(62) 98109-4410',
    segment: 'Agronegócio',
    value: 110000,
    stageId: 'fechado',
    priority: 'alta',
    ownerId: 'owner-1',
    expectedClose: '2026-12-10',
    nextStep: 'Liberar acessos do time regional',
    createdAt: '2026-10-15',
    notes: [],
  },
  {
    id: 'cli-8',
    company: 'Meridian Engenharia',
    contactName: 'Larissa Campos',
    contactRole: 'Sócia-Diretora',
    email: 'larissa@meridianeng.com.br',
    phone: '(21) 98552-1903',
    segment: 'Construção',
    value: 38000,
    stageId: 'prospeccao',
    priority: 'baixa',
    ownerId: 'owner-4',
    expectedClose: '2027-01-25',
    nextStep: 'Agendar call de descoberta de 20 min',
    createdAt: '2026-12-14',
    notes: [],
  },
  {
    id: 'cli-9',
    company: 'Caminho Seguro Seguros',
    contactName: 'Ricardo Alencar',
    contactRole: 'Superintendente Comercial',
    email: 'ricardo@caminhoseguro.com.br',
    phone: '(11) 99701-6629',
    segment: 'Seguros',
    value: 62000,
    stageId: 'qualificacao',
    priority: 'alta',
    ownerId: 'owner-2',
    expectedClose: '2027-01-12',
    nextStep: 'Demo técnica com time de corretores',
    createdAt: '2026-12-05',
    notes: [],
  },
  {
    id: 'cli-10',
    company: 'Veritas Educação Corporativa',
    contactName: 'Sofia Lins',
    contactRole: 'Diretora Acadêmica',
    email: 'sofia@veritasedu.com.br',
    phone: '(81) 98944-3120',
    segment: 'Educação',
    value: 29500,
    stageId: 'prospeccao',
    priority: 'media',
    ownerId: 'owner-4',
    expectedClose: '2027-02-02',
    nextStep: 'Enviar case do setor educacional',
    createdAt: '2026-12-17',
    notes: [],
  },
];

export const INITIAL_ACTIVITIES: CrmActivity[] = [
  {
    id: 'act-1',
    clientId: 'cli-1',
    title: 'Alinhar cláusula de SLA com jurídico',
    type: 'ligacao',
    dueDate: '2026-12-22',
    ownerId: 'owner-2',
    completed: false,
  },
  {
    id: 'act-2',
    clientId: 'cli-5',
    title: 'Reunião de fechamento com CFO da Plataforma Ágil',
    type: 'reuniao',
    dueDate: '2026-12-22',
    ownerId: 'owner-1',
    completed: false,
  },
  {
    id: 'act-3',
    clientId: 'cli-2',
    title: 'Enviar planilha de ROI revisada',
    type: 'proposta',
    dueDate: '2026-12-23',
    ownerId: 'owner-1',
    completed: false,
  },
  {
    id: 'act-4',
    clientId: 'cli-9',
    title: 'Conduzir demonstração técnica para corretores',
    type: 'reuniao',
    dueDate: '2026-12-24',
    ownerId: 'owner-2',
    completed: false,
  },
  {
    id: 'act-5',
    clientId: 'cli-6',
    title: 'Follow-up sobre escopo do piloto em 4 lojas',
    type: 'email',
    dueDate: '2026-12-21',
    ownerId: 'owner-3',
    completed: false,
  },
  {
    id: 'act-6',
    clientId: 'cli-4',
    title: 'Levantar documentação técnica do ERP',
    type: 'ligacao',
    dueDate: '2026-12-19',
    ownerId: 'owner-3',
    completed: true,
  },
];

export const INITIAL_PROJECT_TRAFFIC: ProjectTraffic[] = [
  {
    id: 'proj-1',
    name: 'LabThec Cloud',
    slug: '/cloud',
    siteVisits: 4820,
    previousVisits: 4110,
    freeTrials: 318,
    paidConversions: 42,
    avgTimeOnPage: '03m 48s',
  },
  {
    id: 'proj-2',
    name: 'LabThec Analytics',
    slug: '/analytics',
    siteVisits: 3290,
    previousVisits: 2940,
    freeTrials: 214,
    paidConversions: 29,
    avgTimeOnPage: '04m 12s',
  },
  {
    id: 'proj-3',
    name: 'Portal B2B',
    slug: '/portal-b2b',
    siteVisits: 2140,
    previousVisits: 2280,
    freeTrials: 112,
    paidConversions: 16,
    avgTimeOnPage: '02m 54s',
  },
  {
    id: 'proj-4',
    name: 'API Integrador',
    slug: '/api',
    siteVisits: 1580,
    previousVisits: 1210,
    freeTrials: 94,
    paidConversions: 19,
    avgTimeOnPage: '05m 06s',
  },
];

export const INITIAL_AD_CAMPAIGNS: AdCampaign[] = [
  {
    id: 'camp-1',
    name: 'Search — Automação Cloud B2B',
    channel: 'Google Ads',
    project: 'LabThec Cloud',
    status: 'ativa',
    spend: 6400,
    clicks: 3890,
    siteVisits: 3420,
    freeTrials: 236,
  },
  {
    id: 'camp-2',
    name: 'Retargeting — Teste Grátis 14 dias',
    channel: 'Meta Ads',
    project: 'LabThec Analytics',
    status: 'ativa',
    spend: 3100,
    clicks: 2740,
    siteVisits: 2310,
    freeTrials: 148,
  },
  {
    id: 'camp-3',
    name: 'ABM Diretores — Decisores TI',
    channel: 'LinkedIn Ads',
    project: 'Portal B2B',
    status: 'ativa',
    spend: 4800,
    clicks: 1420,
    siteVisits: 1280,
    freeTrials: 76,
  },
  {
    id: 'camp-4',
    name: 'Search — API Fiscal & ERP',
    channel: 'Google Ads',
    project: 'API Integrador',
    status: 'ativa',
    spend: 2250,
    clicks: 1310,
    siteVisits: 1180,
    freeTrials: 72,
  },
  {
    id: 'camp-5',
    name: 'Tráfego Orgânico & Conteúdo',
    channel: 'Orgânico / Direto',
    project: 'LabThec Cloud',
    status: 'ativa',
    spend: 0,
    clicks: 3640,
    siteVisits: 3640,
    freeTrials: 206,
  },
  {
    id: 'camp-6',
    name: 'Lookalike — Leads Qualificados',
    channel: 'Meta Ads',
    project: 'Portal B2B',
    status: 'pausada',
    spend: 1150,
    clicks: 980,
    siteVisits: 860,
    freeTrials: 36,
  },
];

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatCompactBRL(value: number): string {
  if (value >= 1_000_000) {
    return `R$ ${(value / 1_000_000).toFixed(1).replace('.', ',')}M`;
  }
  if (value >= 1_000) {
    return `R$ ${Math.round(value / 1_000)}k`;
  }
  return formatBRL(value);
}

export function formatDateBR(isoDate: string): string {
  if (!isoDate) return '—';
  const [year, month, day] = isoDate.split('-');
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
}

export function getPriorityLabel(priority: Priority): string {
  switch (priority) {
    case 'alta':
      return 'Alta';
    case 'media':
      return 'Média';
    case 'baixa':
      return 'Baixa';
  }
}

export function getActivityTypeLabel(type: ActivityType): string {
  switch (type) {
    case 'ligacao':
      return 'Ligação';
    case 'reuniao':
      return 'Reunião';
    case 'proposta':
      return 'Proposta';
    case 'email':
      return 'E-mail';
  }
}

export function getStageTitle(stageId: StageId): string {
  return PIPELINE_STAGES.find((s) => s.id === stageId)?.title ?? stageId;
}

export function getOwnerById(ownerId: string): Owner {
  return OWNERS.find((o) => o.id === ownerId) ?? OWNERS[0];
}
