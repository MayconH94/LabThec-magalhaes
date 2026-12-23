import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { ClientCard } from '../types/crm';
import {
  WHATSAPP_TEMPLATES,
  buildWaUrl,
  fillTemplate,
} from '../lib/whatsapp';
import { NO_PHONE_HINT } from './WhatsAppButton';
import { WhatsAppIcon } from './WhatsAppIcon';

interface WhatsAppModalProps {
  client: ClientCard | null;
  /** Nome de quem envia, usado nas variáveis do modelo. */
  senderName: string;
  onClose: () => void;
  /** Chamado depois que o WhatsApp é aberto; quem envia a mensagem é o usuário. */
  onOpened: (client: ClientCard, message: string, registerNote: boolean) => void;
}

export const WhatsAppModal: React.FC<WhatsAppModalProps> = ({
  client,
  senderName,
  onClose,
  onOpened,
}) => {
  if (!client) return null;
  // key: ao trocar de cliente o estado interno recomeça do modelo inicial
  return (
    <WhatsAppModalBody
      key={client.id}
      client={client}
      senderName={senderName}
      onClose={onClose}
      onOpened={onOpened}
    />
  );
};

const WhatsAppModalBody: React.FC<WhatsAppModalProps & { client: ClientCard }> = ({
  client,
  senderName,
  onClose,
  onOpened,
}) => {
  const firstTemplate = WHATSAPP_TEMPLATES[0];
  const [templateId, setTemplateId] = useState<string>(firstTemplate?.id ?? '');
  const [message, setMessage] = useState<string>(() =>
    firstTemplate ? fillTemplate(firstTemplate.body, client, senderName) : ''
  );
  const [registerNote, setRegisterNote] = useState(true);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const url = buildWaUrl(client.phone, message);
  const phoneOk = buildWaUrl(client.phone, '') !== null;
  const canOpen = phoneOk && url !== null && message.trim().length > 0;

  useEffect(() => {
    textareaRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const pickTemplate = (id: string) => {
    const template = WHATSAPP_TEMPLATES.find((t) => t.id === id);
    if (!template) return;
    setTemplateId(id);
    setMessage(fillTemplate(template.body, client, senderName));
  };

  const handleOpen = () => {
    if (!canOpen || !url) return;
    window.open(url, '_blank', 'noopener,noreferrer');
    onOpened(client, message.trim(), registerNote);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`WhatsApp para ${client.company}`}
        className="relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[#27272A] bg-[#111113] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#222226] px-5 py-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
              <WhatsAppIcon className="h-3.5 w-3.5 text-[#A3E635]" />
              WhatsApp
            </p>
            <h2 className="mt-0.5 truncate text-base font-semibold text-[#FAFAFA]">
              {client.contactName && client.contactName !== 'A definir'
                ? client.contactName
                : client.company}
            </h2>
            <p className="truncate text-xs text-[#71717A]">
              {client.company}
              {client.phone ? ` · ${client.phone}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-md p-1.5 text-[#A1A1AA] hover:bg-[#18181B] hover:text-[#FAFAFA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          {!phoneOk && (
            <p
              role="alert"
              className="rounded-md border border-[#FB7185]/30 bg-[#FB7185]/10 px-3 py-2 text-xs text-[#FDA4AF]"
            >
              {NO_PHONE_HINT}
            </p>
          )}

          <div>
            <p className="mb-1.5 text-xs font-medium text-[#A1A1AA]">Modelo de mensagem</p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Modelos de mensagem">
              {WHATSAPP_TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => pickTemplate(t.id)}
                  aria-pressed={templateId === t.id}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    templateId === t.id
                      ? 'border-[#A3E635]/50 bg-[#A3E635]/12 text-[#BEF264]'
                      : 'border-[#27272A] bg-[#141417] text-[#A1A1AA] hover:border-[#3F3F46] hover:text-[#FAFAFA]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="wa-message" className="mb-1.5 block text-xs font-medium text-[#A1A1AA]">
              Mensagem (você pode editar)
            </label>
            <textarea
              id="wa-message"
              ref={textareaRef}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={6}
              className="w-full resize-y rounded-md border border-[#27272A] bg-[#0E0E11] px-3 py-2 text-[13px] leading-relaxed text-[#FAFAFA] placeholder:text-[#71717A] focus:border-[#A3E635] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/20"
            />
            <p className="mt-1 text-[11px] text-[#71717A]">
              O WhatsApp abre em uma nova aba com o texto pronto. Quem envia é você.
            </p>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-[#E4E4E7]">
            <input
              type="checkbox"
              checked={registerNote}
              onChange={(e) => setRegisterNote(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#A3E635]"
            />
            Registrar uma anotação no histórico do cliente
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#222226] bg-[#0E0E11] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#27272A] bg-[#141417] px-3 py-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#FAFAFA]"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleOpen}
            disabled={!canOpen}
            title={phoneOk ? undefined : NO_PHONE_HINT}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#A3E635] px-3.5 py-1.5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#BEF264] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Abrir WhatsApp
          </button>
        </div>
      </div>
    </div>
  );
};
