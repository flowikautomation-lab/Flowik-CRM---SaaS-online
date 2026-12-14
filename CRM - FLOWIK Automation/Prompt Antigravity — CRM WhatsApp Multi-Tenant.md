# Prompt Antigravity — CRM WhatsApp Multi-Tenant

Prompt completo para colar no Google Antigravity (Supabase já conectado via MCP). Cole tudo a partir de "Missão". O n8n fica para uma etapa posterior.

---

## Missão

Você é um engenheiro full-stack sênior. Construa um **CRM multi-tenant (SaaS)** para visualizar e gerenciar conversas de WhatsApp atendidas por um assistente virtual de IA. Vários clientes (tenants) usam o mesmo sistema ao mesmo tempo, **com isolamento total de dados entre eles**.

Você tem acesso ao Supabase via MCP. **Você mesmo cria e gerencia o banco**: aplique as migrations, verifique os alertas de segurança e gere os tipos TypeScript. Não peça para eu rodar SQL manualmente.

### Como trabalhar

1. Trabalhe em **fases** (listadas no fim). Ao fim de cada fase, rode a validação, resuma o que foi feito e continue, sem esperar aprovação, a menos que algo falhe.
2. Salve cada migration em `supabase/migrations/NNN_nome.sql` **e** aplique via MCP (`apply_migration`). Nunca altere uma migration já aplicada; crie uma nova.
3. Depois de cada migration: rode os advisors de segurança e performance do Supabase (`get_advisors`) e corrija todos os alertas de RLS, `search_path` e índices ausentes em chaves estrangeiras.
4. Gere os tipos com `generate_typescript_types` para `src/types/database.ts` e use-os em todo o código.
5. Teste o isolamento de tenants (seção "Teste de isolamento") antes de construir as telas.
6. Nunca coloque a service role key no frontend. Nunca versione segredos em arquivos `.env`.

---

## Arquitetura

```
WhatsApp Lead → WAHA → n8n (agente de IA) → Supabase (escrita via service role)
                                              ↓
                          CRM (React + supabase-js, anon key + RLS)
                                              ↓
                 Edge Functions (segredos do WAHA, envio, conexão)
```

- O CRM lê e escreve **somente dados do próprio tenant**, protegido por RLS.
- Tudo que exige segredo (API key do WAHA, secrets de webhook) fica em **Edge Functions**. O frontend nunca fala direto com o WAHA.
- O n8n (fase futura) escreve com a service role através da função `ingest_message` (definida abaixo). Deixe o banco pronto para isso.

### Regras multi-tenant (obrigatórias)

- **Toda tabela de negócio tem `tenant_id uuid not null`** e RLS habilitada.
- Chaves estrangeiras **compostas** `(id, tenant_id)` impedem que uma linha de um tenant aponte para dados de outro.
- O frontend guarda o tenant ativo em um `TenantContext` (persistido em `localStorage` chave `"tenant-id"`). **Toda query filtra por `tenant_id` explicitamente**, além da RLS (defesa em profundidade). Realtime sempre com `filter: tenant_id=eq.<id>`.
- Papéis: `owner`, `admin`, `agente`, mais `is_super_admin` (só o dono da plataforma).
- Segredos (`webhook_secret`) ficam em tabela separada sem nenhuma policy, acessível só pela service role.

---

## Stack

| Tecnologia | Observação |
| --- | --- |
| Vite + React 18 + TypeScript 5 | `create-vite --template react-ts` |
| Tailwind CSS **v4** | plugin `@tailwindcss/vite` (NÃO postcss) |
| shadcn/ui | Avatar, Button, Input, ScrollArea, Dialog, Sheet, Tabs, Select, DropdownMenu, Badge, Card, Table, Skeleton, Switch, Tooltip, Sonner (toasts) |
| react-router-dom v6 | rotas protegidas |
| @supabase/supabase-js v2 |  |
| @tanstack/react-query | cache, optimistic updates |
| @dnd-kit/core + sortable | kanban |
| recharts | gráficos do dashboard |
| date-fns + locale `ptBR` | datas |
| lucide-react | ícones |
| papaparse | importação de CSV |
| react-hook-form + zod | formulários |

