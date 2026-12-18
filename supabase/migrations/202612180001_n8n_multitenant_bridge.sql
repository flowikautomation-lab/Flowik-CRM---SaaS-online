-- ============================================================================
-- FLOWIK CRM — n8n Multi-Tenant Bridge (Contacts fields, Error log & WAHA seed)
-- ============================================================================

-- 1. Expand-only columns on public.contacts for AI qualification & intent summary
alter table public.contacts
  add column if not exists lead_temperature text
    check (lead_temperature in ('quente', 'morno', 'frio', 'nao_classificado')),
  add column if not exists intent_summary text;

-- 2. Append-only table for n8n workflow production errors (service_role only)
create table if not exists public.n8n_workflow_errors (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete set null,
  workflow_id text not null,
  workflow_name text,
  execution_id text,
  last_node text,
  error_message text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_n8n_workflow_errors_created
  on public.n8n_workflow_errors (created_at desc);

create index if not exists idx_n8n_workflow_errors_tenant
  on public.n8n_workflow_errors (tenant_id, created_at desc);

alter table public.n8n_workflow_errors enable row level security;

drop policy if exists "n8n_workflow_errors_deny_client" on public.n8n_workflow_errors;
create policy "n8n_workflow_errors_deny_client"
  on public.n8n_workflow_errors for all
  using (false)
  with check (false);

drop trigger if exists trg_n8n_workflow_errors_immutable on public.n8n_workflow_errors;
create trigger trg_n8n_workflow_errors_immutable
  before update or delete on public.n8n_workflow_errors
  for each row execute function public.prevent_append_only_mutation();

revoke all on table public.n8n_workflow_errors from public, anon, authenticated;
grant all on table public.n8n_workflow_errors to service_role;

-- 3. Update public.ingest_message so @lid contacts get enriched with real phone/name from SenderAlt/PushName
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
  values (s.tenant_id, s.id, p_chat_id, nullif(p_telefone, ''), nullif(p_nome, ''))
  on conflict (tenant_id, chat_id)
  do update set
    telefone = coalesce(nullif(public.contacts.telefone, ''), nullif(excluded.telefone, '')),
    nome = coalesce(nullif(public.contacts.nome, ''), nullif(excluded.nome, ''))
  returning * into c;

  insert into public.messages(tenant_id, contact_id, direcao, remetente, tipo, conteudo, media_url, external_id, enviada_em)
  values (s.tenant_id, c.id, p_direcao, p_remetente, p_tipo, p_conteudo, p_media_url, p_external_id, p_enviada_em)
  on conflict (tenant_id, external_id) where external_id is not null do nothing
  returning * into m;

  return jsonb_build_object(
    'tenant_id', s.tenant_id,
    'contact_id', c.id,
    'message_id', m.id,
    'duplicada', m.id is null,
    'ia_pausada', c.ia_pausada
  );
end;
$$;

revoke execute on function public.ingest_message from public, anon, authenticated;
grant execute on function public.ingest_message to service_role;

-- 4. Register active WAHA session "Mat_delski" on primary tenant (idempotent)
insert into public.whatsapp_sessions (tenant_id, session_name, status, numero, nome_perfil)
select
  t.id,
  'Mat_delski',
  'WORKING'::public.sessao_status,
  '554187850821',
  'Diretor de Operações Delski'
from public.tenants t
where t.id = '7366b7c8-3f9c-4250-8f07-acef4f631669'
on conflict (session_name) do nothing;

-- 5. Seed default active AI agent for primary tenant if none exists
insert into public.ai_agents (tenant_id, tipo, nome, ativo, personalidade, prompt)
select
  t.id,
  'atendimento',
  'Assistente Comercial Flowik',
  true,
  'Consultivo, simpático, objetivo e natural em português brasileiro.',
  'Atenda leads no WhatsApp com rapidez e clareza, entenda a necessidade com uma pergunta por vez, qualifique a oportunidade e encaminhe para um humano quando necessário.'
from public.tenants t
where t.id = '7366b7c8-3f9c-4250-8f07-acef4f631669'
  and not exists (
    select 1 from public.ai_agents a where a.tenant_id = t.id
  );
