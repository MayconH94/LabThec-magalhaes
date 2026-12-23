export type StageId =
  | 'prospeccao'
  | 'qualificacao'
  | 'proposta'
  | 'negociacao'
  | 'fechado';

export type Priority = 'alta' | 'media' | 'baixa';
export type ActivityType = 'ligacao' | 'reuniao' | 'proposta' | 'email';
export type NavSection =
  | 'hoje'
  | 'funil'
  | 'clientes'
  | 'radar'
  | 'atividades'
  | 'relatorios'
  | 'ads';

export type AdChannel =
  | 'Google Ads'
  | 'Meta Ads'
  | 'LinkedIn Ads'
  | 'Orgânico / Direto';

export interface AdCampaign {
  id: string;
  name: string;
  channel: AdChannel;
  project: string;
  status: 'ativa' | 'pausada';
  spend: number; // BRL
  clicks: number;
  siteVisits: number;
  freeTrials: number;
  conversions?: number; // coluna `conversions` do Supabase (opcional nas campanhas locais)
}

export interface ProjectTraffic {
  id: string;
  name: string;
  slug: string;
  siteVisits: number;
  previousVisits: number;
  freeTrials: number;
  paidConversions: number;
  avgTimeOnPage: string;
}

export interface Owner {
  id: string;
  name: string;
  shortName: string;
  role: string;
  email: string;
  avatarUrl: string;
  initials: string;
}

export interface ClientNote {
  id: string;
  authorId: string;
  content: string;
  createdAt: string; // YYYY-MM-DD HH:mm
}

export interface ClientCard {
  id: string;
  company: string;
  contactName: string;
  contactRole: string;
  email: string;
  phone: string;
  segment: string;
  value: number; // BRL
  stageId: StageId;
  priority: Priority;
  ownerId: string;
  expectedClose: string; // YYYY-MM-DD
  nextStep: string;
  createdAt: string; // YYYY-MM-DD
  notes: ClientNote[];
}

export interface PipelineStage {
  id: StageId;
  title: string;
  description: string;
  probability: number; // 15 | 35 | 60 | 80 | 100
}

export interface CrmActivity {
  id: string;
  clientId: string;
  title: string;
  type: ActivityType;
  dueDate: string; // YYYY-MM-DD
  ownerId: string;
  completed: boolean;
}