---

## Banco de dados — SQL completo

Crie as migrations abaixo, nesta ordem. Ajuste detalhes se o advisor apontar problema, mantendo a intenção.

### 001 — Extensões e tipos

```sql
create extension if not exists pgcrypto;

create type public.member_role as enum ('owner','admin','agente');
create type public.msg_direcao as enum ('in','out');
create type public.msg_remetente as enum ('lead','ia','humano');
create type public.msg_tipo as enum ('texto','audio','imagem','pdf','outro');
create type public.sessao_status as enum ('STOPPED','STARTING','SCAN_QR_CODE','WORKING','FAILED');
create type public.agenda_status as enum ('agendado','confirmado','cancelado','concluido','faltou');
```

### 002 — Tabelas

```sql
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

-- Segredos: RLS ligada e NENHUMA policy => só service role acessa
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
  enviada_em timestamptz,            -- pode ser nulo => grupo "Sem data"
  criado_em timestamptz not null default now(),
  foreign key (contact_id, tenant_id) references public.contacts(id, tenant_id) on delete cascade
);
create index on public.messages(tenant_id, contact_id, criado_em);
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
```

### 003 — Funções auxiliares e triggers

```sql
create function public.is_super_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select coalesce((select is_super_admin from public.profiles where id = auth.uid()), false)
$$;

create function public.is_member(t uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select public.is_super_admin() or exists (
    select 1 from public.tenant_members where tenant_id = t and user_id = auth.uid())
$$;

create function public.has_role(t uuid, roles public.member_role[]) returns boolean
language sql security definer stable set search_path = public as $$
  select public.is_super_admin() or exists (
    select 1 from public.tenant_members
    where tenant_id = t and user_id = auth.uid() and role = any(roles))
$$;

-- updated_at
create function public.set_updated_at() returns trigger language plpgsql as $$
begin new.atualizado_em = now(); return new; end $$;

do $$ declare t text; begin
  foreach t in array array['tenants','whatsapp_sessions','contacts','appointments','products'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t||'_updated_at', t);
  end loop;
end $$;

-- perfil automático ao criar usuário
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, nome)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome', split_part(new.email,'@',1)))
  on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- estágios padrão ao criar tenant
create function public.seed_tenant_defaults() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.pipeline_stages(tenant_id, nome, ordem, cor, is_inicial, tipo) values
    (new.id,'Novo lead',1,'#6366f1',true,'aberto'),
    (new.id,'Em atendimento',2,'#0ea5e9',false,'aberto'),
    (new.id,'Qualificado',3,'#f59e0b',false,'aberto'),
    (new.id,'Agendado',4,'#8b5cf6',false,'aberto'),
    (new.id,'Ganho',5,'#10b981',false,'ganho'),
    (new.id,'Perdido',6,'#ef4444',false,'perdido');
  return new;
end $$;
create trigger tenants_seed after insert on public.tenants
  for each row execute function public.seed_tenant_defaults();

-- novo contato entra no estágio inicial
create function public.contact_default_stage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.stage_id is null then
    select id into new.stage_id from public.pipeline_stages
    where tenant_id = new.tenant_id and is_inicial limit 1;
  end if;
  return new;
end $$;
create trigger contacts_default_stage before insert on public.contacts
  for each row execute function public.contact_default_stage();

-- cria o segredo do webhook junto com a sessão
create function public.session_create_secret() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.whatsapp_session_secrets(session_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger sessions_secret after insert on public.whatsapp_sessions
  for each row execute function public.session_create_secret();

-- nova mensagem atualiza o contato (preview, horário, não lidas)
create function public.messages_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.contacts set
    ultima_msg_em = coalesce(new.enviada_em, new.criado_em),
    ultima_msg_preview = left(coalesce(new.conteudo, '['||new.tipo::text||']'), 120),
    nao_lidas = nao_lidas + case when new.direcao = 'in' then 1 else 0 end
  where id = new.contact_id and tenant_id = new.tenant_id;
  return new;
end $$;
create trigger messages_ai after insert on public.messages
  for each row execute function public.messages_after_insert();
```

