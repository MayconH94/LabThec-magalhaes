import type { ClientCard } from '../types/crm';

export const WHATSAPP_TEMPLATES: { id: string; label: string; body: string }[] = [
  {
    id: 'primeiro-contato',
    label: 'Primeiro contato',
    body: 'Olá, {nome}! Aqui é {meu_nome}, da LabThec Magalhães. Gostaria de mostrar como podemos ajudar a {empresa}. Podemos conversar rapidinho?',
  },
  {
    id: 'follow-up',
    label: 'Follow-up',
    body: 'Oi, {nome}, tudo bem? Aqui é {meu_nome}, da LabThec Magalhães. Passando para saber se você conseguiu pensar na nossa conversa sobre a {empresa}. Fico à disposição!',
  },
  {
    id: 'envio-proposta',
    label: 'Envio de proposta',
    body: 'Olá, {nome}! Aqui é {meu_nome}, da LabThec Magalhães. Preparamos a proposta para a {empresa} e estou enviando para sua avaliação. Qualquer dúvida, é só me chamar.',
  },
  {
    id: 'reativacao',
    label: 'Reativação',
    body: 'Olá, {nome}, tudo bem? Aqui é {meu_nome}, da LabThec Magalhães. Faz um tempo que não nos falamos e quis saber como estão as coisas na {empresa}. Faz sentido retomarmos a conversa?',
  },
];

const HONORIFICS = /^(dr|dra|sr|sra|prof|profa|eng|enga)\.?$/i;

function firstName(contactName: string): string {
  const name = (contactName ?? '').trim();
  if (!name || /^a definir$/i.test(name)) return '';
  const parts = name.split(/\s+/);
  return HONORIFICS.test(parts[0]) && parts[1] ? `${parts[0]} ${parts[1]}` : parts[0];
}

/** `{nome}` vira o primeiro nome do contato; sem nome, o trecho é removido da saudação. */
export function fillTemplate(body: string, client: ClientCard, senderName: string): string {
  const nome = firstName(client.contactName);
  const template = nome
    ? body
    : body.replace(/^\{nome\},?\s*/, '').replace(/,?[ \t]*\{nome\}/g, '');
  const values: Record<string, string> = {
    nome,
    empresa: (client.company ?? '').trim() || 'sua empresa',
    meu_nome: (senderName ?? '').trim() || 'a equipe',
  };
  return template.replace(/\{(nome|empresa|meu_nome)\}/g, (_, key: string) => values[key]);
}

/** Telefone só com dígitos, sem DDI 55 e sem o 9º dígito do celular (mesma regra de App.tsx). */
export function canonicalPhone(raw: string): string {
  let d = (raw ?? '').replace(/\D/g, '');
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
  if (d.length === 11 && d[2] === '9') d = d.slice(0, 2) + d.slice(3);
  return d;
}

/** Link wa.me. Números com "+" são tratados como internacionais. `null` se o telefone for inválido. */
export function buildWaUrl(phone: string, message: string): string | null {
  const raw = (phone ?? '').trim();
  const international = raw.startsWith('+');
  let digits = raw.replace(/\D/g, '');
  if (!international) {
    digits = digits.replace(/^0+/, '');
    if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  }
  const brazilian = digits.startsWith('55') && (digits.length === 12 || digits.length === 13);
  const foreign =
    international && !digits.startsWith('55') && digits.length >= 8 && digits.length <= 15;
  if (!brazilian && !foreign) return null;

  // surrogate solto (emoji cortado) faria encodeURIComponent lançar erro
  const text = (message ?? '').replace(/\p{Surrogate}/gu, '');
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
