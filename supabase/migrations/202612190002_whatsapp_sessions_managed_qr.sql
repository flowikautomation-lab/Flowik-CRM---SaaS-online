-- ============================================================================
-- FLOWIK CRM — Managed WhatsApp QR Sessions (Additive, Zero-Breakage)
-- Target Project: bwcqmxqgentyrrgkpbfo (FLOWIK - DEV CRM SAAS)
-- Rollback: supabase/migrations/rollbacks/202612190002_whatsapp_sessions_managed_qr.rollback.sql
--
-- Notes:
--   - Preserves all legacy columns on public.whatsapp_sessions (tenant_id,
--     session_name, status sessao_status, numero, nome_perfil, criado_em,
--     atualizado_em) so existing FKs (contacts, whatsapp_session_secrets),
--     ingest_message(), onboarding, and ConexoesPage continue working during
--     the phased rollout.
--   - Does NOT store any QR code, token, API key, or webhook secret.
--   - Clients have read-only access (owner/admin only, scoped to workspace).
--     Status transitions happen server-side via update_whatsapp_session_status()
--     granted strictly to service_role.
-- ============================================================================

-- 1. Add managed QR session columns (idempotent)
alter table public.whatsapp_sessions
  add column if not exists workspace_id uuid references public.organizations(id) on delete cascade,
  add column if not exists waha_session_name text,
  add column if not exists connection_status text not null default 'pending',
  add column if not exists phone_last4 text,
  add column if not exists connected_at timestamptz,
  add column if not exists last_seen_at timestamptz,
  add column if not exists risk_ack_version text,
  add column if not exists risk_ack_by uuid references auth.users(id) on delete set null,
  add column if not exists risk_ack_at timestamptz,
  add column if not exists created_at timestamptz not null default timezone('utc', now());