### 004 — RPCs

```sql
-- Onboarding: só super admin ou usuário que ainda não tem nenhum workspace
create function public.create_tenant(p_nome text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'nao_autenticado'; end if;
  if not public.is_super_admin()
     and exists (select 1 from public.tenant_members where user_id = auth.uid()) then
    raise exception 'sem_permissao';
  end if;
  insert into public.tenants(nome, slug)
  values (p_nome, lower(regexp_replace(p_nome,'[^a-zA-Z0-9]+','-','g'))||'-'||substr(gen_random_uuid()::text,1,6))
  returning id into v;
  insert into public.tenant_members(tenant_id, user_id, role) values (v, auth.uid(), 'owner');
  return v;
end $$;

-- Métricas do dashboard (security invoker => a RLS continua valendo)
create function public.dashboard_metrics(p_tenant uuid, p_dias int default 7)
returns jsonb language sql stable security invoker set search_path = public as $$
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
  )
$$;

-- Contrato de ingestão para o n8n (fase futura). Só service_role executa.
create function public.ingest_message(
  p_session_name text, p_chat_id text, p_telefone text, p_nome text,
  p_direcao public.msg_direcao, p_remetente public.msg_remetente,
  p_tipo public.msg_tipo, p_conteudo text, p_external_id text,
  p_enviada_em timestamptz default now(), p_media_url text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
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
end $$;

revoke execute on function public.ingest_message from public, anon, authenticated;
grant execute on function public.ingest_message to service_role;
revoke execute on function public.handle_new_user, public.seed_tenant_defaults,
  public.contact_default_stage, public.session_create_secret, public.messages_after_insert
  from public, anon, authenticated;
```

### 005 — RLS

```sql
revoke all on all tables in schema public from anon;

alter table public.tenants enable row level security;
alter table public.profiles enable row level security;
alter table public.tenant_members enable row level security;
alter table public.pipeline_stages enable row level security;
alter table public.whatsapp_sessions enable row level security;

-- tenants
create policy tenants_select on public.tenants for select to authenticated using (public.is_member(id));
create policy tenants_update on public.tenants for update to authenticated
  using (public.has_role(id, array['owner','admin']::public.member_role[]))
  with check (public.has_role(id, array['owner','admin']::public.member_role[]));

-- profiles: o próprio usuário e colegas de workspace
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid() or public.is_super_admin() or exists (
    select 1 from public.tenant_members a join public.tenant_members b on a.tenant_id = b.tenant_id
    where a.user_id = auth.uid() and b.user_id = profiles.id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and is_super_admin = public.is_super_admin());

-- membros
create policy members_select on public.tenant_members for select to authenticated using (public.is_member(tenant_id));
create policy members_write on public.tenant_members for all to authenticated
  using (public.has_role(tenant_id, array['owner']::public.member_role[]))
  with check (public.has_role(tenant_id, array['owner']::public.member_role[]));

-- estágios: leitura para membros, edição para owner/admin
create policy stages_select on public.pipeline_stages for select to authenticated using (public.is_member(tenant_id));
create policy stages_write on public.pipeline_stages for all to authenticated
  using (public.has_role(tenant_id, array['owner','admin']::public.member_role[]))
  with check (public.has_role(tenant_id, array['owner','admin']::public.member_role[]));

-- sessões WhatsApp: só leitura (escrita pelas Edge Functions com service role)
create policy sessions_select on public.whatsapp_sessions for select to authenticated using (public.is_member(tenant_id));

-- contacts, messages, appointments, products: membros leem/criam/editam; owner/admin apagam
do $$ declare t text; begin
  foreach t in array array['contacts','messages','appointments','products'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_member(tenant_id))', t||'_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_member(tenant_id))', t||'_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_member(tenant_id)) with check (public.is_member(tenant_id))', t||'_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.has_role(tenant_id, array[''owner'',''admin'']::public.member_role[]))', t||'_delete', t);
  end loop;
end $$;
```

