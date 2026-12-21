/**
 * Extração de mensagens recebidas dos webhooks de WhatsApp (funções puras).
 * Suporta Evolution API (`messages.upsert`) e Meta WhatsApp Cloud API.
 */

export interface InboundWhatsAppMessage {
  phone: string;
  message: string;
  senderName: string;
  messageId?: string;
  source: 'evolution' | 'meta_cloud';
}

type Json = Record<string, unknown>;

function isObj(v: unknown): v is Json {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function extractEvolution(body: Json): InboundWhatsAppMessage[] {
  const event = str(body.event).toLowerCase().replace(/_/g, '.');
  if (event !== 'messages.upsert') return [];

  const rawData = body.data;
  const items: unknown[] = Array.isArray(rawData)
    ? rawData
    : isObj(rawData) && Array.isArray(rawData.messages)
      ? rawData.messages
      : [rawData];

  const out: InboundWhatsAppMessage[] = [];
  for (const item of items) {
    if (!isObj(item) || !isObj(item.key)) continue;
    const key = item.key;
    if (key.fromMe === true) continue;

    const jid = str(key.remoteJid);
    if (!jid.endsWith('@s.whatsapp.net')) continue; // ignora grupos (@g.us), broadcast e @lid
    const phone = jid.split('@')[0].split(':')[0].replace(/\D/g, '');
    if (!phone) continue;

    const msg = isObj(item.message) ? item.message : {};
    const ext = isObj(msg.extendedTextMessage) ? msg.extendedTextMessage : {};
    const image = isObj(msg.imageMessage) ? msg.imageMessage : {};
    const video = isObj(msg.videoMessage) ? msg.videoMessage : {};
    let text =
      str(msg.conversation) || str(ext.text) || str(image.caption) || str(video.caption);
    if (!text.trim() && Object.keys(msg).length > 0) {
      text = `[${str(item.messageType) || 'mídia'}]`;
    }
    if (!text.trim()) continue;

    out.push({
      phone,
      message: text.trim(),
      senderName: str(item.pushName),
      messageId: str(key.id) || undefined,
      source: 'evolution',
    });
  }
  return out;
}

function extractMeta(body: Json): InboundWhatsAppMessage[] {
  if (!Array.isArray(body.entry)) return [];
  const out: InboundWhatsAppMessage[] = [];

  for (const entry of body.entry) {
    if (!isObj(entry) || !Array.isArray(entry.changes)) continue;
    for (const change of entry.changes) {
      if (!isObj(change) || !isObj(change.value)) continue;
      const value = change.value;
      if (!Array.isArray(value.messages)) continue; // "statuses" (entregue/lido) não são respostas

      const contacts = Array.isArray(value.contacts) ? value.contacts.filter(isObj) : [];
      for (const m of value.messages) {
        if (!isObj(m)) continue;
        const from = str(m.from).replace(/\D/g, '');
        if (!from) continue;

        const type = str(m.type);
        const text = isObj(m.text) ? str(m.text.body) : '';
        const message = text.trim() || (type ? `[${type}]` : '');
        if (!message) continue;

        const contact =
          contacts.find((c) => str(c.wa_id).replace(/\D/g, '') === from) ?? contacts[0];
        const profile = contact && isObj(contact.profile) ? contact.profile : {};

        out.push({
          phone: from,
          message,
          senderName: str(profile.name),
          messageId: str(m.id) || undefined,
          source: 'meta_cloud',
        });
      }
    }
  }
  return out;
}

export function extractInboundMessages(body: unknown): InboundWhatsAppMessage[] {
  if (!isObj(body)) return [];
  return [...extractEvolution(body), ...extractMeta(body)];
}
