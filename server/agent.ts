import { GoogleGenAI, Type, type FunctionDeclaration } from '@google/genai';
import type {
  ActivityType,
  ClientCard,
  CrmActivity,
  Priority,
  StageId,
} from '../src/types/crm';
import type {
  AgentExecutionMode,
  AgentOperation,
} from '../src/types/agent';
import {
  getExistingDedupKeys,
  normalizeCompany,
  normalizePhone,
  registerDedupProspect,
  type DedupKeys,
} from './supabaseServer';
import {
  recordOutscraperUsage,
  reserveOutscraperQuota,
  type QuotaReservation,
} from './outscraperQuota';

const VALID_STAGES: StageId[] = [
  'prospeccao',
  'qualificacao',
  'proposta',
  'negociacao',
  'fechado',
];
const VALID_PRIORITIES: Priority[] = ['alta', 'media', 'baixa'];
const VALID_ACTIVITY_TYPES: ActivityType[] = [
  'ligacao',
  'reuniao',
  'proposta',
  'email',
];
const VALID_OWNERS = ['owner-1', 'owner-2', 'owner-3', 'owner-4'];

const CRM_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'move_client_stage',
    description:
      'Move um cliente existente para outra etapa do funil Kanban e opcionalmente atualiza o próximo passo.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        clientId: { type: Type.STRING, description: 'ID do cliente (ex: cli-1)' },
        stageId: {
          type: Type.STRING,
          description:
            'Etapa destino: prospeccao, qualificacao, proposta, negociacao ou fechado',
        },
        nextStep: {
          type: Type.STRING,
          description: 'Novo próximo passo opcional após a movimentação',
        },
      },
      required: ['clientId', 'stageId'],
    },
  },
  {
    name: 'create_client',
    description: 'Cria um novo card de cliente B2B no funil de vendas.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        company: { type: Type.STRING, description: 'Nome da empresa' },
        contactName: { type: Type.STRING, description: 'Nome do contato principal' },
        phone: {
          type: Type.STRING,
          description:
            'Telefone do prospect (copie o telefone retornado pela busca, quando houver). Usado para evitar duplicatas.',
        },
        value: { type: Type.NUMBER, description: 'Valor estimado em BRL' },
        stageId: {
          type: Type.STRING,
          description:
            'Etapa inicial: prospeccao, qualificacao, proposta, negociacao ou fechado',
        },
        segment: { type: Type.STRING, description: 'Segmento de atuação' },
        priority: { type: Type.STRING, description: 'alta, media ou baixa' },
        ownerId: {
          type: Type.STRING,
          description: 'ID do responsável (owner-1 a owner-4)',
        },
        expectedClose: {
          type: Type.STRING,
          description: 'Data prevista YYYY-MM-DD',
        },
        nextStep: { type: Type.STRING, description: 'Próximo passo comercial' },
      },
      required: ['company', 'contactName', 'value', 'stageId'],
    },
  },
  {
    name: 'update_client',
    description: 'Atualiza dados de um cliente existente no CRM.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        clientId: { type: Type.STRING, description: 'ID do cliente' },
        value: { type: Type.NUMBER, description: 'Novo valor em BRL' },
        priority: { type: Type.STRING, description: 'alta, media ou baixa' },
        ownerId: { type: Type.STRING, description: 'ID do responsável' },
        expectedClose: { type: Type.STRING, description: 'Data YYYY-MM-DD' },
        nextStep: { type: Type.STRING, description: 'Próximo passo' },
        email: { type: Type.STRING, description: 'E-mail do contato' },
        phone: { type: Type.STRING, description: 'Telefone do contato' },
      },
      required: ['clientId'],
    },
  },
  {
    name: 'add_client_note',
    description: 'Registra uma anotação datada no histórico de um cliente.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        clientId: { type: Type.STRING, description: 'ID do cliente' },
        content: { type: Type.STRING, description: 'Texto da anotação' },
      },
      required: ['clientId', 'content'],
    },
  },
  {
    name: 'create_activity',
    description: 'Agenda uma atividade de follow-up vinculada a um cliente.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        clientId: { type: Type.STRING, description: 'ID do cliente' },
        title: { type: Type.STRING, description: 'Título objetivo da atividade' },
        type: {
          type: Type.STRING,
          description: 'ligacao, reuniao, proposta ou email',
        },
        dueDate: { type: Type.STRING, description: 'Data YYYY-MM-DD' },
        ownerId: { type: Type.STRING, description: 'ID do responsável' },
      },
      required: ['clientId', 'title', 'type', 'dueDate'],
    },
  },
  {
    name: 'complete_activity',
    description: 'Marca uma atividade pendente como concluída.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        activityId: { type: Type.STRING, description: 'ID da atividade (ex: act-1)' },
      },
      required: ['activityId'],
    },
  },
  {
    name: 'delete_client',
    description:
      'Propõe a exclusão permanente de um cliente do CRM (sempre exige aprovação humana).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        clientId: { type: Type.STRING, description: 'ID do cliente' },
      },
      required: ['clientId'],
    },
  },
  {
    name: 'search_prospects_no_site',
    description:
      'Busca empresas reais na internet (Google Maps/Places) por segmento e cidade que NÃO possuem site próprio, retornando nome, telefone, endereço e avaliação para cadastrar no CRM.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        segment: {
          type: Type.STRING,
          description: 'Segmento ou nicho (ex: clínicas odontológicas, oficinas mecânicas)',
        },
        city: {
          type: Type.STRING,
          description: 'Cidade e estado (ex: Campinas, SP)',
        },
        limit: {
          type: Type.NUMBER,
          description: 'Quantidade máxima de empresas sem site (padrão 5, máximo 10)',
        },
      },
      required: ['segment', 'city'],
    },
  },
  {
    name: 'send_whatsapp_prospect',
    description:
      'Prepara o envio de mensagem de prospecção no WhatsApp oferecendo criação de site ou automação (sempre exige aprovação humana antes do envio).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        company: { type: Type.STRING, description: 'Nome da empresa' },
        phone: { type: Type.STRING, description: 'Telefone/WhatsApp com DDD' },
        message: {
          type: Type.STRING,
          description: 'Texto personalizado e cordial oferecendo site ou automação',
        },
        clientId: {
          type: Type.STRING,
          description: 'ID do cliente no CRM, se já existir',
        },
      },
      required: ['company', 'phone', 'message'],
    },
  },
];

export interface AgentOperateRequest {
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  clients: ClientCard[];
  activities: CrmActivity[];
  mode: AgentExecutionMode;
  currentDate: string;
}

export interface AgentOperateResponse {
  reply: string;
  operations: AgentOperation[];
  /** Provedor de IA que respondeu (opcional, retrocompatível). */
  provider?: 'muse' | 'gemini';
  /** Modelo usado na resposta (opcional, retrocompatível). */
  model?: string;
}

