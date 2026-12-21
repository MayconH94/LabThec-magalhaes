# Escopo Executivo & Arquitetura — LabThec Magalhães (Sistema de Prospecção B2B)

Este documento define o escopo técnico, o estado atual implementado e as frentes de trabalho prontas para execução pelos agentes no repositório **LabThec-magalhaes** (`C:\Users\mayco\.gemini\antigravity\scratch\vertice-crm`).

---

## 1. Visão Geral e Identidade

- **Produto:** LabThec Magalhães — Sistema de Prospecção B2B, Funil Kanban, Gestão de ADS e Agente Operacional de IA.
- **Tema e Tipografia:** Dark Mode (`#09090B` / `#141417`) com acento Verde-Limão (`#A3E635`), gráficos coloridos (`#38BDF8`, `#A78BFA`, `#FBBF24`, `#FB7185`, `#A3E635`), títulos em `Space Grotesk`, corpo em `Onest` e números/moeda em `JetBrains Mono` (`tabular-nums`).

---

## 2. Módulos Já Implementados

| Módulo | Arquivo(s) Principal(is) | Responsabilidade |
| :--- | :--- | :--- |
| **Autenticação & Equipe** | `src/components/LoginScreen.tsx`, `src/lib/supabase.ts`, `supabase/schema.sql` | Login e cadastro de novos colaboradores com Supabase Auth + fallback local automático quando `.env` não está configurado. |
| **Shell & Navegação** | `src/App.tsx`, `src/components/Sidebar.tsx` | Sidebar retrátil (`256px` / `68px`), meta mensal, perfil autenticado, logout e troca entre 5 seções. |
| **Funil Kanban** | `src/components/KanbanBoard.tsx`, `KanbanColumn.tsx`, `KanbanCard.tsx` | Drag-and-drop entre 5 etapas (`prospeccao`, `qualificacao`, `proposta`, `negociacao`, `fechado`), filtros, métricas e toast com **Desfazer**. |
| **Visões Complementares** | `ClientsTableView.tsx`, `ActivitiesView.tsx`, `ReportsView.tsx`, `ClientDrawer.tsx`, `NewClientModal.tsx` | Tabela ordenável, follow-ups vinculados, relatórios coloridos ponderados por probabilidade e edição completa de contas. |
| **Aba ADS & Tráfego** | `src/components/AdsView.tsx` | Medição de **Entradas no Site**, **Chegada ao Teste Grátis**, conversão por projeto (`ProjectTraffic`) e controle de campanhas (`AdCampaign`). |
| **Agente Operacional IA** | `server/agent.ts`, `server.ts`, `src/components/AgentPanel.tsx` | Function Calling com Gemini (`gemini-2.5-flash` por padrão), scraper gratuito via OpenStreetMap, preenchimento automático no CRM e fila de WhatsApp com aprovação humana. |

---

## 3. Fluxo do Agente de Prospecção (Sem Site → CRM → WhatsApp)

1. **Busca (`search_prospects_no_site` em `server/agent.ts`):**
   - Usa `SERPER_API_KEY` ou `GOOGLE_PLACES_API_KEY` se configuradas no `.env`.
   - Caso contrário, usa automaticamente o **scraper gratuito `searchViaOpenStreetMapScraper`** (Nominatim + Overpass API), filtrando empresas **sem `website`** e priorizando as que possuem telefone.
2. **Preenchimento automático do CRM (`create_client`):**
   - Em loop multi-turn, o agente cadastra cada empresa encontrada na etapa `prospeccao` do Kanban e sincroniza com o Supabase (`upsertClientInSupabase`).
3. **Abordagem no WhatsApp (`send_whatsapp_prospect` + `POST /api/whatsapp/send`):**
   - Sempre fica `pending` exigindo clique humano em **Enviar WhatsApp** no `AgentPanel.tsx`.
   - Envia via **Evolution API** ou **Meta Cloud API** (se configuradas no `.env`), ou abre link `wa.me` pronto em 1 clique.

---

## 4. Variáveis de Ambiente (`.env`)

Copiar `.env.example` para `.env` na raiz e configurar conforme necessidade:

```env
GEMINI_API_KEY=                # Obrigatória para o Agente Operacional
PORT=3000

VITE_SUPABASE_URL=             # Opcional: ativa Auth e banco compartilhado
VITE_SUPABASE_ANON_KEY=

SERPER_API_KEY=                # Opcional: sem ela, usa OpenStreetMap gratuito
GOOGLE_PLACES_API_KEY=

WHATSAPP_TOKEN=                # Opcional: sem elas, abre wa.me com texto pronto
WHATSAPP_PHONE_ID=
EVOLUTION_API_URL=
EVOLUTION_API_KEY=
EVOLUTION_INSTANCE=
```

---

## 5. Próximas Frentes para os Agentes Executarem

### Frente A — Banco de Dados Supabase (Prioridade Alta)
- [ ] Executar `supabase/schema.sql` no SQL Editor do projeto Supabase.
- [ ] Adicionar tabelas `ad_campaigns` e `project_traffic` ao `supabase/schema.sql` e sincronizá-las em `src/lib/supabase.ts` e `src/App.tsx` (atualmente `adCampaigns` e `projectTraffic` persistem em `localStorage`).
- [ ] Implementar atualização de `clients` no Supabase quando um card for movido no Kanban (`handleStageCommitted`) ou na tabela (`handleChangeStageFromTable`).

### Frente B — Telemetria Real na Aba ADS (Prioridade Alta)
- [ ] Criar endpoint `POST /api/track` em `server.ts` para receber eventos reais (`page_view`, `free_trial_started`) dos sites/projetos externos (`LabThec Cloud`, `LabThec Analytics`, `Portal B2B`, `API Integrador`) e gravar no Supabase.
- [ ] Substituir os dados iniciais estáticos de `INITIAL_PROJECT_TRAFFIC` pela leitura real agregada por projeto.

### Frente C — Prospecção & WhatsApp em Escala (Prioridade Média)
- [ ] Criar tabela de deduplicação no Supabase (`clients.phone` / `clients.company`) para que `search_prospects_no_site` não cadastre empresas já existentes no funil.
- [ ] Adicionar webhook `POST /api/whatsapp/webhook` em `server.ts` para receber respostas dos leads, registrar automaticamente via `add_client_note` e mover o card para `qualificacao`.

### Frente D — Qualidade e Deploy
- [ ] Rodar `npm run typecheck` e `npm run build` antes de qualquer commit.
- [ ] Fazer commit e push contínuo na branch `main` de `https://github.com/MayconH94/LabThec-magalhaes.git`.
