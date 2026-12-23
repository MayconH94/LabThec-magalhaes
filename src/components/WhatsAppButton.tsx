import React from 'react';
import { WhatsAppIcon } from './WhatsAppIcon';
import type { ClientCard } from '../types/crm';
import { buildWaUrl } from '../lib/whatsapp';

/** true quando o telefone do cliente gera um link válido do WhatsApp. */
export function canWhatsApp(client: Pick<ClientCard, 'phone'>): boolean {
  return buildWaUrl(client.phone, '') !== null;
}

export const NO_PHONE_HINT =
  'Sem telefone válido. Cadastre um número com DDD na gaveta do cliente.';

interface WhatsAppButtonProps {
  client: ClientCard;
  onOpen: (client: ClientCard) => void;
  /** "icon" para cards e linhas compactas; "labeled" mostra o texto. */
  variant?: 'icon' | 'labeled';
  className?: string;
}

const stop = (e: React.SyntheticEvent) => e.stopPropagation();

/**
 * Botão de WhatsApp seguro para ficar dentro de cards arrastáveis e linhas clicáveis:
 * não inicia arraste e não abre a gaveta. Sem telefone válido fica desabilitado (aria-disabled,
 * para continuar focável e mostrar a explicação).
 */
export const WhatsAppButton: React.FC<WhatsAppButtonProps> = ({
  client,
  onOpen,
  variant = 'icon',
  className = '',
}) => {
  const enabled = canWhatsApp(client);
  const contact = client.contactName?.trim() ?? '';
  const name = contact && contact !== 'A definir' ? contact : client.company;
  const label = enabled ? `Enviar WhatsApp para ${name}` : NO_PHONE_HINT;

  return (
    <button
      type="button"
      aria-disabled={!enabled}
      aria-label={label}
      title={label}
      // dnd-kit escuta mouse, toque, ponteiro e teclado no card: nenhum deles pode chegar lá
      onPointerDown={stop}
      onMouseDown={stop}
      onTouchStart={stop}
      onKeyDown={stop}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        if (enabled) onOpen(client);
      }}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md transition-colors ${
        enabled
          ? 'text-[#A1A1AA] hover:bg-[#A3E635]/10 hover:text-[#A3E635]'
          : 'cursor-not-allowed text-[#3F3F46]'
      } ${
        variant === 'labeled'
          ? 'h-8 border border-[#27272A] bg-[#141417] px-2.5 text-xs font-medium'
          : 'h-6 w-6'
      } ${className}`}
    >
      <WhatsAppIcon className="h-3.5 w-3.5" />
      {variant === 'labeled' && <span>WhatsApp</span>}
    </button>
  );
};