function normalizeStage(val: unknown): StageId {
  if (typeof val === 'string' && VALID_STAGES.includes(val as StageId)) {
    return val as StageId;
  }
  return 'prospeccao';
}

function normalizePriority(val: unknown): Priority {
  if (typeof val === 'string' && VALID_PRIORITIES.includes(val as Priority)) {
    return val as Priority;
  }
  return 'media';
}

function normalizeActivityType(val: unknown): ActivityType {
  if (
    typeof val === 'string' &&
    VALID_ACTIVITY_TYPES.includes(val as ActivityType)
  ) {
    return val as ActivityType;
  }
  return 'ligacao';
}

function normalizeOwner(val: unknown): string {
  if (typeof val === 'string' && VALID_OWNERS.includes(val)) {
    return val;
  }
  return 'owner-1';
}

function buildOperation(
  name: string,
  args: Record<string, unknown>,
  clients: ClientCard[],
  activities: CrmActivity[],
  mode: AgentExecutionMode
): { operation: AgentOperation | null; toolResult: Record<string, unknown> } {
  const opId = `op-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  switch (name) {
    case 'move_client_stage': {
      const client = clients.find((c) => c.id === args.clientId);
      if (!client) {
        return {
          operation: null,
          toolResult: { ok: false, error: 'Cliente não encontrado.' },
        };
      }
      const targetStage = normalizeStage(args.stageId);
      const isSensitive = targetStage === 'fechado';
      const requiresApproval = mode === 'review' || isSensitive;

      const operation: AgentOperation = {
        id: opId,
        type: 'move_client_stage',
        summary: `Mover ${client.company} para "${targetStage}"`,
        requiresApproval,
        status: requiresApproval ? 'pending' : 'executed',
        payload: {
          clientId: client.id,
          company: client.company,
          stageId: targetStage,
          previousStageId: client.stageId,
          nextStep:
            typeof args.nextStep === 'string' ? args.nextStep : undefined,
        },
      };
      return {
        operation,
        toolResult: {
          ok: true,
          status: operation.status,
          company: client.company,
          targetStage,
        },
      };
    }

    case 'create_client': {
      const company =
        typeof args.company === 'string' ? args.company.trim() : '';
      const contactName =
        typeof args.contactName === 'string' ? args.contactName.trim() : '';
      if (!company || !contactName) {
        return {
          operation: null,
          toolResult: { ok: false, error: 'Empresa e contato são obrigatórios.' },
        };
      }
      const stageId = normalizeStage(args.stageId);
      const value = Math.max(0, Number(args.value) || 0);
      const requiresApproval = mode === 'review';

      const operation: AgentOperation = {
        id: opId,
        type: 'create_client',
        summary: `Cadastrar ${company} (${stageId})`,
        requiresApproval,
        status: requiresApproval ? 'pending' : 'executed',
        payload: {
          company,
          contactName,
          value,
          stageId,
          phone: typeof args.phone === 'string' ? args.phone.trim() : undefined,
          segment:
            typeof args.segment === 'string' ? args.segment : 'Tecnologia',
          priority: normalizePriority(args.priority),
          ownerId: normalizeOwner(args.ownerId),
          expectedClose:
            typeof args.expectedClose === 'string'
              ? args.expectedClose
              : '2027-01-20',
          nextStep:
            typeof args.nextStep === 'string'
              ? args.nextStep
              : 'Realizar contato inicial',
        },
      };
      return {
        operation,
        toolResult: { ok: true, status: operation.status, company },
      };
    }

    case 'update_client': {
      const client = clients.find((c) => c.id === args.clientId);
      if (!client) {
        return {
          operation: null,
          toolResult: { ok: false, error: 'Cliente não encontrado.' },
        };
      }
      const requiresApproval = mode === 'review';
      const operation: AgentOperation = {
        id: opId,
        type: 'update_client',
        summary: `Atualizar dados de ${client.company}`,
        requiresApproval,
        status: requiresApproval ? 'pending' : 'executed',
        payload: {
          clientId: client.id,
          company: client.company,
          value:
            args.value !== undefined
              ? Math.max(0, Number(args.value) || 0)
              : undefined,
          priority: args.priority
            ? normalizePriority(args.priority)
            : undefined,
          ownerId: args.ownerId ? normalizeOwner(args.ownerId) : undefined,
          expectedClose:
            typeof args.expectedClose === 'string'
              ? args.expectedClose
              : undefined,
          nextStep:
            typeof args.nextStep === 'string' ? args.nextStep : undefined,
          email: typeof args.email === 'string' ? args.email : undefined,
          phone: typeof args.phone === 'string' ? args.phone : undefined,
        },
      };
      return {
        operation,
        toolResult: {
          ok: true,
          status: operation.status,
          company: client.company,
        },
      };
    }

    case 'add_client_note': {
      const client = clients.find((c) => c.id === args.clientId);
      const content =
        typeof args.content === 'string' ? args.content.trim() : '';
      if (!client || !content) {
        return {
          operation: null,
          toolResult: {
            ok: false,
            error: 'Cliente não encontrado ou nota vazia.',
          },
        };
      }
      const requiresApproval = mode === 'review';
      const operation: AgentOperation = {
        id: opId,
        type: 'add_client_note',
        summary: `Registrar nota em ${client.company}`,
        requiresApproval,
        status: requiresApproval ? 'pending' : 'executed',
        payload: {
          clientId: client.id,
          company: client.company,
          noteContent: content,
        },
      };
      return {
        operation,
        toolResult: { ok: true, status: operation.status },
      };
    }

    case 'create_activity': {
      const client = clients.find((c) => c.id === args.clientId);
      const title = typeof args.title === 'string' ? args.title.trim() : '';
      if (!client || !title) {
        return {
          operation: null,
          toolResult: {
            ok: false,
            error: 'Cliente não encontrado ou título vazio.',
          },
        };
      }
      const requiresApproval = mode === 'review';
      const activityType = normalizeActivityType(args.type);
      const operation: AgentOperation = {
        id: opId,
        type: 'create_activity',
        summary: `Agendar ${activityType}: "${title}" (${client.company})`,
        requiresApproval,
        status: requiresApproval ? 'pending' : 'executed',
        payload: {
          clientId: client.id,
          company: client.company,
          activityTitle: title,
          activityType,
          dueDate:
            typeof args.dueDate === 'string' ? args.dueDate : '2026-12-23',
          ownerId: args.ownerId ? normalizeOwner(args.ownerId) : client.ownerId,
        },
      };
      return {
        operation,
        toolResult: { ok: true, status: operation.status },
      };
    }

    case 'complete_activity': {
      const activity = activities.find((a) => a.id === args.activityId);
      if (!activity) {
        return {
          operation: null,
          toolResult: { ok: false, error: 'Atividade não encontrada.' },
        };
      }
      const requiresApproval = mode === 'review';
      const operation: AgentOperation = {
        id: opId,
        type: 'complete_activity',
        summary: `Concluir atividade "${activity.title}"`,
        requiresApproval,
        status: requiresApproval ? 'pending' : 'executed',
        payload: {
          activityId: activity.id,
          activityTitle: activity.title,
        },
      };
      return {
        operation,
        toolResult: { ok: true, status: operation.status },
      };
    }

    case 'delete_client': {
      const client = clients.find((c) => c.id === args.clientId);
      if (!client) {
        return {
          operation: null,
          toolResult: { ok: false, error: 'Cliente não encontrado.' },
        };
      }
      // Exclusão sempre exige aprovação humana
      const operation: AgentOperation = {
        id: opId,
        type: 'delete_client',
        summary: `Excluir permanentemente ${client.company}`,
        requiresApproval: true,
        status: 'pending',
        payload: {
          clientId: client.id,
          company: client.company,
        },
      };
      return {
        operation,
        toolResult: {
          ok: true,
          status: 'pending',
          note: 'Aguardando confirmação humana.',
        },
      };
    }

    case 'send_whatsapp_prospect': {
      const company =
        typeof args.company === 'string' ? args.company.trim() : '';
      const phone = typeof args.phone === 'string' ? args.phone.trim() : '';
      const message =
        typeof args.message === 'string' ? args.message.trim() : '';
      if (!company || !phone || !message) {
        return {
          operation: null,
          toolResult: {
            ok: false,
            error: 'Empresa, telefone e mensagem são obrigatórios para WhatsApp.',
          },
        };
      }
      // Disparo de WhatsApp sempre exige revisão humana
      const operation: AgentOperation = {
        id: opId,
        type: 'send_whatsapp_prospect',
        summary: `Enviar WhatsApp para ${company} (${phone})`,
        requiresApproval: true,
        status: 'pending',
        payload: {
          clientId:
            typeof args.clientId === 'string' ? args.clientId : undefined,
          company,
          phone,
          whatsappMessage: message,
        },
      };
      return {
        operation,
        toolResult: {
          ok: true,
          status: 'pending',
          note: 'Mensagem preparada e aguardando aprovação humana para disparo.',
        },
      };
    }

    default:
      return {
        operation: null,
        toolResult: { ok: false, error: `Ferramenta desconhecida: ${name}` },
      };
  }
}

// ---------------------------------------------------------------------------
// Seleção de provedor de IA (Muse OpenAI-compatible ou Gemini)
// ---------------------------------------------------------------------------

export class AgentProviderError extends Error {
  provider: 'muse' | 'gemini';
  status?: number;
  constructor(
    provider: 'muse' | 'gemini',
    message: string,
    status?: number,
    cause?: unknown
  ) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'AgentProviderError';
    this.provider = provider;
    this.status = status;
  }
}

export interface MuseConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export type ResolvedProvider =
  | { provider: 'gemini' }
  | { provider: 'muse'; muse: MuseConfig | null };

const MUSE_DEFAULT_BASE_URL = 'https://api.meta.ai/v1';
const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const MUSE_DEFAULT_MODEL = 'muse-ember-1.1';
const OPENROUTER_DEFAULT_MODEL = 'meta/muse-spark-1.2';
const MUSE_TIMEOUT_MS = 45_000;
const MUSE_MAX_ROUNDS = 5;

/** Remove espaços e aspas das pontas (valores colados do .env). */
function cleanEnv(value: string | undefined): string {
  return (value ?? '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim();
}

/**
 * AI_PROVIDER: 'muse' | 'gemini' | 'auto' (padrão). Em 'auto', usa Muse quando
 * MUSE_API_KEY (ou MODEL_API_KEY) existe; senão Gemini.
 * `muse: null` significa "Muse pedido, mas sem chave".
 */
export function resolveAiProvider(
  env: NodeJS.ProcessEnv = process.env
): ResolvedProvider {
  const pref = cleanEnv(env.AI_PROVIDER).toLowerCase();
  const apiKey = cleanEnv(env.MUSE_API_KEY) || cleanEnv(env.MODEL_API_KEY);

  if (pref === 'gemini') return { provider: 'gemini' };
  if (pref === 'muse' && !apiKey) return { provider: 'muse', muse: null };
  if (pref !== 'muse' && !apiKey) return { provider: 'gemini' };

  const isOpenRouterKey = apiKey.startsWith('sk-or-');
  const baseUrl =
    cleanEnv(env.MUSE_BASE_URL) ||
    (isOpenRouterKey ? OPENROUTER_BASE_URL : MUSE_DEFAULT_BASE_URL);
  const model =
    cleanEnv(env.MUSE_MODEL) ||
    (isOpenRouterKey ? OPENROUTER_DEFAULT_MODEL : MUSE_DEFAULT_MODEL);
  return { provider: 'muse', muse: { apiKey, baseUrl, model } };
}

// ---------------------------------------------------------------------------
// Execução compartilhada das ferramentas (Gemini e Muse usam as mesmas regras)
// ---------------------------------------------------------------------------

interface ToolRunContext {
  req: AgentOperateRequest;
  operations: AgentOperation[];
  /** Empresas/telefones criados nesta rodada (evita duplicata dentro da mesma conversa) */
  createdThisRun: DedupKeys;
}

async function executeCrmTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolRunContext
): Promise<Record<string, unknown>> {
  const { req, operations, createdThisRun } = ctx;

  if (name === 'search_prospects_no_site') {
    const dedupKeys = await getExistingDedupKeys(req.clients);
    createdThisRun.phones.forEach((p) => dedupKeys.phones.add(p));
    createdThisRun.companies.forEach((n) => dedupKeys.companies.add(n));
    return searchProspectsWithoutWebsite(
      String(args.segment ?? ''),
      String(args.city ?? ''),
      Number(args.limit ?? 5),
      dedupKeys
    );
  }

  if (name === 'create_client') {
    const company = typeof args.company === 'string' ? args.company.trim() : '';
    const phone = typeof args.phone === 'string' ? args.phone.trim() : '';
    const normalizedCompany = normalizeCompany(company);
    const normalizedPhone = normalizePhone(phone);

    let duplicate = false;
    if (normalizedCompany) {
      const keys = await getExistingDedupKeys(req.clients);
      duplicate =
        keys.companies.has(normalizedCompany) ||
        createdThisRun.companies.has(normalizedCompany) ||
        (normalizedPhone !== '' &&
          (keys.phones.has(normalizedPhone) ||
            createdThisRun.phones.has(normalizedPhone)));
    }

    if (duplicate) {
      return {
        ok: false,
        duplicate: true,
        error: `A empresa "${company}" já está cadastrada no funil (mesmo nome ou telefone). Nenhum card foi criado; não tente cadastrá-la novamente.`,
      };
    }

    const { operation, toolResult } = buildOperation(
      name,
      args,
      req.clients,
      req.activities,
      req.mode
    );
    if (operation) {
      operations.push(operation);
      if (normalizedCompany) createdThisRun.companies.add(normalizedCompany);
      if (normalizedPhone) createdThisRun.phones.add(normalizedPhone);
      // Só grava no dedup global quando o card é de fato criado (modo automático).
      // Em modo "revisar", o front chama POST /api/dedup/register após aprovar.
      if (operation.status === 'executed') {
        await registerDedupProspect(company, phone);
      }
    }
    return toolResult;
  }

  const { operation, toolResult } = buildOperation(
    name,
    args,
    req.clients,
    req.activities,
    req.mode
  );
  if (operation) operations.push(operation);
  return toolResult;
}

function buildSystemInstruction(req: AgentOperateRequest): string {
  const compactClients = req.clients.map((c) => ({
    id: c.id,
    company: c.company,
    contact: c.contactName,
    segment: c.segment,
    value: c.value,
    stageId: c.stageId,
    priority: c.priority,
    ownerId: c.ownerId,
    expectedClose: c.expectedClose,
    nextStep: c.nextStep,
  }));

  const compactActivities = req.activities.map((a) => ({
    id: a.id,
    clientId: a.clientId,
    title: a.title,
    type: a.type,
    dueDate: a.dueDate,
    completed: a.completed,
  }));

  return `Você é o Agente Operacional do LabThec Magalhães (gestão B2B).
Data atual: ${req.currentDate}
Modo de execução: ${
    req.mode === 'auto'
      ? 'Automática (ações rotineiras executam na hora; fechar ganho e exclusão pedem aprovação)'
      : 'Revisar antes (todas as ações ficam pendentes de aprovação humana)'
  }

Snapshot atual do CRM:
Clientes: ${JSON.stringify(compactClients)}
Atividades: ${JSON.stringify(compactActivities)}

Regras:
- Responda sempre em português do Brasil, de forma objetiva, executiva e sem enrolação.
- Quando o usuário pedir para buscar empresas sem site na internet, chame search_prospects_no_site primeiro. Para cada empresa retornada sem site, chame create_client (na etapa "prospeccao", sempre passando o phone retornado pela busca) para preencher automaticamente o CRM e chame send_whatsapp_prospect para preparar a abordagem personalizada de site/automação. A busca já descarta empresas que existem no funil; quando o resultado trouxer outscraperQuota, informe brevemente ao usuário o saldo restante da cota da Outscraper (remaining de limit) e, se vier outscraperWarning, avise que a Outscraper foi bloqueada para evitar cobrança extra; se create_client responder que a empresa já está cadastrada, não tente criá-la de novo nem prepare WhatsApp para ela.
- Quando o usuário pedir mudanças no funil, criação de follow-ups, notas, novos clientes ou atualizações, use as ferramentas disponíveis com os IDs exatos do snapshot.
- Para consultas/análises sem alteração, responda diretamente com números reais do snapshot.`;
}

function finalizeReply(
  finalReply: string,
  operations: AgentOperation[]
): string {
  return (
    finalReply ||
    (operations.length > 0
      ? `${operations.length} operação(ões) preparada(s) no CRM.`
      : 'Análise concluída sem alterações pendentes.')
  );
}

// ---------------------------------------------------------------------------
// Entrada principal
// ---------------------------------------------------------------------------

export async function runAgentOperation(
  req: AgentOperateRequest
): Promise<AgentOperateResponse> {
  const resolved = resolveAiProvider();

  if (resolved.provider === 'muse') {
    if (!resolved.muse) {
      return {
        reply:
          'AI_PROVIDER=muse está ativo, mas a chave MUSE_API_KEY (ou MODEL_API_KEY) não está configurada no servidor. Adicione a chave no arquivo .env na raiz do projeto e reinicie o servidor para habilitar o Agente Operacional.',
        operations: [],
        provider: 'muse',
      };
    }
    try {
      return await runMuseOperation(req, resolved.muse);
    } catch (err) {
      if (err instanceof AgentProviderError) throw err;
      throw new AgentProviderError(
        'muse',
        errorMessageOf(err, resolved.muse.apiKey),
        undefined,
        err
      );
    }
  }

  try {
    return await runGeminiOperation(req);
  } catch (err) {
    if (err instanceof AgentProviderError) throw err;
    const status = (err as { status?: unknown } | null)?.status;
    throw new AgentProviderError(
      'gemini',
      errorMessageOf(err),
      typeof status === 'number' ? status : undefined,
      err
    );
  }
}

function errorMessageOf(err: unknown, secret?: string): string {
  let msg = err instanceof Error ? err.message : String(err);
  if (secret) msg = msg.split(secret).join('***');
  return msg;
}

/** Mensagem amigável para falhas do provedor de IA (Muse ou Gemini), sem vazar chaves. */
export function friendlyAgentError(err: unknown): string {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const provider = err instanceof AgentProviderError ? err.provider : null;
  const rawStatus = (err as { status?: unknown } | null)?.status;
  const status = typeof rawStatus === 'number' ? rawStatus : undefined;

  const label = provider === 'muse' ? 'Muse' : provider === 'gemini' ? 'Gemini' : 'da IA';
  const keyName =
    provider === 'muse'
      ? 'MUSE_API_KEY (ou MODEL_API_KEY)'
      : provider === 'gemini'
        ? 'GEMINI_API_KEY'
        : 'chave do provedor de IA (MUSE_API_KEY ou GEMINI_API_KEY)';

  const authError =
    status === 401 ||
    status === 403 ||
    /\bHTTP (401|403)\b|unauthori[sz]ed|permission[_ ]denied|invalid[_ ]?(api[_ ]?)?key|api[_ ]?key[^.]*\b(invalid|not valid|expired|missing)\b/i.test(
      rawMessage
    );
  const rateLimit =
    status === 429 ||
    /\bHTTP 429\b|\b429\b|quota|rate[ _-]?limit|resource_exhausted|too many requests/i.test(
      rawMessage
    );
  const timeout = /timeout|timed out|aborted due to/i.test(rawMessage);

  if (authError) {
    return `Chave ${keyName} inválida, expirada ou sem permissão. Confira a chave no .env e reinicie o servidor.`;
  }
  if (rateLimit) {
    return `Limite de requisições/cota da API ${label === 'da IA' ? 'de IA' : label} atingido. Aguarde e tente novamente.`;
  }
  if (timeout) {
    return `A API ${label === 'da IA' ? 'de IA' : label} demorou demais para responder. Tente novamente em instantes.`;
  }
  const base = 'Falha ao processar solicitação do Agente Operacional.';
  return rawMessage ? `${base} (${rawMessage.slice(0, 180)})` : base;
}

// ---------------------------------------------------------------------------
// Gemini
// ---------------------------------------------------------------------------

async function runGeminiOperation(
  req: AgentOperateRequest
): Promise<AgentOperateResponse> {
  const apiKey = process.env.GEMINI_API_KEY?.trim().replace(/^["']|["']$/g, '');
  if (!apiKey) {
    return {
      reply:
        'A chave GEMINI_API_KEY não está configurada no servidor. Adicione GEMINI_API_KEY no arquivo .env na raiz do projeto (ou configure MUSE_API_KEY para usar o Muse) e reinicie o servidor para habilitar o Agente Operacional.',
      operations: [],
      provider: 'gemini',
    };
  }

  const ai = new GoogleGenAI({ apiKey });
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const systemInstruction = buildSystemInstruction(req);

  const contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> = [
    ...(req.history ?? []).slice(-6).map((h) => ({
      role: h.role === 'assistant' ? ('model' as const) : ('user' as const),
      parts: [{ text: h.content }],
    })),
    { role: 'user' as const, parts: [{ text: req.message }] },
  ];

  const operations: AgentOperation[] = [];
  let finalReply = '';
  const ctx: ToolRunContext = {
    req,
    operations,
    createdThisRun: { phones: new Set(), companies: new Set() },
  };

  for (let round = 0; round < 5; round++) {
    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: CRM_FUNCTION_DECLARATIONS }],
        temperature: 0.2,
      },
    });

    const functionCalls = response.functionCalls ?? [];
    if (functionCalls.length === 0) {
      finalReply = response.text?.trim() || '';
      break;
    }

    const functionResponseParts: Array<Record<string, unknown>> = [];
    for (const fc of functionCalls) {
      const name = fc.name ?? '';
      const args = (fc.args ?? {}) as Record<string, unknown>;
      const toolResult = await executeCrmTool(name, args, ctx);
      functionResponseParts.push({
        functionResponse: { name, response: toolResult },
      });
    }

    const modelContent = response.candidates?.[0]?.content;
    if (modelContent?.parts?.length) {
      contents.push({
        role: 'model',
        parts: modelContent.parts as Array<Record<string, unknown>>,
      });
    } else {
      contents.push({
        role: 'model',
        parts: functionCalls.map((fc) => ({ functionCall: fc })),
      });
    }
    contents.push({
      role: 'user',
      parts: functionResponseParts,
    });
  }

  return {
    reply: finalizeReply(finalReply, operations),
    operations,
    provider: 'gemini',
    model,
  };
}

// ---------------------------------------------------------------------------
// Muse (API OpenAI-compatible: POST {baseUrl}/chat/completions com tools)
// ---------------------------------------------------------------------------

/** Converte o schema do Gemini (tipos em maiúsculo) para JSON Schema padrão (minúsculo). */
function toJsonSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(toJsonSchema);
  if (node && typeof node === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      out[key] =
        key === 'type' && typeof value === 'string'
          ? value.toLowerCase()
          : toJsonSchema(value);
    }
    return out;
  }
  return node;
}

function buildOpenAiTools(): Array<{
  type: 'function';
  function: { name: string; description: string; parameters: unknown };
}> {
  return CRM_FUNCTION_DECLARATIONS.map((d) => ({
    type: 'function' as const,
    function: {
      name: d.name ?? '',
      description: d.description ?? '',
      parameters: d.parameters
        ? toJsonSchema(d.parameters)
        : { type: 'object', properties: {} },
    },
  }));
}

interface MuseToolCall {
  id?: string;
  type?: string;
  function?: { name?: string; arguments?: unknown };
}

function parseToolArguments(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw !== 'string' || !raw.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function extractMessageText(content: unknown): string {
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((block) => {
        if (typeof block === 'string') return block;
        if (block && typeof block === 'object') {
          const b = block as { type?: unknown; text?: unknown };
          if ((b.type === undefined || b.type === 'text') && typeof b.text === 'string') {
            return b.text;
          }
        }
        return '';
      })
      .join('')
      .trim();
  }
  return '';
}

async function summarizeMuseError(resp: Response, apiKey: string): Promise<string> {
  let detail = '';
  try {
    const text = await resp.text();
    try {
      const data = JSON.parse(text) as {
        error?: { message?: unknown } | string;
        message?: unknown;
      };
      const e = data.error;
      detail =
        (typeof e === 'string' ? e : typeof e?.message === 'string' ? e.message : '') ||
        (typeof data.message === 'string' ? data.message : '') ||
        text;
    } catch {
      detail = text;
    }
  } catch {
    detail = resp.statusText;
  }
  return detail.split(apiKey).join('***').replace(/\s+/g, ' ').trim().slice(0, 200);
}

async function runMuseOperation(
  req: AgentOperateRequest,
  cfg: MuseConfig
): Promise<AgentOperateResponse> {
  const endpoint = `${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`;
  const tools = buildOpenAiTools();

  const messages: Array<Record<string, unknown>> = [
    { role: 'system', content: buildSystemInstruction(req) },
    ...(req.history ?? []).slice(-6).map((h) => ({
      role: h.role === 'assistant' ? 'assistant' : 'user',
      content: h.content,
    })),
    { role: 'user', content: req.message },
  ];

  const operations: AgentOperation[] = [];
  let finalReply = '';
  const ctx: ToolRunContext = {
    req,
    operations,
    createdThisRun: { phones: new Set(), companies: new Set() },
  };

  for (let round = 0; round < MUSE_MAX_ROUNDS; round++) {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        tools,
        tool_choice: 'auto',
        temperature: 0.2,
      }),
      signal: AbortSignal.timeout(MUSE_TIMEOUT_MS),
    });

    if (!resp.ok) {
      const summary = await summarizeMuseError(resp, cfg.apiKey);
      throw new AgentProviderError(
        'muse',
        `Muse API respondeu HTTP ${resp.status}${summary ? `: ${summary}` : ''}`,
        resp.status
      );
    }

    const data = (await resp.json()) as {
      choices?: Array<{
        message?: { content?: unknown; tool_calls?: MuseToolCall[] };
      }>;
    };
    const msg = data.choices?.[0]?.message;
    const toolCalls = Array.isArray(msg?.tool_calls) ? msg.tool_calls : [];

    if (!msg || toolCalls.length === 0) {
      finalReply = extractMessageText(msg?.content);
      break;
    }

    // Garante ids para parear cada resposta de ferramenta com a chamada.
    const calls = toolCalls.map((tc, i) => ({
      ...tc,
      id: tc.id || `call_${round}_${i}`,
    }));
    messages.push({
      role: 'assistant',
      content: msg.content ?? null,
      tool_calls: calls,
    });

    for (const tc of calls) {
      const name = tc.function?.name ?? '';
      const args = parseToolArguments(tc.function?.arguments);
      const toolResult = await executeCrmTool(name, args, ctx);
      messages.push({
        role: 'tool',
        tool_call_id: tc.id,
        name,
        content: JSON.stringify(toolResult),
      });
    }
  }

  return {
    reply: finalizeReply(finalReply, operations),
    operations,
    provider: 'muse',
    model: cfg.model,
  };
}

const OUTSCRAPER_DEFAULT_URL = 'https://api.outscraper.com/maps/search-v3';
const OUTSCRAPER_TIMEOUT_MS = 30_000;
/** Sites que são só rede social/atalho: a empresa ainda não tem site próprio. */
const SOCIAL_ONLY_HOST =
  /(^|\.)(instagram\.com|facebook\.com|fb\.com|wa\.me|linktr\.ee)$/i;

interface OutscraperPlace {
  name?: string;
  phone?: string;
  site?: string | null;
  website?: string | null;
  full_address?: string;
  address?: string;
  street?: string;
  city?: string;
  rating?: number;
  reviews?: number;
  category?: string;
  type?: string;
  borough?: string;
  neighborhood?: string;
}

/**
 * Opções da busca direta (tela Radar). Sem elas, a busca se comporta como a
 * ferramenta do agente sempre se comportou.
 */
export interface ProspectSearchOptions {
  /** Devolve também `neighborhood` e `website`, e erros sempre em português. */
  details?: boolean;
  /** Só vale com `details`; padrão true. */
  onlyWithoutSite?: boolean;
  requirePhone?: boolean;
}

/** Decide se a empresa entra: regra própria de cada fonte, salvo na busca direta. */
function keepBySite(
  url: string | null | undefined,
  agentRule: boolean,
  options: ProspectSearchOptions
): boolean {
  if (!options.details) return agentRule;
  return options.onlyWithoutSite === false || hasNoOwnWebsite(url);
}

/** Campos extras da busca direta. `website` null = sem site próprio. */
function detailFields(
  options: ProspectSearchOptions,
  neighborhood: string | undefined,
  url: string | null | undefined
): { neighborhood?: string; website?: string | null } {
  if (!options.details) return {};
  return {
    neighborhood: (neighborhood ?? '').trim(),
    website: hasNoOwnWebsite(url) ? null : (url as string).trim(),
  };
}

/** Bairro de um endereço brasileiro ("Rua X, 1 - Bairro, Cidade - UF"); '' se não der. */
function neighborhoodFromAddress(address: string | undefined): string {
  return /\s-\s([^,-]+),\s*[^,]+\s-\s[A-Z]{2}\b/.exec(address ?? '')?.[1].trim() ?? '';
}

/** Filtro de telefone aplicado antes do corte pelo limite. */
function withRequiredPhone<T extends { phone: string }>(
  prospects: T[],
  options: ProspectSearchOptions
): T[] {
  if (!options.requirePhone) return prospects;
  return prospects.filter((p) => p.phone.replace(/\D/g, '').length >= 8);
}

/** true quando o site é vazio ou aponta só para rede social/atalho. */
function hasNoOwnWebsite(url: string | null | undefined): boolean {
  const raw = (url ?? '').trim();
  if (!raw) return true;
  try {
    const host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`)
      .hostname;
    return SOCIAL_ONLY_HOST.test(host);
  } catch {
    return false;
  }
}