### 006 — Realtime e Storage

```sql
alter publication supabase_realtime add table public.messages, public.contacts, public.appointments, public.whatsapp_sessions;
alter table public.contacts replica identity full;
alter table public.whatsapp_sessions replica identity full;

insert into storage.buckets (id, name, public) values ('product-images','product-images', true)
  on conflict (id) do nothing;

-- caminho obrigatório: {tenant_id}/{arquivo}
create policy product_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy product_images_update on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy product_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and public.is_member(((storage.foldername(name))[1])::uuid));
```

### Teste de isolamento (obrigatório antes das telas)

Via `execute_sql`, crie 2 usuários e 2 tenants de teste, com contatos e mensagens em cada um. Simule cada usuário (`set local role authenticated; set local request.jwt.claims = '{"sub":"<uuid>"}';`) e comprove que:

- o usuário A **não vê**, não altera e não apaga nada do tenant B (contacts, messages, appointments, products, sessions);
- inserir `messages` com `contact_id` de um tenant e `tenant_id` de outro **falha** (FK composta);
- `whatsapp_session_secrets` retorna 0 linhas para qualquer usuário;
- um `agente` não consegue apagar registros nem editar `tenant_members`;
- `ingest_message` falha para `authenticated` e funciona para `service_role`.

Apague os dados de teste depois e mostre o resultado em uma tabela.

### Seed de demonstração

Crie `supabase/seed.sql` com um tenant "Demo", \~25 contatos (nomes brasileiros), 300+ mensagens espalhadas nos últimos 30 dias (lead / ia / humano, texto e alguns áudios/imagens), 10 agendamentos (origem ia/humano) e 12 produtos. Serve para o dashboard parecer vivo. Deixe claro como remover.

---

## Edge Functions (Deno)

Todas validam o JWT do usuário e conferem se ele é membro do tenant antes de agir. Variáveis de ambiente: `WAHA_URL`, `WAHA_API_KEY`, `N8N_WEBHOOK_URL`. Consulte a documentação atual do WAHA para os endpoints exatos.

| Função | O que faz |
| --- | --- |
| `waha-connect` | (owner/admin) Cria registro em `whatsapp_sessions` (`session_name` = `t_` + 8 primeiros chars do tenant\_id), cria/inicia a sessão no WAHA e configura 2 webhooks: eventos `message` → n8n, com header `X-Webhook-Secret` = secret da sessão; evento `session.status` → função `waha-webhook`. |
| `waha-qr` | Retorna o QR Code atual da sessão (imagem base64) para exibir no CRM. |
| `waha-webhook` | Endpoint público (sem JWT) que valida o secret e atualiza `status`, `numero` e `nome_perfil` em `whatsapp_sessions`. |
| `waha-logout` | Desconecta/para a sessão. |
| `waha-send` | Envia mensagem de texto como humano pelo WAHA, grava em `messages` (`remetente='humano'`, `direcao='out'`) e marca `ia_pausada = true` no contato. |
| `invite-member` | (owner) Convida usuário por e-mail (admin API do Supabase) e cria o vínculo em `tenant_members`. |
| `admin-create-tenant` | (super admin) Cria tenant e convida o owner. |

**Aviso importante:** o WAHA Core (gratuito) suporta apenas **1 sessão**. Para vários clientes é preciso o WAHA Plus ou uma instância por cliente. Deixe a URL do WAHA configurável por sessão (`waha_url` opcional) para permitir essa evolução, e mostre uma mensagem clara na tela de Conexões se o WAHA recusar uma segunda sessão.

---

## Regras técnicas do frontend (obrigatórias)

### Layout (crítico)

- `Dashboard.tsx` (o layout do app) é o **único** componente com `h-screen`.
- Filhos usam apenas `h-full` ou `min-h-0`.
- Estrutura:

