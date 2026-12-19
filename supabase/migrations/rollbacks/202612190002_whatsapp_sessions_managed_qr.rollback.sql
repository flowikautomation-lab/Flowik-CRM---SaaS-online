-- ============================================================================
-- ROLLBACK: 202612190002_whatsapp_sessions_managed_qr.sql
-- Reverts managed QR columns, view, RPC, trigger, and RLS policy on
-- public.whatsapp_sessions while preserving all legacy rows & columns.
-- ============================================================================

drop view if exists public.whatsapp_sessions_safe;

drop function if exists public.update_whatsapp_session_status(text, text, text, timestamptz);

drop trigger if exists trg_whatsapp_sessions_compat on public.whatsapp_sessions;
drop function if exists public.sync_whatsapp_session_compat();

-- Restore previous sessions_select policy
drop policy if exists sessions_select on public.whatsapp_sessions;
create policy sessions_select
  on public.whatsapp_sessions
  for select
  to authenticated
  using (public.is_member(tenant_id));

drop index if exists public.idx_whatsapp_sessions_waha_name_uq;
drop index if exists public.idx_whatsapp_sessions_workspace_status;

alter table public.whatsapp_sessions
  drop constraint if exists whatsapp_sessions_connection_status_check,
  drop constraint if exists whatsapp_sessions_phone_last4_check;

alter table public.whatsapp_sessions
  drop column if exists workspace_id,
  drop column if exists waha_session_name,
  drop column if exists connection_status,
  drop column if exists phone_last4,
  drop column if exists connected_at,
  drop column if exists last_seen_at,
  drop column if exists risk_ack_version,
  drop column if exists risk_ack_by,
  drop column if exists risk_ack_at,
  drop column if exists created_at;
