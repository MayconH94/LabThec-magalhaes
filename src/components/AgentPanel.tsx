import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  CheckCheck,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AgentChatMessage,
  AgentExecutionMode,
  AgentOperation,
} from '../types/agent';

interface AgentPanelProps {
  open: boolean;
  onClose: () => void;
  mode: AgentExecutionMode;
  onChangeMode: (mode: AgentExecutionMode) => void;
  messages: AgentChatMessage[];
  loading: boolean;
  draftPrompt: string;
  onDraftPromptConsumed: () => void;
  onSendMessage: (text: string) => void;
  onApproveOperation: (messageId: string, operationId: string) => void;
  onRejectOperation: (messageId: string, operationId: string) => void;
  onApproveAll: (messageId: string) => void;
  onUndoMoveOperation: (operation: AgentOperation) => void;
}

const PLAYBOOKS = [
  'Auditar funil e criar follow-ups para contas em negociação',
  'Priorizar fechamentos previstos para este mês',
  'Resumir gargalos e risco de carteira',
  'Cadastrar nova conta de logística em qualificação (R$ 55.000)',
];

export const AgentPanel: React.FC<AgentPanelProps> = ({
  open,
  onClose,
  mode,
  onChangeMode,
  messages,
  loading,
  draftPrompt,
  onDraftPromptConsumed,
  onSendMessage,
  onApproveOperation,
  onRejectOperation,
  onApproveAll,
  onUndoMoveOperation,
}) => {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (draftPrompt) {
      setInput(draftPrompt);
      onDraftPromptConsumed();
    }
  }, [draftPrompt, onDraftPromptConsumed]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || loading) return;
    setInput('');
    onSendMessage(trimmed);
  };

  const renderPanelContent = () => (
    <div className="flex h-full flex-col bg-white border-l border-[#E2E8F0]">
      {/* Header */}
      <div className="border-b border-[#E2E8F0] px-4 py-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#EFF6FF] text-[#2563EB]">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[13px] font-semibold text-[#0F172A]">
                Agente Operacional
              </h2>
              <p className="text-[11px] text-[#64748B]">
                Execução direta no funil e atividades
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel do agente"
            className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Execution Policy Toggle */}
        <div className="mt-3 flex items-center justify-between rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-1">
          <button
            type="button"
            onClick={() => onChangeMode('auto')}
            className={`flex-1 rounded py-1 text-[11px] font-medium transition-colors ${
              mode === 'auto'
                ? 'bg-white text-[#0F172A] shadow-xs border border-[#E2E8F0]'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Automática
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('review')}
            className={`flex-1 rounded py-1 text-[11px] font-medium transition-colors ${
              mode === 'review'
                ? 'bg-white text-[#0F172A] shadow-xs border border-[#E2E8F0]'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Revisar antes
          </button>
        </div>
        <p className="mt-1.5 text-[11px] text-[#64748B]">
          {mode === 'auto'
            ? 'Ações rotineiras aplicam direto; fechar ganho e exclusões pedem aprovação.'
            : 'Todas as ações ficam pendentes para aprovação manual.'}
        </p>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 && (
          <div className="space-y-3">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs leading-relaxed text-[#475569]">
              <p className="font-medium text-[#0F172A]">
                Playbooks rápidos
              </p>
              <p className="mt-1">
                Selecione uma rotina abaixo ou peça qualquer ação em linguagem natural.
              </p>
            </div>
            <div className="space-y-1.5">
              {PLAYBOOKS.map((playbook) => (
                <button
                  key={playbook}
                  type="button"
                  onClick={() => onSendMessage(playbook)}
                  className="flex w-full items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-left text-xs text-[#334155] transition-colors hover:border-[#2563EB] hover:text-[#1D4ED8]"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                  <span>{playbook}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const pendingOps =
            msg.operations?.filter((op) => op.status === 'pending') ?? [];

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[92%] rounded-lg px-3.5 py-2.5 text-[13px] leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#0F172A] text-white'
                    : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#1E293B]'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.content}</p>
              </div>

              {/* Operation Cards */}
              {msg.operations && msg.operations.length > 0 && (
                <div className="mt-2 w-full space-y-2">
                  {pendingOps.length > 1 && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => onApproveAll(msg.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-[#2563EB] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#1D4ED8]"
                      >
                        <CheckCheck className="h-3 w-3" />
                        Aprovar todas ({pendingOps.length})
                      </button>
                    </div>
                  )}

                  {msg.operations.map((op) => (
                    <div
                      key={op.id}
                      className="rounded-lg border border-[#E2E8F0] bg-white p-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium text-[#0F172A]">{op.summary}</p>
                        {op.status === 'executed' && (
                          <span className="shrink-0 rounded bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] font-medium text-[#1D4ED8]">
                            Aplicada no CRM
                          </span>
                        )}
                        {op.status === 'rejected' && (
                          <span className="shrink-0 rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-medium text-[#64748B]">
                            Recusada
                          </span>
                        )}
                        {op.status === 'pending' && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-medium text-[#92400E]">
                            <ShieldAlert className="h-2.5 w-2.5" />
                            Pendente
                          </span>
                        )}
                      </div>

                      {op.status === 'pending' && (
                        <div className="mt-2.5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onApproveOperation(msg.id, op.id)}
                            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium text-white ${
                              op.type === 'delete_client'
                                ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                                : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
                            }`}
                          >
                            <Check className="h-3 w-3" />
                            {op.type === 'delete_client'
                              ? 'Confirmar exclusão'
                              : 'Aprovar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRejectOperation(msg.id, op.id)}
                            className="rounded border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#475569] hover:bg-[#F8FAFC]"
                          >
                            Recusar
                          </button>
                        </div>
                      )}

                      {op.status === 'executed' &&
                        op.type === 'move_client_stage' &&
                        op.payload.previousStageId && (
                          <div className="mt-2">
                            <button
                              type="button"
                              onClick={() => onUndoMoveOperation(op)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] hover:text-[#0F172A]"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Desfazer movimentação
                            </button>
                          </div>
                        )}
                    </div>
                  ))}
                </div>
              )}

              <span className="font-tabular mt-1 text-[10px] text-[#94A3B8]">
                {msg.timestamp}
              </span>
            </div>
          );
        })}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#2563EB]" />
            Analisando carteira e preparando ações...
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Input Form */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-[#E2E8F0] bg-[#F8FAFC] p-3"
      >
        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            placeholder="Peça uma ação no CRM (ex: Mova Alvorada para fechado)..."
            className="flex-1 resize-none rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Enviar comando ao agente"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#2563EB] text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );

  return (
    <>
      {/* Desktop docked panel */}
      <aside className="hidden h-full w-[392px] shrink-0 xl:block">
        {renderPanelContent()}
      </aside>

      {/* Mobile / smaller screens overlay drawer */}
      <div className="fixed inset-0 z-50 flex justify-end xl:hidden">
        <div
          className="fixed inset-0 bg-[#0F172A]/25 backdrop-blur-[1px]"
          onClick={onClose}
          aria-hidden="true"
        />
        <aside className="relative z-10 h-full w-full max-w-[392px] shadow-2xl">
          {renderPanelContent()}
        </aside>
      </div>
    </>
  );
};