```
AppLayout → flex h-screen w-screen overflow-hidden
  ├── SidebarNav  → h-full, largura dinâmica (180–320px), seletor de workspace no topo
  └── <Outlet/>   → flex-1 min-w-0 min-h-0 overflow-hidden (cada página cuida do seu scroll)

Página Inbox → flex h-full
  ├── LeadList    → h-full w-[300px] shrink-0
  ├── ChatArea    → flex-1 flex flex-col min-h-0
  │     ├── Header        → shrink-0
  │     ├── Status bar    → shrink-0
  │     ├── Mensagens     → flex-1 overflow-y-auto min-h-0
  │     └── Input area    → shrink-0
  └── ContactPanel → h-full w-[320px] shrink-0 (recolhível)
```

### Scroll do chat (crítico)

- **Nunca** use `scrollIntoView()`.
- **Sempre** use `scrollTop` em `div` com `overflow-y-auto` referenciado diretamente:

```typescript
const viewportRef = useRef<HTMLDivElement>(null);
setTimeout(() => {
  if (viewportRef.current)
    viewportRef.current.scrollTop = viewportRef.current.scrollHeight;
}, 120);
```

### Sidebar redimensionável

Drag na borda direita, mín. 180px / máx. 320px / padrão 240px, persistida em `localStorage` chave `"sidebar-width"`.

### Mensagens (estilo WhatsApp)

- Separador de data: `"Hoje"` / `"Ontem"` / `"05 de março de 2025"` (date-fns + ptBR).
- `enviada_em` nulo (use `criado_em` como ordem) → grupo `"Sem data"`, horário em branco.
- Horário `HH:mm` abaixo de cada balão.
- Cores distintas por remetente: **lead** (esquerda, neutro), **ia** (direita, cor de destaque, selo "IA"), **humano** (direita, outra cor, selo com o nome do atendente).
- Tipos `audio`/`imagem`/`pdf`: mostrar ícone + rótulo; imagem com preview se houver `media_url`.
- `conteudo` ausente → `"Mensagem sem conteúdo"`.

### Idioma

100% em português: "Todas as Conversas", "Carregando contatos...", "Selecione uma conversa", "Digite uma mensagem...".

### Erros a tratar

| Situação | Comportamento |
| --- | --- |
| RLS bloqueando (lista vazia silenciosa) | Estado vazio com dica de diagnóstico em modo desenvolvimento |
| Login inválido | "E-mail ou senha incorretos." |
| Falha de rede | "Não foi possível conectar. Verifique sua internet." |
| Usuário sem workspace | Redirecionar para onboarding (chama `create_tenant`) |
| Perda do realtime | Reconectar automaticamente e refazer a query |

---

## Páginas

Visual: moderno e premium, tema claro/escuro, cor de destaque esmeralda ou índigo, cantos arredondados, sombras suaves, tipografia Inter/Geist, skeleton loaders, estados vazios ilustrados, microanimações discretas, totalmente responsivo (no mobile a sidebar vira menu inferior/drawer e o inbox mostra uma coluna por vez).

**Rotas:** `/login`, `/onboarding`, `/dashboard`, `/inbox`, `/contatos`, `/agenda`, `/conexoes`, `/produtos`, `/configuracoes`, `/admin` (só super admin).

### Dashboard

Cards de KPI (conversas hoje, leads novos, não lidas, agendamentos próximos, mensagens da IA), gráfico de área de mensagens recebidas vs enviadas por dia, funil por estágio (barras horizontais com a cor do estágio), próximos agendamentos, últimas conversas. Seletor de período 7/30/90 dias. Dados via RPC `dashboard_metrics`. Atualiza em tempo real.

### Inbox (mensagens)

Lista de conversas com busca, filtros (Todas, Não lidas, IA pausada, por estágio), avatar, preview, horário e contador de não lidas. Área de chat conforme as regras acima. Ao abrir a conversa, zera `nao_lidas`. Botão **"Assumir conversa" / "Retomar IA"** alterna `ia_pausada`. Campo de resposta ativo: envia pela Edge Function `waha-send`; placeholder "Digite uma mensagem...", com aviso "Ao responder, a IA é pausada neste contato". Painel lateral recolhível com dados do contato: nome, telefone, estágio (select), tags, notas, valor estimado, agendamentos do contato.

