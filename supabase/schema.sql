-- =============================================================================
-- LabThec Magalhães CRM — Schema Supabase (PostgreSQL + RLS)
-- Cole e execute este script no SQL Editor do seu projeto Supabase.
-- 100% idempotente: pode ser reexecutado quantas vezes quiser sem erro.
-- =============================================================================

-- 1. Perfis da equipe comercial (vinculados ao auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  short_name text not null,
  role text not null default 'Executivo Comercial',
  email text not null,
  initials text not null,
  created_at timestamptz not null default now()
);

-- 2. Clientes / Oportunidades no Funil
create table if not exists public.clients (
  id text primary key,
  company text not null,
  contact_name text not null,
  contact_role text default '',
  email text default '',
  phone text default '',
  segment text default 'B2B',
  value numeric not null default 0,
  stage_id text not null check (stage_id in ('prospeccao', 'qualificacao', 'proposta', 'negociacao', 'fechado')),
  priority text not null default 'media' check (priority in ('alta', 'media', 'baixa')),
  owner_id text not null default 'owner-1',
  expected_close date,
  next_step text default '',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- 3. Anotações de cada cliente
create table if not exists public.client_notes (
  id text primary key,
  client_id text not null references public.clients(id) on delete cascade,
  author_id text not null,
  content text not null,
  created_at timestamptz not null default now()
);

-- 4. Atividades de Follow-up
create table if not exists public.activities (
  id text primary key,
  client_id text not null references public.clients(id) on delete cascade,
  title text not null,
  type text not null check (type in ('ligacao', 'reuniao', 'proposta', 'email')),
  due_date date not null,
  owner_id text not null default 'owner-1',
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

-- 5. Campanhas de anúncios (Google Ads, Meta Ads, LinkedIn Ads...)
create table if not exists public.ad_campaigns (
  id text primary key,
  name text not null,
  channel text not null,
  project text not null,
  status text not null default 'ativa' check (status in ('ativa', 'pausada')),
  spend numeric not null default 0,
  clicks integer not null default 0,
  site_visits integer not null default 0,
  free_trials integer not null default 0,
  conversions integer not null default 0,
  created_at timestamptz not null default now()
);

-- 6. Snapshot de tráfego por projeto (atualizado pelo servidor a partir de tracking_events)
create table if not exists public.project_traffic (
  id text primary key,
  name text not null,
  slug text not null unique,
  site_visits integer not null default 0,
  previous_visits integer not null default 0,
  free_trials integer not null default 0,
  paid_conversions integer not null default 0,
  avg_time_on_page text not null default '0m 00s',
  updated_at timestamptz not null default now()
);

-- 7. Telemetria real dos sites (POST /api/track)
create table if not exists public.tracking_events (
  id bigserial primary key,
  project_slug text not null,
  project_name text default '',
  event_type text not null check (event_type in ('page_view', 'free_trial_started', 'paid_conversion')),
  duration_seconds integer,
  referrer text default '',
  session_id text default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_tracking_events_slug_created
  on public.tracking_events (project_slug, created_at desc);

-- 8. Deduplicação de prospects em escala (telefone / empresa normalizados)
create table if not exists public.prospect_dedup (
  id bigserial primary key,
  normalized_phone text,
  normalized_company text not null,
  client_id text references public.clients(id) on delete set null,
  source text not null default 'agent',
  created_at timestamptz not null default now()
);

create unique index if not exists idx_prospect_dedup_company
  on public.prospect_dedup (normalized_company);

create unique index if not exists idx_prospect_dedup_phone
  on public.prospect_dedup (normalized_phone)
  where normalized_phone is not null and normalized_phone <> '';

-- 9. Habilitar Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.client_notes enable row level security;
alter table public.activities enable row level security;
alter table public.ad_campaigns enable row level security;
alter table public.project_traffic enable row level security;
alter table public.tracking_events enable row level security;
alter table public.prospect_dedup enable row level security;

-- 10. Políticas (todos os colaboradores autenticados veem e operam o funil compartilhado).
-- O servidor usa SUPABASE_SERVICE_ROLE_KEY, que ignora RLS.
drop policy if exists "Equipe autenticada lê perfis" on public.profiles;
create policy "Equipe autenticada lê perfis"
  on public.profiles for select
  to authenticated using (true);

drop policy if exists "Usuário atualiza próprio perfil" on public.profiles;
create policy "Usuário atualiza próprio perfil"
  on public.profiles for all
  to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Equipe autenticada gerencia clientes" on public.clients;
create policy "Equipe autenticada gerencia clientes"
  on public.clients for all
  to authenticated using (true) with check (true);

drop policy if exists "Equipe autenticada gerencia notas" on public.client_notes;
create policy "Equipe autenticada gerencia notas"
  on public.client_notes for all
  to authenticated using (true) with check (true);

drop policy if exists "Equipe autenticada gerencia atividades" on public.activities;
create policy "Equipe autenticada gerencia atividades"
  on public.activities for all
  to authenticated using (true) with check (true);

drop policy if exists "Equipe autenticada gerencia campanhas" on public.ad_campaigns;
create policy "Equipe autenticada gerencia campanhas"
  on public.ad_campaigns for all
  to authenticated using (true) with check (true);

drop policy if exists "Equipe autenticada gerencia tráfego por projeto" on public.project_traffic;
create policy "Equipe autenticada gerencia tráfego por projeto"
  on public.project_traffic for all
  to authenticated using (true) with check (true);

drop policy if exists "Equipe autenticada gerencia eventos de tracking" on public.tracking_events;
create policy "Equipe autenticada gerencia eventos de tracking"
  on public.tracking_events for all
  to authenticated using (true) with check (true);

-- anon só INSERE eventos (caso o backend use a anon key); nunca lê nem altera.
drop policy if exists "Anon registra eventos de tracking" on public.tracking_events;
create policy "Anon registra eventos de tracking"
  on public.tracking_events for insert
  to anon
  with check (event_type in ('page_view', 'free_trial_started', 'paid_conversion'));

drop policy if exists "Equipe autenticada gerencia dedup de prospects" on public.prospect_dedup;
create policy "Equipe autenticada gerencia dedup de prospects"
  on public.prospect_dedup for all
  to authenticated using (true) with check (true);

-- 11. Permissões explícitas de schema, tabelas e sequências (projetos Supabase recentes)
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant select, insert, update, delete on
  public.profiles,
  public.clients,
  public.client_notes,
  public.activities,
  public.ad_campaigns,
  public.project_traffic,
  public.tracking_events,
  public.prospect_dedup
to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant insert on public.tracking_events to anon;
grant usage, select on sequence public.tracking_events_id_seq to anon;
