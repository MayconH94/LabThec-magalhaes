import type { ActivityType, Priority, StageId } from './crm';

export type AgentExecutionMode = 'auto' | 'review';

export type AgentOperationType =
  | 'move_client_stage'
  | 'create_client'
  | 'update_client'
  | 'add_client_note'
  | 'create_activity'
  | 'complete_activity'
  | 'delete_client'
  | 'send_whatsapp_prospect';

export interface AgentOperationPayload {
  clientId?: string;
  company?: string;
  contactName?: string;
  contactRole?: string;
  email?: string;
  phone?: string;
  segment?: string;
  value?: number;
  stageId?: StageId;
  previousStageId?: StageId;
  priority?: Priority;
  ownerId?: string;
  expectedClose?: string;
  nextStep?: string;
  noteContent?: string;
  activityId?: string;
  activityTitle?: string;
  activityType?: ActivityType;
  dueDate?: string;
  whatsappMessage?: string;
}

export interface AgentOperation {
  id: string;
  type: AgentOperationType;
  summary: string;
  requiresApproval: boolean;
  status: 'executed' | 'pending' | 'rejected';
  payload: AgentOperationPayload;
}

export interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  operations?: AgentOperation[];
}