async function searchViaOutscraper(
  outscraperKey: string,
  segment: string,
  city: string,
  maxResults: number,
  dedup: DedupKeys,
  reservation: Extract<QuotaReservation, { allowed: true }>,
  options: ProspectSearchOptions
): Promise<Record<string, unknown>> {
  const baseUrl =
    cleanEnv(process.env.OUTSCRAPER_BASE_URL) || OUTSCRAPER_DEFAULT_URL;
  const query = `${segment} em ${city}`;
  const params = new URLSearchParams({
    query,
    // Nunca maior que a cota restante nem que OUTSCRAPER_MAX_PER_SEARCH.
    limit: String(reservation.fetchLimit),
    language: 'pt',
    region: 'BR',
    async: 'false',
    dropDuplicates: 'true',
  });

  try {
    const resp = await fetch(`${baseUrl}?${params.toString()}`, {
      method: 'GET',
      headers: { 'X-API-KEY': outscraperKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(OUTSCRAPER_TIMEOUT_MS),
    });
    if (!resp.ok) {
      if (resp.status === 401 || resp.status === 403) {
        return {
          ok: false,
          error: 'Chave OUTSCRAPER_API_KEY inválida ou sem permissão.',
        };
      }
      if (resp.status === 402 || resp.status === 429) {
        return {
          ok: false,
          error: 'Limite de créditos ou requisições da API Outscraper atingido.',
        };
      }
      return { ok: false, error: `Outscraper API retornou HTTP ${resp.status}.` };
    }

    let places: OutscraperPlace[];
    try {
      const data = (await resp.json()) as {
        status?: string;
        data?: Array<OutscraperPlace[] | OutscraperPlace>;
      };
      places = ((data.data ?? []) as Array<OutscraperPlace[] | OutscraperPlace>)
        .flat()
        .filter((p): p is OutscraperPlace => !!p && typeof p === 'object');
    } catch {
      // HTTP 200 mas corpo ilegível: o custo é desconhecido, então conta o pedido inteiro.
      reservation.release();
      const q = recordOutscraperUsage(reservation.fetchLimit, query);
      return {
        ok: false,
        error: 'A Outscraper respondeu, mas não consegui ler os dados.',
        outscraperQuota: q,
      };
    }

    // A Outscraper cobra por registro retornado, antes dos nossos filtros.
    reservation.release();
    const outscraperQuota = recordOutscraperUsage(places.length, query);

    const withoutSite = places
      .filter((p) =>
        keepBySite(p.site ?? p.website, hasNoOwnWebsite(p.site ?? p.website), options)
      )
      .map((p) => ({
        company: p.name || 'Empresa sem nome',
        phone: p.phone || '',
        address:
          p.full_address ||
          p.address ||
          [p.street, p.city].filter(Boolean).join(', ') ||
          '',
        rating: typeof p.rating === 'number' ? p.rating : null,
        reviews: typeof p.reviews === 'number' ? p.reviews : 0,
        segment: p.category || p.type || segment,
        ...detailFields(options, p.borough || p.neighborhood, p.site ?? p.website),
      }));

    // Quem tem telefone vem primeiro (ordem relativa mantida).
    const rawProspects = [
      ...withoutSite.filter((p) => p.phone),
      ...withoutSite.filter((p) => !p.phone),
    ];

    const { kept, skippedDuplicates } = dropKnownProspects(
      withRequiredPhone(rawProspects, options),
      dedup,
      maxResults
    );

    return {
      ok: true,
      source: 'Outscraper Google Maps',
      count: kept.length,
      skippedDuplicates,
      prospects: kept,
      outscraperQuota,
    };
  } catch (err) {
    // Nunca repassa err.message cru: a URL/cabeçalhos da requisição não devem vazar.
    const timedOut = err instanceof Error && err.name === 'TimeoutError';
    if (timedOut) {
      // A Outscraper pode ter processado e cobrado: conta o pedido por segurança.
      reservation.release();
      const q = recordOutscraperUsage(reservation.fetchLimit, query);
      return {
        ok: false,
        error: 'A Outscraper demorou demais para responder. Tente novamente.',
        outscraperQuota: q,
      };
    }
    return { ok: false, error: 'Falha ao consultar a Outscraper.' };
  } finally {
    reservation.release();
  }
}

export async function searchProspectsWithoutWebsite(
  segment: string,
  city: string,
  limit: number,
  dedup: DedupKeys,
  options: ProspectSearchOptions = {}
): Promise<Record<string, unknown>> {
  const maxResults = Math.min(10, Math.max(1, Number(limit) || 5));
  const outscraperKey = cleanEnv(process.env.OUTSCRAPER_API_KEY);
  const serperKey = process.env.SERPER_API_KEY?.trim();
  const googlePlacesKey = process.env.GOOGLE_PLACES_API_KEY?.trim();

  if (outscraperKey) {
    const reservation = reserveOutscraperQuota(maxResults);
    if (reservation.allowed) {
      return searchViaOutscraper(
        outscraperKey,
        segment,
        city,
        maxResults,
        dedup,
        reservation,
        options
      );
    }
    // Cota esgotada (ou arquivo de uso ilegível): NÃO chama a Outscraper.
    const q = reservation.quota;
    const fallback = await searchViaOpenStreetMapScraper(
      segment,
      city,
      maxResults,
      dedup,
      options
    );
    return {
      ...fallback,
      outscraperQuota: q,
      outscraperWarning:
        reservation.reason === 'corrupt'
          ? 'Outscraper bloqueada por segurança: o arquivo de controle de cota (.outscraper-usage.json) está ilegível. Apague ou corrija o arquivo. Usei o OpenStreetMap gratuito.'
          : `Outscraper bloqueada ao atingir ${q.limit} registros em ${q.windowDays} dias, para evitar cobrança extra. Usei o OpenStreetMap gratuito, que traz menos dados.`,
    };
  }

  if (serperKey) {
    try {
      const resp = await fetch('https://google.serper.dev/places', {
        method: 'POST',
        headers: {
          'X-API-KEY': serperKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          q: `${segment} em ${city}`,
          gl: 'br',
          hl: 'pt-br',
        }),
      });
      if (!resp.ok) {
        return { ok: false, error: `Serper API retornou HTTP ${resp.status}.` };
      }
      const data = (await resp.json()) as {
        places?: Array<{
          title?: string;
          address?: string;
          phoneNumber?: string;
          website?: string;
          rating?: number;
          ratingCount?: number;
          category?: string;
        }>;
      };
      const rawProspects = (data.places ?? [])
        .filter((p) =>
          keepBySite(p.website, !p.website || p.website.includes('instagram.com'), options)
        )
        .map((p) => ({
          company: p.title ?? 'Empresa sem nome',
          phone: p.phoneNumber ?? '',
          address: p.address ?? '',
          rating: p.rating ?? null,
          reviews: p.ratingCount ?? 0,
          segment: p.category || segment,
          ...detailFields(options, neighborhoodFromAddress(p.address), p.website),
        }));

      const { kept, skippedDuplicates } = dropKnownProspects(
        withRequiredPhone(rawProspects, options),
        dedup,
        maxResults
      );

      return {
        ok: true,
        source: 'Serper Places',
        count: kept.length,
        skippedDuplicates,
        prospects: kept,
      };
    } catch (err) {
      return {
        ok: false,
        error:
          !options.details && err instanceof Error
            ? err.message
            : 'Erro ao consultar Serper.',
      };
    }
  }

  if (googlePlacesKey) {
    try {
      const resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'X-Goog-Api-Key': googlePlacesKey,
          'X-Goog-FieldMask':
            'places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.websiteUri,places.rating,places.userRatingCount',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          textQuery: `${segment} em ${city}`,
          languageCode: 'pt-BR',
        }),
      });
      if (!resp.ok) {
        return {
          ok: false,
          error: `Google Places API retornou HTTP ${resp.status}.`,
        };
      }
      const data = (await resp.json()) as {
        places?: Array<{
          displayName?: { text?: string };
          formattedAddress?: string;
          nationalPhoneNumber?: string;
          websiteUri?: string;
          rating?: number;
          userRatingCount?: number;
        }>;
      };
      const rawProspects = (data.places ?? [])
        .filter((p) =>
          keepBySite(
            p.websiteUri,
            !p.websiteUri || p.websiteUri.includes('instagram.com'),
            options
          )
        )
        .map((p) => ({
          company: p.displayName?.text ?? 'Empresa sem nome',
          phone: p.nationalPhoneNumber ?? '',
          address: p.formattedAddress ?? '',
          rating: p.rating ?? null,
          reviews: p.userRatingCount ?? 0,
          segment,
          ...detailFields(
            options,
            neighborhoodFromAddress(p.formattedAddress),
            p.websiteUri
          ),
        }));

      const { kept, skippedDuplicates } = dropKnownProspects(
        withRequiredPhone(rawProspects, options),
        dedup,
        maxResults
      );

      return {
        ok: true,
        source: 'Google Places API',
        count: kept.length,
        skippedDuplicates,
        prospects: kept,
      };
    } catch (err) {
      return {
        ok: false,
        error:
          !options.details && err instanceof Error
            ? err.message
            : 'Erro ao consultar Google Places.',
      };
    }
  }

  return searchViaOpenStreetMapScraper(segment, city, maxResults, dedup, options);
}

