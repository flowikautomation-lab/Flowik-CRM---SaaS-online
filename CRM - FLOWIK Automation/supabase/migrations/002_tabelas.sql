create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  slug text unique,
  plano text not null default 'free',
  timezone text not null default 'America/Sao_Paulo',
  ia_ativa boolean not null default true,
  ia_prompt text,
  horario_funcionamento jsonb,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text,
  avatar_url text,
  is_super_admin boolean not null default false,
  criado_em timestamptz not null default now()
);

create table public.tenant_members (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.member_role not null default 'agente',
  criado_em timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index on public.tenant_members(user_id);

create table public.pipeline_stages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  nome text not null,
  ordem int not null default 0,
  cor text not null default '#6366f1',
  is_inicial boolean not null default false,
  tipo text not null default 'aberto' check (tipo in ('aberto','ganho','perdido')),
  unique (id, tenant_id)
);
create unique index pipeline_stage_inicial_uq on public.pipeline_stages(tenant_id) where is_inicial;

create table public.whatsapp_sessions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  session_name text not null unique,
  status public.sessao_status not null default 'STOPPED',
  numero text,
  nome_perfil text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, tenant_id)
);
create index on public.whatsapp_sessions(tenant_id);

create table public.whatsapp_session_secrets (
  session_id uuid primary key references public.whatsapp_sessions(id) on delete cascade,
  webhook_secret text not null default encode(gen_random_bytes(24),'hex')
);
alter table public.whatsapp_session_secrets enable row level security;

create table public.contacts (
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
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (tenant_id, chat_id),
  unique (id, tenant_id),
  foreign key (stage_id, tenant_id) references public.pipeline_stages(id, tenant_id) on delete set null (stage_id),
  foreign key (session_id, tenant_id) references public.whatsapp_sessions(id, tenant_id) on delete set null (session_id)
);
create index on public.contacts(tenant_id, ultima_msg_em desc);
create index on public.contacts(tenant_id, stage_id);
create index on public.contacts(session_id, tenant_id);

create table public.messages (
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
  criado_em timestamptz not null default now(),
  foreign key (contact_id, tenant_id) references public.contacts(id, tenant_id) on delete cascade
);
create index on public.messages(tenant_id, contact_id, criado_em);
create index on public.messages(contact_id, tenant_id);
create unique index messages_external_uq on public.messages(tenant_id, external_id) where external_id is not null;

create table public.appointments (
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
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (fim > inicio),
  foreign key (contact_id, tenant_id) references public.contacts(id, tenant_id) on delete set null (contact_id)
);
create index on public.appointments(tenant_id, inicio);
create index on public.appointments(contact_id, tenant_id);

create table public.products (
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
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (tenant_id, sku)
);
create index on public.products(tenant_id, ativo);
create index products_busca_idx on public.products using gin (busca);
