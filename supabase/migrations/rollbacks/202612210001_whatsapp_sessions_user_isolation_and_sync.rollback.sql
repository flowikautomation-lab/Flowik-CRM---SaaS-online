-- Rollback for 202612210001_whatsapp_sessions_user_isolation_and_sync.sql
drop index if exists public.idx_whatsapp_sessions_workspace_user;
drop index if exists public.idx_whatsapp_sessions_waha_name_active_uq;

create unique index if not exists idx_whatsapp_sessions_waha_name_uq
  on public.whatsapp_sessions (waha_session_name)
  where waha_session_name is not null;

drop policy if exists sessions_select on public.whatsapp_sessions;
create policy sessions_select
  on public.whatsapp_sessions
  for select
  to authenticated
  using (
    (workspace_id is not null and public.has_org_role(workspace_id, array['owner', 'admin']))
    or (workspace_id is null and public.has_role(tenant_id, array['owner', 'admin']::public.member_role[]))
  );

alter table public.whatsapp_sessions no force row level security;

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

alter table public.whatsapp_sessions drop column if exists user_id;
