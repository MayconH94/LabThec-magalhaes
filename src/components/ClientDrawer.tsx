import React, { useEffect, useState } from 'react';
import {
  Bot,
  Calendar,
  Mail,
  MessageSquarePlus,
  Phone,
  Trash2,
  X,
} from 'lucide-react';
import type { ClientCard, Owner, Priority, StageId } from '../types/crm';
import {
  CURRENT_USER,
  PIPELINE_STAGES,
  formatBRL,
  getOwnerById,
} from '../data/initialData';
import { Avatar } from './Avatar';

interface ClientDrawerProps {
  client: ClientCard | null;
  owners: Owner[];
  onClose: () => void;
  onSave: (updated: ClientCard) => void;
  onDelete: (clientId: string) => void;
  onAddNote: (clientId: string, content: string) => void;
  onTriggerAgent: (client: ClientCard) => void;
}

export const ClientDrawer: React.FC<ClientDrawerProps> = ({
  client,
  owners,
  onClose,
  onSave,
  onDelete,
  onAddNote,
  onTriggerAgent,
}) => {
  const [form, setForm] = useState<ClientCard | null>(client);
  const [noteInput, setNoteInput] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setForm(client);
    setNoteInput('');
    setConfirmDelete(false);
  }, [client]);

  if (!client || !form) return null;

  const handleFieldChange = <K extends keyof ClientCard>(
    key: K,
    value: ClientCard[K]
  ) => {
    const next = { ...form, [key]: value };
    setForm(next);
    onSave(next);
  };

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteInput.trim();
    if (!trimmed) return;
    onAddNote(client.id, trimmed);
    setNoteInput('');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#0F172A]/25 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        aria-label="Detalhes do cliente"
        className="relative z-10 flex h-full w-full max-w-[520px] flex-col border-l border-[#E2E8F0] bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-tabular text-[11px] font-medium text-[#64748B]">
                #{client.id.replace('cli-', '')}
              </span>
              <span className="text-[#CBD5E1]">·</span>
              <span className="text-[11px] font-medium text-[#64748B]">
                {form.segment || 'Sem setor'}
              </span>
            </div>
            <h2 className="mt-0.5 truncate text-lg font-semibold text-[#0F172A]">
              {form.company}
            </h2>
            <p className="font-tabular text-sm font-semibold text-[#2563EB]">
              {formatBRL(form.value)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onTriggerAgent(form)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#2563EB] hover:text-[#2563EB]"
            >
              <Bot className="h-3.5 w-3.5 text-[#2563EB]" />
              Acionar agente
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar painel"
              className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Horizontal Stage Selector */}
        <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-6 py-3">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
            Etapa do funil
          </p>
          <div className="grid grid-cols-5 gap-1">
            {PIPELINE_STAGES.map((stage) => {
              const active = form.stageId === stage.id;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => handleFieldChange('stageId', stage.id as StageId)}
                  className={`rounded-md px-1.5 py-1.5 text-center text-[11px] font-medium transition-colors truncate ${
                    active
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-white text-[#475569] border border-[#E2E8F0] hover:border-[#CBD5E1] hover:text-[#0F172A]'
                  }`}
                  title={stage.title}
                >
                  {stage.title.split(' ')[0]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Edit Form */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#475569]">
                Empresa
              </label>
              <input
                type="text"
                value={form.company}
                onChange={(e) => handleFieldChange('company', e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569]">
                Contato principal
              </label>
              <input
                type="text"
                value={form.contactName}
                onChange={(e) => handleFieldChange('contactName', e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569]">
                Cargo
              </label>
              <input
                type="text"
                value={form.contactRole}
                onChange={(e) => handleFieldChange('contactRole', e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-[#475569]">
                <Mail className="h-3 w-3 text-[#94A3B8]" />
                E-mail
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => handleFieldChange('email', e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-[#475569]">
                <Phone className="h-3 w-3 text-[#94A3B8]" />
                Telefone
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => handleFieldChange('phone', e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569]">
                Valor estimado (BRL)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={form.value}
                onChange={(e) =>
                  handleFieldChange('value', Math.max(0, Number(e.target.value) || 0))
                }
                className="font-tabular mt-1 h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569]">
                Segmento
              </label>
              <input
                type="text"
                value={form.segment}
                onChange={(e) => handleFieldChange('segment', e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569]">
                Prioridade
              </label>
              <select
                value={form.priority}
                onChange={(e) =>
                  handleFieldChange('priority', e.target.value as Priority)
                }
                className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              >
                <option value="alta">Alta</option>
                <option value="media">Média</option>
                <option value="baixa">Baixa</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569]">
                Responsável
              </label>
              <select
                value={form.ownerId}
                onChange={(e) => handleFieldChange('ownerId', e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              >
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="flex items-center gap-1 text-xs font-medium text-[#475569]">
                <Calendar className="h-3 w-3 text-[#94A3B8]" />
                Previsão de fechamento
              </label>
              <input
                type="date"
                value={form.expectedClose}
                onChange={(e) => handleFieldChange('expectedClose', e.target.value)}
                className="font-tabular mt-1 h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#475569]">
                Próximo passo
              </label>
              <input
                type="text"
                value={form.nextStep}
                onChange={(e) => handleFieldChange('nextStep', e.target.value)}
                placeholder="Ex.: Enviar minuta contratual até sexta"
                className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>
          </div>

          {/* Notes History */}
          <div className="border-t border-[#E2E8F0] pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Histórico de anotações ({client.notes.length})
            </h3>

            <form onSubmit={handleSubmitNote} className="mt-3 flex gap-2">
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder={`Registrar nota como ${CURRENT_USER.shortName}...`}
                className="h-9 flex-1 rounded-md border border-[#E2E8F0] px-3 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] px-3 text-xs font-medium text-white hover:bg-[#1E293B]"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                Salvar
              </button>
            </form>

            <div className="mt-4 space-y-3">
              {client.notes.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">
                  Nenhuma anotação registrada ainda para esta conta.
                </p>
              ) : (
                client.notes.map((note) => {
                  const author = getOwnerById(note.authorId);
                  return (
                    <div
                      key={note.id}
                      className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Avatar
                            name={author.name}
                            initials={author.initials}
                            size="xs"
                          />
                          <span className="text-xs font-medium text-[#334155]">
                            {author.name}
                          </span>
                        </div>
                        <span className="font-tabular text-[11px] text-[#94A3B8]">
                          {note.createdAt}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-[#334155]">
                        {note.content}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Footer Delete */}
        <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-3">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#64748B] hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Excluir conta
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#B91C1C]">
                Confirmar exclusão?
              </span>
              <button
                type="button"
                onClick={() => onDelete(client.id)}
                className="rounded-md bg-[#DC2626] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#B91C1C]"
              >
                Sim, excluir
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#475569] hover:bg-[#F1F5F9]"
              >
                Cancelar
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-[#2563EB] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#1D4ED8]"
          >
            Concluir
          </button>
        </div>
      </aside>
    </div>
  );
};
