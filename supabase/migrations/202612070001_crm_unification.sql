-- ============================================================================
-- FLOWIK CRM — Complete Unification Migration (SaaS Platform + WhatsApp CRM)
-- Target Project: bwcqmxqgentyrrgkpbfo
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Enums (idempotent)
do $$ begin create type public.member_role as enum ('owner','admin','agente'); exception when duplicate_object then null; end $$;
do $$ begin create type public.msg_direcao as enum ('in','out'); exception when duplicate_object then null; end $$;
do $$ begin create type public.msg_remetente as enum ('lead','ia','humano'); exception when duplicate_object then null; end $$;
do $$ begin create type public.msg_tipo as enum ('texto','audio','imagem','pdf','outro'); exception when duplicate_object then null; end $$;
do $$ begin create type public.sessao_status as enum ('STOPPED','STARTING','SCAN_QR_CODE','WORKING','FAILED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.agenda_status as enum ('agendado','confirmado','cancelado','concluido','faltou'); exception when duplicate_object then null; end $$;

-- 2. Extend profiles to unify Landing Page (full_name, email, preferred_language) & CRM (nome, is_super_admin, criado_em)
alter table public.profiles
  add column if not exists nome text,
  add column if not exists is_super_admin boolean not null default false,
  add column if not exists criado_em timestamptz not null default timezone('utc', now());

update public.profiles
set nome = coalesce(nome, full_name, split_part(email, '@', 1))
where nome is null;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    new.raw_user_meta_data ->> 'nome',
    split_part(coalesce(new.email, ''), '@', 1)
  );

  insert into public.profiles (id, full_name, nome, email, avatar_url)
  values (
    new.id,
    v_name,
    v_name,
    coalesce(new.email, ''),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update
    set full_name = coalesce(excluded.full_name, public.profiles.full_name),
        nome = coalesce(excluded.nome, public.profiles.nome),
        email = coalesce(excluded.email, public.profiles.email),
        avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
        updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 3. Tenants table (linked 1:1 with organizations)
create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid unique references public.organizations(id) on delete set null,
  nome text not null,
  slug text unique,
  plano text not null default 'pending',
  timezone text not null default 'America/Sao_Paulo',
  ia_ativa boolean not null default true,
  ia_prompt text,
  horario_funcionamento jsonb,
  business_segment text,
  team_size text,
  onboarding_completed boolean not null default false,
  onboarding_step integer not null default 1,
  commercial_info jsonb not null default '{}'::jsonb,
  crm_preferences jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default timezone('utc', now()),
  atualizado_em timestamptz not null default timezone('utc', now())
);

alter table public.tenants
  add column if not exists organization_id uuid unique references public.organizations(id) on delete set null,
  add column if not exists business_segment text,
  add column if not exists team_size text,
  add column if not exists onboarding_completed boolean not null default false,
  add column if not exists onboarding_step integer not null default 1,
  add column if not exists commercial_info jsonb not null default '{}'::jsonb,
  add column if not exists crm_preferences jsonb not null default '{}'::jsonb;

create table if not exists public.tenant_members (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.member_role not null default 'agente',
  criado_em timestamptz not null default timezone('utc', now()),
  primary key (tenant_id, user_id)
);
create index if not exists idx_tenant_members_user_id on public.tenant_members(user_id);

-- 4. CRM Core Tables
create table if not exists public.pipeline_stages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  nome text not null,
  ordem int not null default 0,
  cor text not null default '#246BFF',
  is_inicial boolean not null default false,
  tipo text not null default 'aberto' check (tipo in ('aberto','ganho','perdido')),
  unique (id, tenant_id)
);
create unique index if not exists pipeline_stage_inicial_uq on public.pipeline_stages(tenant_id) where is_inicial;

create table if not exists public.whatsapp_sessions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  session_name text not null unique,
  status public.sessao_status not null default 'STOPPED',
  numero text,
  nome_perfil text,
  criado_em timestamptz not null default timezone('utc', now()),
  atualizado_em timestamptz not null default timezone('utc', now()),
  unique (id, tenant_id)
);
create index if not exists idx_whatsapp_sessions_tenant on public.whatsapp_sessions(tenant_id);

