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
- Quando o usuário pedir mudanças no funil, criação de follow-ups, notas, novos clientes ou atualizações, use as ferramentas disponíveis com os IDs exatos do snapshot.
- Para consultas/análises sem alteração, responda diretamente com números reais do snapshot.`;

  const contents = [
    ...(req.history ?? []).slice(-6).map((h) => ({
      role: h.role === 'assistant' ? ('model' as const) : ('user' as const),
      parts: [{ text: h.content }],
    })),
    { role: 'user' as const, parts: [{ text: req.message }] },
  ];

  const firstResponse = await ai.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction,
      tools: [{ functionDeclarations: CRM_FUNCTION_DECLARATIONS }],
      temperature: 0.2,
    },
  });

  const functionCalls = firstResponse.functionCalls ?? [];
  if (functionCalls.length === 0) {
    return {
      reply:
        firstResponse.text?.trim() ||
        'Análise concluída sem alterações pendentes.',
      operations: [],
    };
  }

  const operations: AgentOperation[] = [];
  const functionResponseParts = functionCalls.map((fc) => {
    const args = (fc.args ?? {}) as Record<string, unknown>;
    const { operation, toolResult } = buildOperation(
      fc.name ?? '',
      args,
      req.clients,
      req.activities,
      req.mode
    );
    if (operation) operations.push(operation);
    return {
      functionResponse: {
        name: fc.name ?? '',
        response: toolResult,
      },
    };
  });

  const secondResponse = await ai.models.generateContent({
    model,
    contents: [
      ...contents,
      {
        role: 'model',
        parts: functionCalls.map((fc) => ({ functionCall: fc })),
      },
      {
        role: 'user',
        parts: functionResponseParts,
      },
    ],
    config: {
      systemInstruction,
      temperature: 0.2,
    },
  });

  return {
    reply:
      secondResponse.text?.trim() ||
      `${operations.length} operação(ões) preparada(s) no CRM.`,
    operations,
  };
}