-- Constraints (idempotent via pg_constraint check)
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'whatsapp_sessions_connection_status_check'
      and conrelid = 'public.whatsapp_sessions'::regclass
  ) then
    alter table public.whatsapp_sessions
      add constraint whatsapp_sessions_connection_status_check
      check (connection_status in ('pending', 'scan_qr', 'connecting', 'connected', 'failed', 'disconnected'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'whatsapp_sessions_phone_last4_check'
      and conrelid = 'public.whatsapp_sessions'::regclass
  ) then
    alter table public.whatsapp_sessions
      add constraint whatsapp_sessions_phone_last4_check
      check (phone_last4 is null or phone_last4 ~ '^[0-9]{4}$');
  end if;
end $$;

-- 2. Backfill existing rows idempotently
update public.whatsapp_sessions ws
set
  workspace_id = coalesce(ws.workspace_id, t.organization_id),
  waha_session_name = coalesce(ws.waha_session_name, ws.session_name),
  connection_status = case ws.status::text
    when 'WORKING' then 'connected'
    when 'SCAN_QR_CODE' then 'scan_qr'
    when 'STARTING' then 'connecting'
    when 'FAILED' then 'failed'
    else 'disconnected'
  end,
  phone_last4 = coalesce(
    ws.phone_last4,
    case
      when ws.numero is not null and length(regexp_replace(ws.numero, '[^0-9]', '', 'g')) >= 4
        then right(regexp_replace(ws.numero, '[^0-9]', '', 'g'), 4)
      else null
    end
  ),
  created_at = coalesce(ws.created_at, ws.criado_em),
  connected_at = coalesce(
    ws.connected_at,
    case when ws.status::text = 'WORKING' then ws.atualizado_em else null end
  )
from public.tenants t
where t.id = ws.tenant_id;

-- Backfill any orphan rows missing tenant match just in case
update public.whatsapp_sessions
set
  waha_session_name = coalesce(waha_session_name, session_name),
  created_at = coalesce(created_at, criado_em)
where waha_session_name is null;

-- 3. Indexes
create unique index if not exists idx_whatsapp_sessions_waha_name_uq
  on public.whatsapp_sessions (waha_session_name)
  where waha_session_name is not null;

create index if not exists idx_whatsapp_sessions_workspace_status
  on public.whatsapp_sessions (workspace_id, connection_status);

-- 4. Bidirectional compatibility trigger (keeps legacy and managed columns in sync)
create or replace function public.sync_whatsapp_session_compat()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_digits text;
begin
  -- Mirror session identifier
  if new.waha_session_name is null and new.session_name is not null then
    new.waha_session_name := new.session_name;
  elsif new.session_name is null and new.waha_session_name is not null then
    new.session_name := new.waha_session_name;
  end if;

  -- Mirror workspace_id <-> tenant_id
  if new.workspace_id is null and new.tenant_id is not null then
    select t.organization_id into new.workspace_id
    from public.tenants t
    where t.id = new.tenant_id;
  elsif new.tenant_id is null and new.workspace_id is not null then
    select t.id into new.tenant_id
    from public.tenants t
    where t.organization_id = new.workspace_id
    order by t.criado_em asc
    limit 1;
  end if;

  -- Mirror status <-> connection_status
  if tg_op = 'INSERT' then
    if new.connection_status is not null and new.status is null then
      new.status := case new.connection_status
        when 'connected' then 'WORKING'::public.sessao_status
        when 'scan_qr' then 'SCAN_QR_CODE'::public.sessao_status
        when 'connecting' then 'STARTING'::public.sessao_status
        when 'pending' then 'STARTING'::public.sessao_status
        when 'failed' then 'FAILED'::public.sessao_status
        else 'STOPPED'::public.sessao_status
      end;
    elsif new.connection_status = 'pending' and new.status is not null and new.status <> 'STARTING'::public.sessao_status then
      new.connection_status := case new.status::text
        when 'WORKING' then 'connected'
        when 'SCAN_QR_CODE' then 'scan_qr'
        when 'STARTING' then 'connecting'
        when 'FAILED' then 'failed'
        else 'disconnected'
      end;
    else
      new.status := case new.connection_status
        when 'connected' then 'WORKING'::public.sessao_status
        when 'scan_qr' then 'SCAN_QR_CODE'::public.sessao_status
        when 'connecting' then 'STARTING'::public.sessao_status
        when 'pending' then 'STARTING'::public.sessao_status
        when 'failed' then 'FAILED'::public.sessao_status
        else 'STOPPED'::public.sessao_status
      end;
    end if;
  elsif tg_op = 'UPDATE' then
    if new.connection_status is distinct from old.connection_status then
      new.status := case new.connection_status
        when 'connected' then 'WORKING'::public.sessao_status
        when 'scan_qr' then 'SCAN_QR_CODE'::public.sessao_status
        when 'connecting' then 'STARTING'::public.sessao_status
        when 'pending' then 'STARTING'::public.sessao_status
        when 'failed' then 'FAILED'::public.sessao_status
        else 'STOPPED'::public.sessao_status
      end;
    elsif new.status is distinct from old.status then
      new.connection_status := case new.status::text
        when 'WORKING' then 'connected'
        when 'SCAN_QR_CODE' then 'scan_qr'
        when 'STARTING' then 'connecting'
        when 'FAILED' then 'failed'
        else 'disconnected'
      end;
    end if;
  end if;

  -- Populate masked last4 from legacy numero when phone_last4 is missing
  if new.phone_last4 is null and new.numero is not null then
    v_digits := regexp_replace(new.numero, '[^0-9]', '', 'g');
    if length(v_digits) >= 4 then
      new.phone_last4 := right(v_digits, 4);
    end if;
  end if;

  -- Maintain created_at
  if new.created_at is null then
    new.created_at := coalesce(new.criado_em, timezone('utc', now()));
  end if;

  return new;
end;
$$;

drop trigger if exists trg_whatsapp_sessions_compat on public.whatsapp_sessions;
create trigger trg_whatsapp_sessions_compat
  before insert or update on public.whatsapp_sessions
  for each row execute function public.sync_whatsapp_session_compat();

-- 5. Strict RLS & least-privilege grants
alter table public.whatsapp_sessions enable row level security;

revoke all on table public.whatsapp_sessions from public, anon;
revoke insert, update, delete on table public.whatsapp_sessions from authenticated;
grant select on table public.whatsapp_sessions to authenticated;

drop policy if exists sessions_select on public.whatsapp_sessions;
create policy sessions_select
  on public.whatsapp_sessions
  for select
  to authenticated
  using (
    (workspace_id is not null and public.has_org_role(workspace_id, array['owner', 'admin']))
    or (workspace_id is null and public.has_role(tenant_id, array['owner', 'admin']::public.member_role[]))
  );

-- 6. Safe client view (NEVER exposes waha_session_name, session_name, or raw numero)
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
  created_at
from public.whatsapp_sessions;

revoke all on public.whatsapp_sessions_safe from public, anon;
grant select on public.whatsapp_sessions_safe to authenticated, service_role;

-- 7. Server-only least-privilege RPC for webhook/server status transitions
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

-- 8. Ensure Realtime publication is enabled with minimal default replica identity
alter table public.whatsapp_sessions replica identity default;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'whatsapp_sessions'
    ) then
      alter publication supabase_realtime add table public.whatsapp_sessions;
    end if;
  end if;
end $$;