create table if not exists public.whatsapp_session_secrets (
  session_id uuid primary key references public.whatsapp_sessions(id) on delete cascade,
  webhook_secret text not null default encode(gen_random_bytes(24),'hex')
);

create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  session_id uuid,
  chat_id text not null,
  telefone text,
  nome text,
  avatar_url text,
  stage_id uuid,
  tags text[] not null default '{}',
  notas text,
  valor_estimado numeric(12,2),
  ia_pausada boolean not null default false,
  nao_lidas int not null default 0,
  ultima_msg_em timestamptz,
  ultima_msg_preview text,
  canal text,
  custo numeric(12,2),
  empresa text,
  criado_em timestamptz not null default timezone('utc', now()),
  atualizado_em timestamptz not null default timezone('utc', now()),
  unique (tenant_id, chat_id),
  unique (id, tenant_id),
  foreign key (stage_id, tenant_id) references public.pipeline_stages(id, tenant_id) on delete set null (stage_id),
  foreign key (session_id, tenant_id) references public.whatsapp_sessions(id, tenant_id) on delete set null (session_id)
);
create index if not exists idx_contacts_tenant_ultima on public.contacts(tenant_id, ultima_msg_em desc);
create index if not exists idx_contacts_tenant_stage on public.contacts(tenant_id, stage_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  contact_id uuid not null,
  direcao public.msg_direcao not null,
  remetente public.msg_remetente not null,
  tipo public.msg_tipo not null default 'texto',
  conteudo text,
  media_url text,
  media_mimetype text,
  external_id text,
  enviada_em timestamptz,
  criado_em timestamptz not null default timezone('utc', now()),
  foreign key (contact_id, tenant_id) references public.contacts(id, tenant_id) on delete cascade
);
create index if not exists idx_messages_tenant_contact on public.messages(tenant_id, contact_id, criado_em);
create unique index if not exists messages_external_uq on public.messages(tenant_id, external_id) where external_id is not null;

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  contact_id uuid,
  titulo text not null,
  descricao text,
  inicio timestamptz not null,
  fim timestamptz not null,
  status public.agenda_status not null default 'agendado',
  origem text not null default 'humano' check (origem in ('ia','humano')),
  google_event_id text,
  criado_em timestamptz not null default timezone('utc', now()),
  atualizado_em timestamptz not null default timezone('utc', now()),
  check (fim > inicio),
  foreign key (contact_id, tenant_id) references public.contacts(id, tenant_id) on delete set null (contact_id)
);
create index if not exists idx_appointments_tenant_inicio on public.appointments(tenant_id, inicio);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  nome text not null,
  descricao text,
  sku text,
  categoria text,
  preco numeric(12,2),
  estoque int,
  imagem_url text,
  ativo boolean not null default true,
  extra jsonb not null default '{}',
  busca tsvector generated always as (
    to_tsvector('portuguese', coalesce(nome,'')||' '||coalesce(descricao,'')||' '||coalesce(categoria,''))
  ) stored,
  criado_em timestamptz not null default timezone('utc', now()),
  atualizado_em timestamptz not null default timezone('utc', now()),
  unique (tenant_id, sku)
);
create index if not exists idx_products_tenant_ativo on public.products(tenant_id, ativo);
create index if not exists products_busca_idx on public.products using gin (busca);

create table if not exists public.ai_agents (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  tipo text not null check (tipo in ('suporte', 'atendimento')),
  nome text not null default 'Agente',
  ativo boolean not null default true,
  personalidade text not null default '',
  prompt text not null default '',
  transferir_apos_minutos int not null default 10,
  horarios jsonb not null default '[]'::jsonb,
  criado_em timestamptz not null default timezone('utc', now()),
  atualizado_em timestamptz not null default timezone('utc', now())
);