/**
 * Remove prospects que já existem no funil (mesmo telefone normalizado OU mesmo
 * nome de empresa normalizado) e repetidos dentro do próprio lote.
 */
function dropKnownProspects<T extends { company: string; phone: string }>(
  prospects: T[],
  dedup: DedupKeys,
  max: number
): { kept: T[]; skippedDuplicates: number } {
  const seenCompanies = new Set<string>();
  const seenPhones = new Set<string>();
  const kept: T[] = [];
  let skippedDuplicates = 0;

  for (const p of prospects) {
    const n = normalizeCompany(p.company);
    const ph = normalizePhone(p.phone);
    const isDuplicate =
      (n !== '' && (dedup.companies.has(n) || seenCompanies.has(n))) ||
      (ph !== '' && (dedup.phones.has(ph) || seenPhones.has(ph)));
    if (isDuplicate) {
      skippedDuplicates++;
      continue;
    }
    if (kept.length >= max) continue; // além do limite pedido: não conta como duplicata
    if (n) seenCompanies.add(n);
    if (ph) seenPhones.add(ph);
    kept.push(p);
  }
  return { kept, skippedDuplicates };
}

function buildOsmFilter(segment: string): string {
  const s = segment.toLowerCase();
  if (/odonto|dentist/.test(s)) return '["amenity"~"dentist|clinic"]';
  if (/cl[ií]nica|m[eé]dic|sa[uú]de/.test(s))
    return '["amenity"~"clinic|doctors|dentist"]';
  if (/restaurante|pizzaria|lanchonete|caf[eé]|bar/.test(s))
    return '["amenity"~"restaurant|cafe|fast_food"]';
  if (/oficina|mec[aâ]nic|auto/.test(s)) return '["shop"~"car_repair|car|tyres"]';
  if (/sal[aã]o|barbearia|beleza|est[eé]tica/.test(s))
    return '["shop"~"hairdresser|beauty"]';
  if (/academia|fitness/.test(s)) return '["leisure"="fitness_centre"]';
  if (/pet|veterin[aá]ri/.test(s)) return '["amenity"="veterinary"]';
  if (/advocacia|contabil|escrit[oó]rio|imobili[aá]ri/.test(s))
    return '["office"]';
  return '["shop"]';
}

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

