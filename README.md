# LabThec Magalhães — CRM B2B, ADS & Agente Operacional de IA

Sistema de gestão comercial e prospecção B2B com funil **Kanban drag-and-drop**, sincronização em tempo real com **Supabase**, **telemetria real de tráfego/ADS**, **deduplicação de prospects**, **webhook de respostas do WhatsApp** e **Agente Operacional de IA** com *Function Calling*.

---

## Principais Funcionalidades

- **Autenticação e Equipe (Supabase Auth + Fallback Local):** login e cadastro de colaboradores com sincronização compartilhada no Supabase. Sem `.env` configurado, o aplicativo funciona automaticamente em modo local (`localStorage` + memória).
- **Funil de Vendas Kanban:** 5 etapas (`Prospecção → Qualificação → Proposta Enviada → Negociação → Fechado Ganho`), arrastar e soltar (`@dnd-kit`), busca/filtros, toast com **Desfazer** e persistência imediata no banco.
- **Clientes, Atividades e Relatórios:** tabela ordenável com troca rápida de etapa, controle de follow-ups vinculados às contas, drawer completo de edição/notas e relatórios ponderados por probabilidade de fechamento.
- **Painel ADS & Telemetria Real:** acompanhamento de campanhas (`Google Ads`, `Meta Ads`, `LinkedIn Ads`, `Orgânico / Direto`) e funil de aquisição (*Cliques → Entradas no Site → Teste Grátis → Pagos*) alimentado ao vivo por `POST /api/track` e `GET /api/ads/traffic`.
- **Agente Operacional de IA (`Gemini`):** busca empresas sem site (via Serper.dev, Google Places ou scraper gratuito OpenStreetMap/Overpass), filtra duplicatas automaticamente por telefone/nome normalizados, cadastra leads no Kanban e gera abordagens de WhatsApp com aprovação humana obrigatória.
- **WhatsApp Bidirecional:** envio via **Evolution API**, **Meta Cloud API** ou link `wa.me` em 1 clique; webhook (`GET/POST /api/whatsapp/webhook`) recebe respostas dos leads, grava nota `[WhatsApp Lead]` e move automaticamente cards em `Prospecção` para `Qualificação`.

---

## Arquitetura

```mermaid
flowchart LR
  Sites["Sites / Produtos LabThec"] -->|"POST /api/track"| Server["Express + Vite (server.ts)"]
  WA["WhatsApp (Evolution / Meta Cloud)"] -->|"POST /api/whatsapp/webhook"| Server
  Server -->|"GET /api/ads/traffic & /api/whatsapp/events"| Front["CRM React + Tailwind (src/)"]
  Front -->|"POST /api/agent/operate"| Agent["Agente IA (server/agent.ts)"]
  Agent -->|"OpenStreetMap / Serper / Places"| Web["Fontes de Prospecção"]
  Front <-->|"Clientes, Notas, Atividades, Campanhas"| Supa["Supabase PostgreSQL + RLS"]
  Server <-->|"Eventos, Snapshots, Dedup, Notas WA"| Supa
```

---

## Stack Tecnológica

| Camada | Tecnologias |
| --- | --- |
| **Front-end** | React 19, TypeScript 5.8, Vite 7, Tailwind CSS 4, `@dnd-kit`, Lucide Icons |
| **Back-end** | Node.js, Express 5, `tsx`, `@google/genai` (Gemini) |
| **Banco & Auth** | Supabase (`@supabase/supabase-js`, PostgreSQL + Row Level Security) |
| **Identidade Visual** | Dark Mode (`#09090B` / `#141417`), acento Verde-Limão (`#A3E635`), gráficos (`#38BDF8`, `#A78BFA`, `#FBBF24`, `#FB7185`), tipografia Space Grotesk, Onest e JetBrains Mono (`tabular-nums`) |

---

## Estrutura do Projeto

```text
.
├── server.ts                    # Servidor Express + APIs REST + Vite middleware / static dist
├── server/
│   ├── agent.ts                 # Agente Operacional Gemini + prospecção + deduplicação
│   ├── supabaseServer.ts        # Persistência server-side, telemetria ADS, dedup e fila WhatsApp
│   └── whatsappWebhook.ts       # Parser de webhooks da Evolution API e Meta Cloud API
├── supabase/
│   └── schema.sql               # Schema idempotente (8 tabelas + índices + RLS + GRANTs)
├── src/
│   ├── App.tsx                  # Estado principal, sync Supabase, polling WhatsApp e navegação
│   ├── lib/supabase.ts          # Cliente Supabase browser e funções de persistência
│   ├── types/                   # Tipagens do CRM e do Agente IA
│   ├── data/initialData.ts      # Dados demonstrativos de fallback
│   └── components/              # Kanban, Tabela, Atividades, Relatórios, ADS, Login, Agente IA
├── .env.example                 # Modelo de variáveis de ambiente
└── package.json                 # Scripts de desenvolvimento, tipagem e build
```

---

## Como Rodar Localmente

### 1. Instalar dependências

```bash
npm install
```

### 2. Configurar variáveis de ambiente

Copie `.env.example` para `.env` na raiz do projeto e preencha apenas o que for usar:

