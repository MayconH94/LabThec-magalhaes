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

export async function runAgentOperation(
  req: AgentOperateRequest
): Promise<AgentOperateResponse> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      reply:
        'A chave GEMINI_API_KEY não está configurada no servidor. Adicione GEMINI_API_KEY no arquivo .env na raiz do projeto e reinicie o servidor para habilitar o Agente Operacional.',
      operations: [],
    };
  }

  const ai = new GoogleGenAI({ apiKey });
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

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

  const systemInstruction = `Você é o Agente Operacional do LabThec Magalhães (gestão B2B).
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
- Quando o usuário pedir para buscar empresas sem site na internet, chame search_prospects_no_site primeiro. Para cada empresa retornada sem site, chame create_client (na etapa "prospeccao", sempre passando o phone retornado pela busca) para preencher automaticamente o CRM e chame send_whatsapp_prospect para preparar a abordagem personalizada de site/automação. A busca já descarta empresas que existem no funil; se create_client responder que a empresa já está cadastrada, não tente criá-la de novo nem prepare WhatsApp para ela.
- Quando o usuário pedir mudanças no funil, criação de follow-ups, notas, novos clientes ou atualizações, use as ferramentas disponíveis com os IDs exatos do snapshot.
- Para consultas/análises sem alteração, responda diretamente com números reais do snapshot.`;

  const contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> = [
    ...(req.history ?? []).slice(-6).map((h) => ({
      role: h.role === 'assistant' ? ('model' as const) : ('user' as const),
      parts: [{ text: h.content }],
    })),
    { role: 'user' as const, parts: [{ text: req.message }] },
  ];

  const operations: AgentOperation[] = [];
  let finalReply = '';
  // Empresas/telefones criados nesta rodada (evita duplicata dentro da mesma conversa)
  const createdThisRun: DedupKeys = { phones: new Set(), companies: new Set() };

  for (let round = 0; round < 3; round++) {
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
      const args = (fc.args ?? {}) as Record<string, unknown>;
      if (fc.name === 'search_prospects_no_site') {
        const dedupKeys = await getExistingDedupKeys(req.clients);
        createdThisRun.phones.forEach((p) => dedupKeys.phones.add(p));
        createdThisRun.companies.forEach((n) => dedupKeys.companies.add(n));
        const searchResult = await searchProspectsWithoutWebsite(
          String(args.segment ?? ''),
          String(args.city ?? ''),
          Number(args.limit ?? 5),
          dedupKeys
        );
        functionResponseParts.push({
          functionResponse: {
            name: fc.name,
            response: searchResult,
          },
        });
      } else if (fc.name === 'create_client') {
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
          functionResponseParts.push({
            functionResponse: {
              name: fc.name,
              response: {
                ok: false,
                duplicate: true,
                error: `A empresa "${company}" já está cadastrada no funil (mesmo nome ou telefone). Nenhum card foi criado; não tente cadastrá-la novamente.`,
              },
            },
          });
          continue;
        }

        const { operation, toolResult } = buildOperation(
          fc.name,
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
        functionResponseParts.push({
          functionResponse: {
            name: fc.name,
            response: toolResult,
          },
        });
      } else {
        const { operation, toolResult } = buildOperation(
          fc.name ?? '',
          args,
          req.clients,
          req.activities,
          req.mode
        );
        if (operation) operations.push(operation);
        functionResponseParts.push({
          functionResponse: {
            name: fc.name ?? '',
            response: toolResult,
          },
        });
      }
    }

    contents.push({
      role: 'model',
      parts: functionCalls.map((fc) => ({ functionCall: fc })),
    });
    contents.push({
      role: 'user',
      parts: functionResponseParts,
    });
  }

  return {
    reply:
      finalReply ||
      (operations.length > 0
        ? `${operations.length} operação(ões) preparada(s) no CRM.`
        : 'Análise concluída sem alterações pendentes.'),
    operations,
  };
}

async function searchProspectsWithoutWebsite(
  segment: string,
  city: string,
  limit: number,
  dedup: DedupKeys
): Promise<Record<string, unknown>> {
  const maxResults = Math.min(10, Math.max(1, Number(limit) || 5));
  const serperKey = process.env.SERPER_API_KEY?.trim();
  const googlePlacesKey = process.env.GOOGLE_PLACES_API_KEY?.trim();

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
        .filter((p) => !p.website || p.website.includes('instagram.com'))
        .map((p) => ({
          company: p.title ?? 'Empresa sem nome',
          phone: p.phoneNumber ?? '',
          address: p.address ?? '',
          rating: p.rating ?? null,
          reviews: p.ratingCount ?? 0,
          segment: p.category || segment,
        }));

      const { kept, skippedDuplicates } = dropKnownProspects(
        rawProspects,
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
        error: err instanceof Error ? err.message : 'Erro ao consultar Serper.',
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
        .filter((p) => !p.websiteUri || p.websiteUri.includes('instagram.com'))
        .map((p) => ({
          company: p.displayName?.text ?? 'Empresa sem nome',
          phone: p.nationalPhoneNumber ?? '',
          address: p.formattedAddress ?? '',
          rating: p.rating ?? null,
          reviews: p.userRatingCount ?? 0,
          segment,
        }));

      const { kept, skippedDuplicates } = dropKnownProspects(
        rawProspects,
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
          err instanceof Error ? err.message : 'Erro ao consultar Google Places.',
      };
    }
  }

  return searchViaOpenStreetMapScraper(segment, city, maxResults, dedup);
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

async function searchViaOpenStreetMapScraper(
  segment: string,
  city: string,
  limit: number,
  dedup: DedupKeys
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
    const osmFilter = buildOsmFilter(segment);
    const overpassQuery = `
[out:json][timeout:15];
(
  node${osmFilter}["name"](${south},${west},${north},${east});
  way${osmFilter}["name"](${south},${west},${north},${east});
);
out center 60;
`;

    const overResp = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'LabThec-Magalhaes-CRM/1.0',
      },
      body: `data=${encodeURIComponent(overpassQuery)}`,
    });

    if (!overResp.ok) {
      return {
        ok: false,
        error: `Overpass API retornou HTTP ${overResp.status}.`,
      };
    }

    const overData = (await overResp.json()) as {
      elements?: Array<{
        tags?: Record<string, string>;
      }>;
    };

    const candidates = (overData.elements ?? [])
      .map((el) => el.tags ?? {})
      .filter((tags) => {
        if (!tags.name) return false;
        const hasSite = Boolean(
          tags.website || tags['contact:website'] || tags.url
        );
        return !hasSite;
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
        };
      });

    // Prioriza empresas que possuem telefone cadastrado
    candidates.sort((a, b) => (b.phone ? 1 : 0) - (a.phone ? 1 : 0));
    const { kept, skippedDuplicates } = dropKnownProspects(candidates, dedup, limit);

    return {
      ok: true,
      source: 'OpenStreetMap Scraper (Gratuito)',
      count: kept.length,
      skippedDuplicates,
      prospects: kept,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Erro ao executar scraper gratuito no OpenStreetMap.',
    };
  }
}