### Contatos

Abas **Kanban** e **Lista** sobre a mesma tabela. Kanban com colunas = `pipeline_stages`, arrastar e soltar com @dnd-kit e update otimista de `stage_id`, contador e soma de valor por coluna. Lista com tabela, busca, filtro por estágio/tag/IA, ordenação, paginação, ações em massa (mover estágio, adicionar tag). Criar/editar contato em Sheet lateral. Gerenciar estágios (criar, renomear, cor, reordenar) para owner/admin.

### Agenda

Visualizações mês, semana e lista (use date-fns, sem biblioteca pesada, ou `react-big-calendar` se simplificar). Eventos coloridos por status, selo **IA** vs **Humano** na origem, filtro por origem/status. Clique abre detalhes com contato vinculado (link para a conversa). Criar/editar/cancelar agendamento. Realtime: quando a IA cria ou altera um agendamento, aparece na hora com um toast "A IA agendou: ...". Mostrar o fuso do tenant.

### Conexões

Card por sessão com status colorido (STOPPED, STARTING, SCAN\_QR\_CODE, WORKING, FAILED), número e nome do perfil. Botão "Conectar WhatsApp" → `waha-connect` → modal com QR Code (atualizado por realtime e polling de segurança a cada \~5s), passo a passo para escanear. Botões Desconectar e Reiniciar. Tratar: WAHA fora do ar, limite de sessões, QR expirado.

### Produtos (catálogo para a IA)

Chamar de **"Produtos"** (não "marketplace"). Grade/tabela com busca, categoria, ativo/inativo, estoque. CRUD completo com upload de imagem para o bucket `product-images` (caminho `{tenant_id}/{uuid}.ext`). **Importar planilha**: upload de CSV (papaparse) com tela de mapeamento de colunas, pré-visualização e upsert por `sku`; exportar CSV. A IA consultará esta tabela (busca pela coluna `busca` com `websearch_to_tsquery('portuguese', ...)`), então mantenha descrições bem preenchidas. Google Sheets direto fica como fase futura (importar por link CSV publicado).

### Configurações

Workspace (nome, fuso, horário de funcionamento), **IA** (switch `ia_ativa` e editor do `ia_prompt` com contador de caracteres), equipe (listar, convidar, trocar papel, remover), estágios do funil.

### Admin (super admin)

Lista de tenants (usuários, sessões, mensagens nos últimos 30 dias, plano), criar tenant, entrar em um workspace.

---

## Fases de execução

1. **Banco:** migrations 001–006, advisors, tipos TS, teste de isolamento, seed.
2. **Base do app:** projeto Vite, Tailwind v4, shadcn, Supabase client, auth, `TenantContext`, onboarding, `AppLayout` + sidebar redimensionável.
3. **Inbox** e **Contatos** (lista + kanban), com realtime.
4. **Edge Functions** e página de **Conexões**.
5. **Produtos** (CRUD, imagens, importação CSV).
6. **Agenda.**
7. **Dashboard**, **Configurações** e **Admin.**
8. **Polimento:** responsivo, dark mode, estados vazios, acessibilidade, performance (paginação das mensagens, índices).

## Validação final

- [ ] `npm run build` sem erros TypeScript
- [ ] Nenhum filho de `AppLayout` usa `h-screen`
- [ ] Nenhum `scrollIntoView` no código
- [ ] Nenhuma service role key no frontend
- [ ] Advisors do Supabase sem alertas críticos
- [ ] Teste de isolamento entre 2 tenants aprovado
- [ ] Fluxo: login → selecionar conversa → enviar mensagem → layout não se desloca
- [ ] Trocar de workspace atualiza todas as telas e canais realtime

## Etapa futura (não implementar agora)

O n8n passará a gravar mensagens chamando `ingest_message` com a service role, resolvendo o tenant pelo `session_name` e respeitando `ia_pausada` e `ia_ativa`. Mantenha o banco compatível com esse contrato.
