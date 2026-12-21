-- ============================================================================
-- FLOWIK CRM — WhatsApp Sessions User Isolation, Active Index & Sync Cleanup
-- Target Project: bwcqmxqgentyrrgkpbfo (FLOWIK - DEV CRM SAAS)
-- Rollback: supabase/migrations/rollbacks/202612210001_whatsapp_sessions_user_isolation_and_sync.rollback.sql
-- ============================================================================

-- 1. Link sessions to the authenticated user who created/owns them
alter table public.whatsapp_sessions
  add column if not exists user_id uuid references auth.users(id) on delete set null;

-- Backfill user_id from risk_ack_by or organization owner
update public.whatsapp_sessions ws
set user_id = coalesce(
  ws.risk_ack_by,
  (select o.owner_id from public.organizations o where o.id = ws.workspace_id)
)
where ws.user_id is null;

-- 2. Replace global unique index with partial unique index for ACTIVE sessions only
--    so disconnected sessions can be re-claimed safely (including WAHA Core "default").
drop index if exists public.idx_whatsapp_sessions_waha_name_uq;
drop index if exists public.idx_whatsapp_sessions_waha_name_active_uq;

create unique index idx_whatsapp_sessions_waha_name_active_uq
  on public.whatsapp_sessions (waha_session_name)
  where waha_session_name is not null
    and connection_status in ('pending', 'scan_qr', 'connecting', 'connected');

create index if not exists idx_whatsapp_sessions_workspace_user
  on public.whatsapp_sessions (workspace_id, user_id, created_at desc);

-- 3. Strict RLS (ENABLE + FORCE) & least-privilege grants
alter table public.whatsapp_sessions enable row level security;
alter table public.whatsapp_sessions force row level security;

revoke all on table public.whatsapp_sessions from public, anon;
revoke insert, update, delete on table public.whatsapp_sessions from authenticated;
grant select on table public.whatsapp_sessions to authenticated;

drop policy if exists sessions_select on public.whatsapp_sessions;
create policy sessions_select
  on public.whatsapp_sessions
  for select
  to authenticated
  using (
    (
      workspace_id is not null
      and public.has_org_role(workspace_id, array['owner', 'admin'])
    )
    or (
      workspace_id is null
      and public.has_role(tenant_id, array['owner', 'admin']::public.member_role[])
    )
    or (user_id is not null and user_id = (select auth.uid()))
  );

-- 4. Update safe client view (still NEVER exposes waha_session_name, session_name, or raw numero)
create or replace view public.whatsapp_sessions_safe
with (security_invoker = true)
as
select
  id,
  workspace_id,
  tenant_id,
  connection_status,
  status,
  phone_last4,
  connected_at,
  last_seen_at,
  risk_ack_version,
  risk_ack_at,
  created_at,
  user_id
from public.whatsapp_sessions;

revoke all on public.whatsapp_sessions_safe from public, anon;
grant select on public.whatsapp_sessions_safe to authenticated, service_role;

-- 5. Server-only RPC clears legacy numero/nome_perfil on disconnect as well
create or replace function public.update_whatsapp_session_status(
  p_waha_session_name text,
  p_status text,
  p_phone_last4 text default null,
  p_event_at timestamptz default timezone('utc', now())
)
returns table (
  id uuid,
  workspace_id uuid,
  tenant_id uuid,
  connection_status text,
  phone_last4 text,
  connected_at timestamptz,
  last_seen_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_status is null or p_status not in ('pending', 'scan_qr', 'connecting', 'connected', 'failed', 'disconnected') then
    raise exception 'invalid_whatsapp_status';
  end if;

  if p_phone_last4 is not null and p_phone_last4 !~ '^[0-9]{4}$' then
    raise exception 'invalid_phone_last4';
  end if;

  return query
  update public.whatsapp_sessions ws
  set
    connection_status = p_status,
    status = case p_status
      when 'connected' then 'WORKING'::public.sessao_status
      when 'scan_qr' then 'SCAN_QR_CODE'::public.sessao_status
      when 'connecting' then 'STARTING'::public.sessao_status
      when 'pending' then 'STARTING'::public.sessao_status
      when 'failed' then 'FAILED'::public.sessao_status
      else 'STOPPED'::public.sessao_status
    end,
    phone_last4 = case
      when p_status = 'disconnected' then null
      when p_phone_last4 is not null then p_phone_last4
      else ws.phone_last4
    end,
    numero = case
      when p_status = 'disconnected' then null
      else ws.numero
    end,
    nome_perfil = case
      when p_status = 'disconnected' then null
      else ws.nome_perfil
    end,
    connected_at = case
      when p_status = 'connected' then coalesce(ws.connected_at, coalesce(p_event_at, timezone('utc', now())))
      when p_status = 'disconnected' then null
      else ws.connected_at
    end,
    last_seen_at = coalesce(p_event_at, timezone('utc', now())),
    atualizado_em = timezone('utc', now())
  where ws.waha_session_name = p_waha_session_name
     or ws.session_name = p_waha_session_name
  returning
    ws.id,
    ws.workspace_id,
    ws.tenant_id,
    ws.connection_status,
    ws.phone_last4,
    ws.connected_at,
    ws.last_seen_at;
end;
$$;

revoke all on function public.update_whatsapp_session_status(text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.update_whatsapp_session_status(text, text, text, timestamptz) to service_role;