create table if not exists public.agent_knowledge (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.ai_agents(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  titulo text not null,
  conteudo text not null,
  criado_em timestamptz not null default timezone('utc', now())
);

create table if not exists public.agent_skills (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.ai_agents(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  nome text not null,
  descricao text not null default '',
  webhook_url text,
  criado_em timestamptz not null default timezone('utc', now())
);

create table if not exists public.routing_rules (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  condicao text not null check (condicao in ('palavra_chave', 'primeiro_contato', 'horario', 'sempre')),
  valor text not null default '',
  destino text not null check (destino in ('suporte', 'atendimento', 'humano')),
  agente_id uuid references public.ai_agents(id) on delete set null,
  ordem int not null default 0,
  criado_em timestamptz not null default timezone('utc', now())
);

create table if not exists public.human_takeover_config (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  mensagem text not null default 'Estou transferindo você para um atendente humano. Aguarde um momento.',
  atualizado_em timestamptz not null default timezone('utc', now())
);

create table if not exists public.whatsapp_api_configs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  provider text not null check (provider in ('w-api', 'z-api', 'evolution', 'custom')),
  nome text not null,
  base_url text not null,
  instance_id text not null default '',
  token text not null,
  client_token text not null default '',
  ativo boolean not null default true,
  criado_em timestamptz not null default timezone('utc', now()),
  atualizado_em timestamptz not null default timezone('utc', now())
);

-- 5. Helper Functions (CRM + SaaS Subscription Bridge)
create or replace function public.is_super_admin()
returns boolean
language sql security definer stable set search_path = public
as $$
  select coalesce((select is_super_admin from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_member(t uuid)
returns boolean
language sql security definer stable set search_path = public
as $$
  select public.is_super_admin() or exists (
    select 1 from public.tenant_members where tenant_id = t and user_id = auth.uid()
  );
$$;

create or replace function public.has_role(t uuid, roles public.member_role[])
returns boolean
language sql security definer stable set search_path = public
as $$
  select public.is_super_admin() or exists (
    select 1 from public.tenant_members
    where tenant_id = t and user_id = auth.uid() and role = any(roles)
  );
$$;

create or replace function public.tenant_has_active_subscription(t uuid)
returns boolean
language sql security definer stable set search_path = public
as $$
  select public.is_super_admin()
  or exists (
    select 1
    from public.tenants tn
    join public.subscriptions s on s.organization_id = tn.organization_id
    where tn.id = t and s.status = 'active'
  );
$$;

create or replace function public.set_crm_updated_at()
returns trigger
language plpgsql set search_path = public
as $$
begin
  new.atualizado_em = timezone('utc', now());
  return new;
end;
$$;

do $$ declare tbl text; begin
  foreach tbl in array array['tenants','whatsapp_sessions','contacts','appointments','products','ai_agents','whatsapp_api_configs'] loop
    execute format('drop trigger if exists %I on public.%I', tbl||'_updated_at', tbl);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_crm_updated_at()', tbl||'_updated_at', tbl);
  end loop;
end $$;

-- 6. Seed default pipeline stages for every new tenant
create or replace function public.seed_tenant_defaults()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.pipeline_stages(tenant_id, nome, ordem, cor, is_inicial, tipo) values
    (new.id,'Novo lead',1,'#246BFF',true,'aberto'),
    (new.id,'Em atendimento',2,'#0ea5e9',false,'aberto'),
    (new.id,'Qualificado',3,'#f59e0b',false,'aberto'),
    (new.id,'Agendado',4,'#8b5cf6',false,'aberto'),
    (new.id,'Ganho',5,'#10b981',false,'ganho'),
    (new.id,'Perdido',6,'#ef4444',false,'perdido')
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists tenants_seed on public.tenants;
create trigger tenants_seed after insert on public.tenants
  for each row execute function public.seed_tenant_defaults();

-- 7. Sync organizations <-> tenants & subscriptions <-> tenants.plano
create or replace function public.sync_org_to_tenant()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_tenant_id uuid;
begin
  insert into public.tenants (
    organization_id, nome, slug, business_segment, team_size, onboarding_completed, onboarding_step
  )
  values (
    new.id, new.name, new.slug, new.business_segment, new.team_size, new.onboarding_completed, new.onboarding_step
  )
  on conflict (organization_id) do update set
    nome = excluded.nome,
    business_segment = coalesce(excluded.business_segment, public.tenants.business_segment),
    team_size = coalesce(excluded.team_size, public.tenants.team_size),
    onboarding_completed = excluded.onboarding_completed,
    onboarding_step = excluded.onboarding_step
  returning id into v_tenant_id;

  insert into public.tenant_members (tenant_id, user_id, role)
  values (v_tenant_id, new.owner_id, 'owner')
  on conflict (tenant_id, user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists trg_sync_org_to_tenant on public.organizations;
create trigger trg_sync_org_to_tenant
  after insert or update on public.organizations
  for each row execute function public.sync_org_to_tenant();

create or replace function public.sync_subscription_to_tenant()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_plan_slug text;
begin
  select slug into v_plan_slug from public.plans where id = new.plan_id;

  update public.tenants
  set plano = case
    when new.status = 'active' then coalesce(v_plan_slug, 'active')
    else new.status
  end
  where organization_id = new.organization_id;

  return new;
end;
$$;

drop trigger if exists trg_sync_subscription_to_tenant on public.subscriptions;
create trigger trg_sync_subscription_to_tenant
  after insert or update on public.subscriptions
  for each row execute function public.sync_subscription_to_tenant();

-- 8. Contact / Message / Session Triggers
create or replace function public.contact_default_stage()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.stage_id is null then
    select id into new.stage_id from public.pipeline_stages
    where tenant_id = new.tenant_id and is_inicial limit 1;
  end if;
  return new;
end;
$$;

drop trigger if exists contacts_default_stage on public.contacts;
create trigger contacts_default_stage before insert on public.contacts
  for each row execute function public.contact_default_stage();

create or replace function public.session_create_secret()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.whatsapp_session_secrets(session_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists sessions_secret on public.whatsapp_sessions;
create trigger sessions_secret after insert on public.whatsapp_sessions
  for each row execute function public.session_create_secret();

create or replace function public.messages_after_insert()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  update public.contacts set
    ultima_msg_em = coalesce(new.enviada_em, new.criado_em),
    ultima_msg_preview = left(coalesce(new.conteudo, '['||new.tipo::text||']'), 120),
    nao_lidas = nao_lidas + case when new.direcao = 'in' then 1 else 0 end
  where id = new.contact_id and tenant_id = new.tenant_id;
  return new;
end;
$$;

drop trigger if exists messages_ai on public.messages;
create trigger messages_ai after insert on public.messages
  for each row execute function public.messages_after_insert();

-- 9. RPCs (create_tenant, dashboard_metrics, ingest_message, admin_*)
create or replace function public.create_tenant(p_nome text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_tenant_id uuid;
  v_org_id uuid;
  v_slug text;
begin
  if auth.uid() is null then raise exception 'nao_autenticado'; end if;
  if not public.is_super_admin()
     and exists (select 1 from public.tenant_members where user_id = auth.uid()) then
    raise exception 'sem_permissao';
  end if;

  v_slug := lower(regexp_replace(p_nome,'[^a-zA-Z0-9]+','-','g'))||'-'||substr(gen_random_uuid()::text,1,6);

  insert into public.organizations (name, slug, owner_id)
  values (p_nome, v_slug, auth.uid())
  returning id into v_org_id;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org_id, auth.uid(), 'owner')
  on conflict do nothing;

  select id into v_tenant_id from public.tenants where organization_id = v_org_id;
  return v_tenant_id;
end;
$$;

create or replace function public.dashboard_metrics(p_tenant uuid, p_dias int default 7)
returns jsonb
language sql stable security invoker set search_path = public
as $$
  select jsonb_build_object(
    'conversas_hoje', (select count(distinct contact_id) from messages
        where tenant_id = p_tenant and criado_em >= date_trunc('day', now())),
    'leads_novos', (select count(*) from contacts
        where tenant_id = p_tenant and criado_em >= now() - make_interval(days => p_dias)),
    'nao_lidas', (select coalesce(sum(nao_lidas),0) from contacts where tenant_id = p_tenant),
    'ia_pausada', (select count(*) from contacts where tenant_id = p_tenant and ia_pausada),
    'agendamentos_proximos', (select count(*) from appointments
        where tenant_id = p_tenant and inicio >= now() and status in ('agendado','confirmado')),
    'msgs_ia', (select count(*) from messages
        where tenant_id = p_tenant and remetente = 'ia'
          and criado_em >= now() - make_interval(days => p_dias)),
    'funil', (select coalesce(jsonb_agg(jsonb_build_object(
        'stage_id', s.id, 'nome', s.nome, 'cor', s.cor,
        'total', (select count(*) from contacts c where c.stage_id = s.id)) order by s.ordem), '[]'::jsonb)
        from pipeline_stages s where s.tenant_id = p_tenant),
    'mensagens_por_dia', (select coalesce(jsonb_agg(to_jsonb(x) order by x.dia), '[]'::jsonb) from (
        select date_trunc('day', criado_em)::date as dia,
               count(*) filter (where direcao = 'in') as recebidas,
               count(*) filter (where direcao = 'out') as enviadas
        from messages
        where tenant_id = p_tenant and criado_em >= now() - make_interval(days => p_dias)
        group by 1) x)
  );
$$;

create or replace function public.ingest_message(
  p_session_name text, p_chat_id text, p_telefone text, p_nome text,
  p_direcao public.msg_direcao, p_remetente public.msg_remetente,
  p_tipo public.msg_tipo, p_conteudo text, p_external_id text,
  p_enviada_em timestamptz default now(), p_media_url text default null
) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare s public.whatsapp_sessions; c public.contacts; m public.messages;
begin
  select * into s from public.whatsapp_sessions where session_name = p_session_name;
  if not found then raise exception 'sessao_nao_encontrada'; end if;

  insert into public.contacts(tenant_id, session_id, chat_id, telefone, nome)
  values (s.tenant_id, s.id, p_chat_id, p_telefone, p_nome)
  on conflict (tenant_id, chat_id)
  do update set nome = coalesce(public.contacts.nome, excluded.nome)
  returning * into c;

  insert into public.messages(tenant_id, contact_id, direcao, remetente, tipo, conteudo, media_url, external_id, enviada_em)
  values (s.tenant_id, c.id, p_direcao, p_remetente, p_tipo, p_conteudo, p_media_url, p_external_id, p_enviada_em)
  on conflict (tenant_id, external_id) where external_id is not null do nothing
  returning * into m;

  return jsonb_build_object('tenant_id', s.tenant_id, 'contact_id', c.id,
    'message_id', m.id, 'duplicada', m.id is null,
    'ia_pausada', c.ia_pausada);
end;
$$;

-- 10. RLS Policies on all CRM tables
alter table public.tenants enable row level security;
alter table public.tenant_members enable row level security;
alter table public.pipeline_stages enable row level security;
alter table public.whatsapp_sessions enable row level security;
alter table public.whatsapp_session_secrets enable row level security;
alter table public.contacts enable row level security;
alter table public.messages enable row level security;
alter table public.appointments enable row level security;
alter table public.products enable row level security;
alter table public.ai_agents enable row level security;
alter table public.agent_knowledge enable row level security;
alter table public.agent_skills enable row level security;
alter table public.routing_rules enable row level security;
alter table public.human_takeover_config enable row level security;
alter table public.whatsapp_api_configs enable row level security;

drop policy if exists tenants_select on public.tenants;
create policy tenants_select on public.tenants for select to authenticated using (public.is_member(id));
drop policy if exists tenants_update on public.tenants;
create policy tenants_update on public.tenants for update to authenticated
  using (public.has_role(id, array['owner','admin']::public.member_role[]))
  with check (public.has_role(id, array['owner','admin']::public.member_role[]));

drop policy if exists members_select on public.tenant_members;
create policy members_select on public.tenant_members for select to authenticated using (public.is_member(tenant_id));
drop policy if exists members_insert on public.tenant_members;
create policy members_insert on public.tenant_members for insert to authenticated
  with check (public.has_role(tenant_id, array['owner']::public.member_role[]));
drop policy if exists members_update on public.tenant_members;
create policy members_update on public.tenant_members for update to authenticated
  using (public.has_role(tenant_id, array['owner']::public.member_role[]))
  with check (public.has_role(tenant_id, array['owner']::public.member_role[]));
drop policy if exists members_delete on public.tenant_members;
create policy members_delete on public.tenant_members for delete to authenticated
  using (public.has_role(tenant_id, array['owner']::public.member_role[]));

drop policy if exists stages_select on public.pipeline_stages;
create policy stages_select on public.pipeline_stages for select to authenticated using (public.is_member(tenant_id));
drop policy if exists stages_insert on public.pipeline_stages;
create policy stages_insert on public.pipeline_stages for insert to authenticated
  with check (public.has_role(tenant_id, array['owner','admin']::public.member_role[]));
drop policy if exists stages_update on public.pipeline_stages;
create policy stages_update on public.pipeline_stages for update to authenticated
  using (public.has_role(tenant_id, array['owner','admin']::public.member_role[]))
  with check (public.has_role(tenant_id, array['owner','admin']::public.member_role[]));
drop policy if exists stages_delete on public.pipeline_stages;
create policy stages_delete on public.pipeline_stages for delete to authenticated
  using (public.has_role(tenant_id, array['owner','admin']::public.member_role[]));

drop policy if exists sessions_select on public.whatsapp_sessions;
create policy sessions_select on public.whatsapp_sessions for select to authenticated using (public.is_member(tenant_id));

do $$ declare tbl text; begin
  foreach tbl in array array['contacts','messages','appointments','products'] loop
    execute format('drop policy if exists %I on public.%I', tbl||'_select', tbl);
    execute format('drop policy if exists %I on public.%I', tbl||'_insert', tbl);
    execute format('drop policy if exists %I on public.%I', tbl||'_update', tbl);
    execute format('drop policy if exists %I on public.%I', tbl||'_delete', tbl);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_member(tenant_id) and public.tenant_has_active_subscription(tenant_id))', tbl||'_select', tbl);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_member(tenant_id) and public.tenant_has_active_subscription(tenant_id))', tbl||'_insert', tbl);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_member(tenant_id) and public.tenant_has_active_subscription(tenant_id)) with check (public.is_member(tenant_id) and public.tenant_has_active_subscription(tenant_id))', tbl||'_update', tbl);
    execute format('create policy %I on public.%I for delete to authenticated using (public.has_role(tenant_id, array[''owner'',''admin'']::public.member_role[]) and public.tenant_has_active_subscription(tenant_id))', tbl||'_delete', tbl);
  end loop;
end $$;

do $$ declare tbl text; begin
  foreach tbl in array array['ai_agents','agent_knowledge','agent_skills','routing_rules','human_takeover_config','whatsapp_api_configs'] loop
    execute format('drop policy if exists %I on public.%I', 'members_all_'||tbl, tbl);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_member(tenant_id) and public.tenant_has_active_subscription(tenant_id)) with check (public.is_member(tenant_id) and public.tenant_has_active_subscription(tenant_id))', 'members_all_'||tbl, tbl);
  end loop;
end $$;

-- 11. Grants (authenticated + public plans)
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant select on public.plans to anon;
grant execute on function public.create_tenant(text) to authenticated;
grant execute on function public.dashboard_metrics(uuid, int) to authenticated;
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.has_role(uuid, public.member_role[]) to authenticated;
grant execute on function public.tenant_has_active_subscription(uuid) to authenticated;
revoke execute on function public.ingest_message from public, anon, authenticated;
grant execute on function public.ingest_message to service_role;