async function queryOverpassWithFallback(
  overpassQuery: string
): Promise<{ elements?: Array<{ tags?: Record<string, string> }> } | null> {
  for (const endpoint of OVERPASS_MIRRORS) {
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'LabThec-Magalhaes-CRM/1.0',
        },
        body: `data=${encodeURIComponent(overpassQuery)}`,
        signal: AbortSignal.timeout(12_000),
      });
      if (resp.ok) {
        return (await resp.json()) as {
          elements?: Array<{ tags?: Record<string, string> }>;
        };
      }
    } catch {
      // Tenta próximo mirror do Overpass
    }
  }
  return null;
}

interface OsmCandidate {
  company: string;
  phone: string;
  address: string;
  segment: string;
  rating?: number | null;
  reviews?: number;
  neighborhood?: string;
  website?: string | null;
}

async function searchViaNominatimFallback(
  segment: string,
  city: string,
  options: ProspectSearchOptions
): Promise<OsmCandidate[]> {
  const resp = await fetch(
    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      `${segment} ${city}`.trim()
    )}&format=json&extratags=1&addressdetails=1&limit=20`,
    {
      headers: {
        'User-Agent': 'LabThec-Magalhaes-CRM/1.0',
      },
      signal: AbortSignal.timeout(10_000),
    }
  );
  if (!resp.ok) return [];
  const items = (await resp.json()) as Array<{
    name?: string;
    display_name?: string;
    extratags?: Record<string, string>;
    address?: Record<string, string>;
  }>;

  return items
    .filter((item) => {
      const tags = item.extratags ?? {};
      const site = tags.website || tags['contact:website'] || tags.url;
      return (
        Boolean(item.name || item.display_name) && keepBySite(site, !site, options)
      );
    })
    .map((item) => {
      const tags = item.extratags ?? {};
      const phone =
        tags.phone ||
        tags['contact:phone'] ||
        tags['contact:whatsapp'] ||
        tags['contact:mobile'] ||
        '';
      return {
        company: item.name || (item.display_name ?? '').split(',')[0].trim(),
        phone,
        address: item.display_name ?? city,
        segment,
        ...(options.details ? { rating: null, reviews: 0 } : {}),
        ...detailFields(
          options,
          item.address?.suburb || item.address?.neighbourhood,
          tags.website || tags['contact:website'] || tags.url
        ),
      };
    });
}

async function searchViaOpenStreetMapScraper(
  segment: string,
  city: string,
  limit: number,
  dedup: DedupKeys,
  options: ProspectSearchOptions
): Promise<Record<string, unknown>> {
  try {
    const nomResp = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
        city
      )}&format=json&limit=1`,
      {
        headers: {
          'User-Agent': 'LabThec-Magalhaes-CRM/1.0',
        },
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!nomResp.ok) {
      return {
        ok: false,
        error: `Falha ao localizar cidade no OpenStreetMap (HTTP ${nomResp.status}).`,
      };
    }

    const nomData = (await nomResp.json()) as Array<{
      boundingbox?: [string, string, string, string];
      display_name?: string;
    }>;
    const bbox = nomData[0]?.boundingbox;
    if (!bbox) {
      return {
        ok: false,
        error: `Não foi possível encontrar os limites geográficos de "${city}".`,
      };
    }

    const [south, north, west, east] = bbox;
    // "barbearia" contém "bar" e cairia em restaurantes. Corrigido só na busca direta.
    const osmFilter = buildOsmFilter(
      options.details && /barbearia|barbeiro/i.test(segment) ? 'salão de beleza' : segment
    );
    const overpassQuery = `
[out:json][timeout:15];
(
  node${osmFilter}["name"](${south},${west},${north},${east});
  way${osmFilter}["name"](${south},${west},${north},${east});
);
out center 60;
`;

    let candidates: OsmCandidate[] = [];
    let sourceLabel = 'OpenStreetMap Scraper (Gratuito)';

    const overData = await queryOverpassWithFallback(overpassQuery);
    if (overData) {
      candidates = (overData.elements ?? [])
        .map((el) => el.tags ?? {})
        .filter((tags) => {
          if (!tags.name) return false;
          const site = tags.website || tags['contact:website'] || tags.url;
          return keepBySite(site, !site, options);
        })
        .map((tags) => {
          const phone =
            tags.phone ||
            tags['contact:phone'] ||
            tags['contact:whatsapp'] ||
            tags['contact:mobile'] ||
            '';
          const street = tags['addr:street'] || '';
          const number = tags['addr:housenumber'] || '';
          const address = [street, number, city].filter(Boolean).join(', ');
          return {
            company: tags.name,
            phone,
            address,
            segment,
            ...(options.details ? { rating: null, reviews: 0 } : {}),
            ...detailFields(
              options,
              tags['addr:suburb'] || tags['addr:neighbourhood'],
              tags.website || tags['contact:website'] || tags.url
            ),
          };
        });
    } else {
      candidates = await searchViaNominatimFallback(segment, city, options);
      sourceLabel = 'OpenStreetMap Nominatim (Fallback)';
    }

    // Prioriza empresas que possuem telefone cadastrado
    candidates.sort((a, b) => (b.phone ? 1 : 0) - (a.phone ? 1 : 0));
    const { kept, skippedDuplicates } = dropKnownProspects(
      withRequiredPhone(candidates, options),
      dedup,
      limit
    );

    return {
      ok: true,
      source: sourceLabel,
      count: kept.length,
      skippedDuplicates,
      prospects: kept,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        !options.details && err instanceof Error
          ? err.message
          : 'Erro ao executar scraper gratuito no OpenStreetMap.',
    };
  }
}