```bash
cp .env.example .env
```

> **Modo local sem chaves:** se o `.env` não tiver credenciais do Supabase, o sistema sobe normalmente usando `localStorage` no front-end e armazenamento em memória no servidor.

### 3. Iniciar em desenvolvimento

```bash
npm run dev
```

Acesse em `http://localhost:3000`.

### 4. Validar tipagem e gerar build de produção

```bash
npm run typecheck
npm run build
npm start
```

> No PowerShell (Windows), para rodar em produção:
> ```powershell
> $env:NODE_ENV="production"; npx tsx server.ts
> ```

---

## Configuração do Supabase

1. Crie ou abra seu projeto no [Supabase Dashboard](https://supabase.com/dashboard).
2. Vá em **SQL Editor → New query**, cole todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
   - O script é **100% idempotente** (pode ser reexecutado com segurança) e cria 8 tabelas (`profiles`, `clients`, `client_notes`, `activities`, `ad_campaigns`, `project_traffic`, `tracking_events`, `prospect_dedup`), índices, políticas **RLS** e `GRANT`s explícitos.
3. Em **Project Settings → API Keys**, copie:
   - **Project URL** → `VITE_SUPABASE_URL` e `SUPABASE_URL`
   - **Publishable key** (ou `anon`) → `VITE_SUPABASE_ANON_KEY`
   - **Secret key** (ou `service_role`) → `SUPABASE_SERVICE_ROLE_KEY` *(usada apenas no servidor; nunca expor no front-end)*

---

## Variáveis de Ambiente

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `PORT` | Não | Porta do servidor Express (padrão `3000`) |
| `GEMINI_API_KEY` | Para Agente IA | Chave da API Gemini usada exclusivamente no servidor |
| `VITE_SUPABASE_URL` | Opcional | URL do projeto Supabase para o front-end (Auth e CRUD) |
| `VITE_SUPABASE_ANON_KEY` | Opcional | Chave pública (*Publishable/anon*) do Supabase para o front-end |
| `SUPABASE_URL` | Opcional | URL do projeto Supabase no servidor |
| `SUPABASE_SERVICE_ROLE_KEY` | Opcional | Chave secreta (*Secret/service_role*) para gravar telemetria, dedup e webhook WhatsApp ignorando RLS |
| `SERPER_API_KEY` | Opcional | Busca paga de prospects (sem ela usa OpenStreetMap gratuito) |
| `GOOGLE_PLACES_API_KEY` | Opcional | Alternativa ao Serper.dev para busca de empresas |
| `EVOLUTION_API_URL` / `EVOLUTION_API_KEY` / `EVOLUTION_INSTANCE` | Opcional | Envio de WhatsApp via Evolution API |
| `WHATSAPP_TOKEN` / `WHATSAPP_PHONE_ID` | Opcional | Envio de WhatsApp via Meta Cloud API |
| `WHATSAPP_VERIFY_TOKEN` | Opcional | Token de verificação (`hub.verify_token`) do webhook da Meta Cloud API |
| `WHATSAPP_WEBHOOK_SECRET` | Opcional | Segredo opcional exigido no `POST /api/whatsapp/webhook` via `?secret=` ou header `x-webhook-secret` |

---

## Endpoints da API

| Método e Rota | Descrição |
| --- | --- |
| `POST /api/agent/operate` | Executa o Agente Operacional de IA com histórico e contexto do funil |
| `POST /api/track` | Recebe eventos reais de telemetria (`page_view`, `free_trial_started`, `paid_conversion`) com CORS liberado e suporte a `sendBeacon` |
| `GET /api/ads/traffic` | Retorna o tráfego agregado dos últimos 30 dias vs. período anterior por projeto |
| `POST /api/whatsapp/send` | Envia mensagem via Evolution API, Meta Cloud API ou gera link `wa.me` |
| `GET /api/whatsapp/webhook` | Validação de desafio da Meta Cloud API (`hub.challenge`) |
| `POST /api/whatsapp/webhook` | Recebe respostas de leads (Evolution `messages.upsert` ou Meta Cloud), grava nota e move para `qualificacao` |
| `GET /api/whatsapp/events` | Lista eventos recentes do webhook (`?since=<ISO>`) para atualização da interface |
| `POST /api/dedup/register` | Registra empresa/telefone na tabela de deduplicação após aprovação manual |

### Exemplo de integração da telemetria nos sites externos

Adicione este snippet nos produtos (ex.: LabThec Cloud, Analytics, Portal B2B, API Integrador):

```html
<script>
  function trackLabThec(eventType, durationSeconds) {
    const payload = JSON.stringify({
      projectSlug: 'labthec-cloud',
      projectName: 'LabThec Cloud',
      eventType, // 'page_view' | 'free_trial_started' | 'paid_conversion'
      durationSeconds,
      referrer: document.referrer || ''
    });
    navigator.sendBeacon('https://SEU_DOMINIO/api/track', new Blob([payload], { type: 'text/plain' }));
  }

  trackLabThec('page_view');
</script>
```

---

## Licença

Uso interno — **LabThec Magalhães**.
