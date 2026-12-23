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
import { WhatsAppButton } from './WhatsAppButton';

interface ClientDrawerProps {
  client: ClientCard | null;
  owners: Owner[];
  onClose: () => void;
  onSave: (updated: ClientCard) => void;
  onDelete: (clientId: string) => void;
  onAddNote: (clientId: string, content: string) => void;
  onTriggerAgent: (client: ClientCard) => void;
  onWhatsApp: (client: ClientCard) => void;
}

export const ClientDrawer: React.FC<ClientDrawerProps> = ({
  client,
  owners,
  onClose,
  onSave,
  onDelete,
  onAddNote,
  onTriggerAgent,
  onWhatsApp,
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
        className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        aria-label="Detalhes do cliente"
        className="relative z-10 flex h-full w-full max-w-[520px] flex-col border-l border-[#222226] bg-[#111113] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#222226] px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-tabular text-[11px] font-medium text-[#71717A]">
                #{client.id.replace(/^cli-/, '').slice(0, 6)}
              </span>
              <span className="text-[#3F3F46]">·</span>
              <span className="truncate text-[11px] font-medium text-[#A1A1AA]">
                {form.segment || 'Sem setor'}
              </span>
            </div>
            <h2 className="mt-0.5 truncate text-base font-semibold text-[#FAFAFA] sm:text-lg">
              {form.company}
            </h2>
            <p className="font-tabular text-sm font-semibold text-[#A3E635]">
              {formatBRL(form.value)}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <WhatsAppButton
              client={form}
              onOpen={onWhatsApp}
              variant="labeled"
              className="h-auto py-1.5"
            />
            <button
              type="button"
              onClick={() => onTriggerAgent(form)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#27272A] bg-[#141417] px-2.5 py-1.5 text-xs font-medium text-[#FAFAFA] transition-colors hover:border-[#A3E635]/50 hover:text-[#A3E635]"
            >
              <Bot className="h-3.5 w-3.5 text-[#A3E635]" />
              <span className="hidden sm:inline">Acionar agente</span>
              <span className="sm:hidden">Agente</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar painel"
              className="rounded-md p-1.5 text-[#A1A1AA] hover:bg-[#18181B] hover:text-[#FAFAFA]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Horizontal Stage Selector */}
        <div className="border-b border-[#222226] bg-[#0E0E11] px-4 py-3 sm:px-6">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
            Etapa do funil
          </p>
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 sm:grid sm:grid-cols-5 sm:gap-1 sm:overflow-visible sm:pb-0">
            {PIPELINE_STAGES.map((stage) => {
              const active = form.stageId === stage.id;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => handleFieldChange('stageId', stage.id as StageId)}
                  className={`shrink-0 rounded-md px-2.5 py-1.5 text-center text-[11px] font-medium transition-colors sm:shrink sm:truncate sm:px-1.5 ${
                    active
                      ? 'bg-[#A3E635] text-[#09090B] font-semibold'
                      : 'bg-[#141417] text-[#A1A1AA] border border-[#27272A] hover:border-[#3F3F46] hover:text-[#FAFAFA]'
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
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-6 sm:px-6 sm:py-5">
          {/* Edit Form */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Empresa
              </label>
              <input
                type="text"
                value={form.company}
                onChange={(e) => handleFieldChange('company', e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Contato principal
              </label>
              <input
                type="text"
                value={form.contactName}
                onChange={(e) => handleFieldChange('contactName', e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Cargo
              </label>
              <input
                type="text"
                value={form.contactRole}
                onChange={(e) => handleFieldChange('contactRole', e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-[#A1A1AA]">
                <Mail className="h-3 w-3 text-[#71717A]" />
                E-mail
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => handleFieldChange('email', e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-[#A1A1AA]">
                <Phone className="h-3 w-3 text-[#71717A]" />
                Telefone
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => handleFieldChange('phone', e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA]">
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
                className="font-tabular mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Segmento
              </label>
              <input
                type="text"
                value={form.segment}
                onChange={(e) => handleFieldChange('segment', e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Prioridade
              </label>
              <select
                value={form.priority}
                onChange={(e) =>
                  handleFieldChange('priority', e.target.value as Priority)
                }
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              >
                <option value="alta">Alta</option>
                <option value="media">Média</option>
                <option value="baixa">Baixa</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Responsável
              </label>
              <select
                value={form.ownerId}
                onChange={(e) => handleFieldChange('ownerId', e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              >
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="flex items-center gap-1 text-xs font-medium text-[#A1A1AA]">
                <Calendar className="h-3 w-3 text-[#71717A]" />
                Previsão de fechamento
              </label>
              <input
                type="date"
                value={form.expectedClose}
                onChange={(e) => handleFieldChange('expectedClose', e.target.value)}
                className="font-tabular mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#A1A1AA]">
                Próximo passo
              </label>
              <input
                type="text"
                value={form.nextStep}
                onChange={(e) => handleFieldChange('nextStep', e.target.value)}
                placeholder="Ex.: Enviar minuta contratual até sexta"
                className="mt-1 h-9 w-full rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
            </div>
          </div>

          {/* Notes History */}
          <div className="border-t border-[#222226] pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#71717A]">
              Histórico de anotações ({client.notes.length})
            </h3>

            <form onSubmit={handleSubmitNote} className="mt-3 flex gap-2">
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder={`Registrar nota como ${CURRENT_USER.shortName}...`}
                className="h-9 flex-1 rounded-md border border-[#27272A] bg-[#0E0E11] px-3 text-[13px] text-[#FAFAFA] placeholder:text-[#71717A] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#18181B] border border-[#27272A] px-3 text-xs font-medium text-[#FAFAFA] hover:border-[#A3E635]/50 hover:text-[#A3E635]"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                Salvar
              </button>
            </form>

            <div className="mt-4 space-y-3">
              {client.notes.length === 0 ? (
                <p className="text-xs text-[#71717A]">
                  Nenhuma anotação registrada ainda para esta conta.
                </p>
              ) : (
                client.notes.map((note) => {
                  const author = getOwnerById(note.authorId);
                  return (
                    <div
                      key={note.id}
                      className="rounded-lg border border-[#222226] bg-[#141417] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Avatar
                            name={author.name}
                            initials={author.initials}
                            size="xs"
                          />
                          <span className="text-xs font-medium text-[#E4E4E7]">
                            {author.name}
                          </span>
                        </div>
                        <span className="font-tabular text-[11px] text-[#71717A]">
                          {note.createdAt}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-[#A1A1AA]">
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
        <div className="flex items-center justify-between border-t border-[#222226] bg-[#0E0E11] px-6 py-3">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#71717A] hover:bg-[#FB7185]/10 hover:text-[#FB7185]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Excluir conta
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#FB7185]">
                Confirmar exclusão?
              </span>
              <button
                type="button"
                onClick={() => onDelete(client.id)}
                className="rounded-md bg-[#E11D48] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#BE123C]"
              >
                Sim, excluir
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-md border border-[#27272A] bg-[#141417] px-2.5 py-1 text-xs font-medium text-[#A1A1AA] hover:text-[#FAFAFA]"
              >
                Cancelar
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-[#A3E635] px-4 py-1.5 text-xs font-semibold text-[#09090B] hover:bg-[#BEF264]"
          >
            Concluir
          </button>
        </div>
      </aside>
    </div>
  );
};
