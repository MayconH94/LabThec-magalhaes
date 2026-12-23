import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import {
  friendlyAgentError,
  runAgentOperation,
  type AgentOperateRequest,
} from './server/agent';
import {
  deleteTrackedProject,
  getAggregatedProjectTraffic,
  getRecentWhatsAppUpdates,
  parseTrackingInput,
  processInboundWhatsAppReply,
  recordTrackingEvent,
  registerDedupProspect,
  registerTrackedProject,
} from './server/supabaseServer';
import {
  getProspectQuota,
  parseProspectSearchInput,
  runProspectSearch,
} from './server/prospectSearch';
import { extractInboundMessages } from './server/whatsappWebhook';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TRACK_RATE_LIMIT_PER_MIN = 600;
const trackHits = new Map<string, { count: number; resetAt: number }>();

/** Limite simples por IP para o endpoint público /api/track. */
function isTrackRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = trackHits.get(ip);
  if (!entry || now >= entry.resetAt) {
    if (trackHits.size > 5000) {
      for (const [key, value] of trackHits) {
        if (now >= value.resetAt) trackHits.delete(key);
      }
    }
    trackHits.set(ip, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count += 1;
  return entry.count > TRACK_RATE_LIMIT_PER_MIN;
}

function setTrackCorsHeaders(res: express.Response): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '2mb' }));

  app.post('/api/agent/operate', async (req, res) => {
    try {
      const body = req.body as AgentOperateRequest;
      if (!body || typeof body.message !== 'string' || !body.message.trim()) {
        res.status(400).json({ error: 'Mensagem inválida.' });
        return;
      }

      const result = await runAgentOperation(body);
      res.json(result);
    } catch (err) {
      console.error('Erro no /api/agent/operate:', err);
      res.status(500).json({ error: friendlyAgentError(err) });
    }
  });

  // ---------------------------------------------------------------------------
  // Radar de Leads — busca direta de prospects, sem passar pelo chat do agente
  // ---------------------------------------------------------------------------
  app.get('/api/prospects/quota', (_req, res) => {
    try {
      res.json(getProspectQuota());
    } catch (err) {
      console.error('Erro no /api/prospects/quota:', err);
      res.status(500).json({ ok: false, error: 'Falha ao consultar a cota.' });
    }
  });

  app.post('/api/prospects/search', async (req, res) => {
    try {
      const parsed = parseProspectSearchInput(req.body);
      if (!parsed.ok) {
        res.status(400).json({ ok: false, error: parsed.error });
        return;
      }
      const result = await runProspectSearch(parsed.value);
      res.status(result.ok ? 200 : 502).json(result);
    } catch (err) {
      console.error('Erro no /api/prospects/search:', err);
      res.status(502).json({ ok: false, error: 'Falha ao buscar empresas. Tente novamente.' });
    }
  });

  app.post('/api/whatsapp/send', async (req, res) => {
    try {
      const { phone, message } = (req.body ?? {}) as {
        phone?: string;
        message?: string;
      };
      const digits = (phone ?? '').replace(/\D/g, '');
      if (!digits || !message?.trim()) {
        res.status(400).json({ error: 'Telefone e mensagem são obrigatórios.' });
        return;
      }

      const normalizedPhone = digits.startsWith('55') ? digits : `55${digits}`;

      // 1. Evolution API (se configurada)
      const evoUrl = process.env.EVOLUTION_API_URL?.trim();
      const evoKey = process.env.EVOLUTION_API_KEY?.trim();
      const evoInstance = process.env.EVOLUTION_INSTANCE?.trim();
      if (evoUrl && evoKey && evoInstance) {
        const evoResp = await fetch(
          `${evoUrl.replace(/\/$/, '')}/message/sendText/${evoInstance}`,
          {
            method: 'POST',
            headers: {
              apikey: evoKey,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              number: normalizedPhone,
              text: message,
            }),
          }
        );
        if (!evoResp.ok) {
          res.status(502).json({ error: 'Falha ao enviar pela Evolution API.' });
          return;
        }
        res.json({ ok: true, mode: 'evolution' });
        return;
      }

      // 2. Meta WhatsApp Cloud API (se configurada)
      const waToken = process.env.WHATSAPP_TOKEN?.trim();
      const waPhoneId = process.env.WHATSAPP_PHONE_ID?.trim();
      if (waToken && waPhoneId) {
        const metaResp = await fetch(
          `https://graph.facebook.com/v21.0/${waPhoneId}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${waToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: normalizedPhone,
              type: 'text',
              text: { body: message },
            }),
          }
        );
        if (!metaResp.ok) {
          res.status(502).json({ error: 'Falha ao enviar pela Cloud API.' });
          return;
        }
        res.json({ ok: true, mode: 'meta_cloud' });
        return;
      }

      // 3. Fallback direto via link wa.me
      const waUrl = `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(
        message
      )}`;
      res.json({ ok: true, mode: 'wa_me', waUrl });
    } catch (err) {
      console.error('Erro no /api/whatsapp/send:', err);
      res.status(500).json({ error: 'Erro ao processar envio de WhatsApp.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Telemetria real dos sites (ADS) — recebe eventos de sites externos
  // ---------------------------------------------------------------------------
  app.options('/api/track', (_req, res) => {
    setTrackCorsHeaders(res);
    res.status(204).end();
  });

  // text/plain permite navigator.sendBeacon sem preflight; o JSON é interpretado abaixo.
  app.post(
    '/api/track',
    express.text({ type: 'text/plain', limit: '16kb' }),
    async (req, res) => {
      setTrackCorsHeaders(res);
      try {
        if (isTrackRateLimited(req.ip ?? 'unknown')) {
          res.status(429).json({ ok: false, error: 'Muitas requisições. Tente novamente em instantes.' });
          return;
        }

        let body: unknown = req.body;
        if (typeof body === 'string') {
          try {
            body = JSON.parse(body);
          } catch {
            res.status(400).json({ ok: false, error: 'JSON inválido.' });
            return;
          }
        }

        const parsed = parseTrackingInput(body);
        if (!parsed.ok) {
          res.status(400).json({ ok: false, error: parsed.error });
          return;
        }

        const { stored } = await recordTrackingEvent(parsed.value);
        res.json({ ok: true, stored });
      } catch (err) {
        console.error('Erro no /api/track:', err);
        res.status(500).json({ ok: false, error: 'Falha ao registrar evento.' });
      }
    }
  );

  app.get('/api/ads/traffic', async (_req, res) => {
    try {
      res.json(await getAggregatedProjectTraffic());
    } catch (err) {
      console.error('Erro no /api/ads/traffic:', err);
      res.status(500).json({ error: 'Falha ao agregar o tráfego dos projetos.' });
    }
  });

  app.post('/api/ads/projects', async (req, res) => {
    try {
      const body = (req.body ?? {}) as { name?: unknown; url?: unknown; slug?: unknown };
      const result = await registerTrackedProject(body);
      if (!result.ok) {
        res.status(400).json(result);
        return;
      }
      res.json(result);
    } catch (err) {
      console.error('Erro no POST /api/ads/projects:', err);
      res.status(500).json({ ok: false, error: 'Falha ao registrar o site.' });
    }
  });

  app.delete('/api/ads/projects/:slug', async (req, res) => {
    try {
      const result = await deleteTrackedProject(req.params.slug);
      if (!result.ok) {
        res.status(400).json(result);
        return;
      }
      res.json(result);
    } catch (err) {
      console.error('Erro no DELETE /api/ads/projects:', err);
      res.status(500).json({ ok: false, error: 'Falha ao remover o site.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Webhook de respostas do WhatsApp (Evolution API e Meta Cloud API)
  // ---------------------------------------------------------------------------
  app.get('/api/whatsapp/webhook', (req, res) => {
    const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim();
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (verifyToken && mode === 'subscribe' && token === verifyToken) {
      res.status(200).type('text/plain').send(String(challenge ?? ''));
      return;
    }
    res.sendStatus(403);
  });

  app.post('/api/whatsapp/webhook', async (req, res) => {
    // Segredo opcional: se WHATSAPP_WEBHOOK_SECRET existir, exige ?secret= ou header x-webhook-secret.
    const webhookSecret = process.env.WHATSAPP_WEBHOOK_SECRET?.trim();
    if (webhookSecret) {
      const provided = req.query.secret ?? req.header('x-webhook-secret');
      if (provided !== webhookSecret) {
        res.sendStatus(403);
        return;
      }
    }

    try {
      const messages = extractInboundMessages(req.body);
      let processed = 0;
      for (const m of messages) {
        try {
          const update = await processInboundWhatsAppReply({
            phone: m.phone,
            message: m.message,
            senderName: m.senderName,
            messageId: m.messageId,
          });
          if (update) processed += 1;
        } catch (err) {
          console.error('Erro ao processar mensagem do webhook WhatsApp:', err);
        }
      }
      // Sempre 200: provedores reenviam o webhook em caso de erro.
      res.status(200).json({ ok: true, processed });
    } catch (err) {
      console.error('Erro no /api/whatsapp/webhook:', err);
      res.status(200).json({ ok: true, processed: 0 });
    }
  });

  app.get('/api/whatsapp/events', (req, res) => {
    const since = typeof req.query.since === 'string' ? req.query.since : undefined;
    res.json({ events: getRecentWhatsAppUpdates(since) });
  });

  // O front chama este endpoint depois que o usuário aprova um create_client (modo "revisar").
  app.post('/api/dedup/register', async (req, res) => {
    try {
      const { company, phone, clientId } = (req.body ?? {}) as {
        company?: string;
        phone?: string;
        clientId?: string;
      };
      if (typeof company !== 'string' || !company.trim()) {
        res.status(400).json({ ok: false, error: 'company é obrigatório.' });
        return;
      }
      await registerDedupProspect(
        company,
        typeof phone === 'string' ? phone : undefined,
        typeof clientId === 'string' ? clientId : undefined
      );
      res.json({ ok: true });
    } catch (err) {
      console.error('Erro no /api/dedup/register:', err);
      res.status(500).json({ ok: false, error: 'Falha ao registrar dedup.' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, () => {
    console.log(`LabThec Magalhães ativo em http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Erro fatal ao iniciar servidor:', err);
  process.exit(1);
});
