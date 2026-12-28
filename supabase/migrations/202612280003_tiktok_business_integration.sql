-- Migration: TikTok for Business Multi-Tenant Integration
-- Supports:
--   1. Real-time Lead Ads webhook ingestion into public.leads + public.contacts
--   2. Automated Direct Message (DM) AI replies via TikTok Business Messaging API

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. public.tiktok_integrations
-- ---------------------------------------------------------------------------
create table if not exists public.tiktok_integrations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  tiktok_business_id text not null,
  advertiser_ids text[] not null default '{}'::text[],
  access_token text not null,
  refresh_token text,
  token_expires_at timestamptz,
  status text not null default 'active'
    check (status in ('active', 'expired', 'disconnected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tiktok_integrations_org_business_unique unique (organization_id, tiktok_business_id)
);

create index if not exists idx_tiktok_integrations_business_id
  on public.tiktok_integrations (tiktok_business_id);

create index if not exists idx_tiktok_integrations_advertiser_ids
  on public.tiktok_integrations using gin (advertiser_ids);

create index if not exists idx_tiktok_integrations_org_status
  on public.tiktok_integrations (organization_id, status);

create or replace function public.set_tiktok_integrations_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_tiktok_integrations_updated_at on public.tiktok_integrations;
create trigger trg_tiktok_integrations_updated_at
  before update on public.tiktok_integrations
  for each row execute function public.set_tiktok_integrations_updated_at();

-- ---------------------------------------------------------------------------
-- 2. public.tiktok_webhook_logs (idempotency & audit/debug)
-- ---------------------------------------------------------------------------
create table if not exists public.tiktok_webhook_logs (
  id uuid primary key default gen_random_uuid(),
  event_id text not null unique,
  event_type text not null,
  organization_id uuid references public.organizations(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  processed boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_tiktok_webhook_logs_event_type_created
  on public.tiktok_webhook_logs (event_type, created_at desc);

create index if not exists idx_tiktok_webhook_logs_org_created
  on public.tiktok_webhook_logs (organization_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 3. Row Level Security (RLS) & Strict Multi-Tenant Isolation
-- ---------------------------------------------------------------------------
alter table public.tiktok_integrations enable row level security;
alter table public.tiktok_webhook_logs enable row level security;

revoke all on public.tiktok_integrations from anon;
revoke all on public.tiktok_webhook_logs from anon;

drop policy if exists "tiktok_integrations_select_org_admin" on public.tiktok_integrations;
create policy "tiktok_integrations_select_org_admin"
  on public.tiktok_integrations
  for select
  to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']));

drop policy if exists "tiktok_integrations_insert_org_admin" on public.tiktok_integrations;
create policy "tiktok_integrations_insert_org_admin"
  on public.tiktok_integrations
  for insert
  to authenticated
  with check (public.has_org_role(organization_id, array['owner', 'admin']));

drop policy if exists "tiktok_integrations_update_org_admin" on public.tiktok_integrations;
create policy "tiktok_integrations_update_org_admin"
  on public.tiktok_integrations
  for update
  to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']))
  with check (public.has_org_role(organization_id, array['owner', 'admin']));

drop policy if exists "tiktok_integrations_delete_org_admin" on public.tiktok_integrations;
create policy "tiktok_integrations_delete_org_admin"
  on public.tiktok_integrations
  for delete
  to authenticated
  using (public.has_org_role(organization_id, array['owner', 'admin']));

drop policy if exists "tiktok_webhook_logs_select_org_admin" on public.tiktok_webhook_logs;
create policy "tiktok_webhook_logs_select_org_admin"
  on public.tiktok_webhook_logs
  for select
  to authenticated
  using (
    (organization_id is not null and public.has_org_role(organization_id, array['owner', 'admin']))
    or public.is_super_admin()
  );

-- Service role (Edge Functions / server backend) operates without restriction
grant select, insert, update, delete on public.tiktok_integrations to authenticated;
grant select on public.tiktok_webhook_logs to authenticated;
grant all on public.tiktok_integrations to service_role;
grant all on public.tiktok_webhook_logs to service_role;

-- ---------------------------------------------------------------------------
-- 4. Allow 'tiktok_business' inside public.channel_integrations status mirror
-- ---------------------------------------------------------------------------
alter table public.channel_integrations
  drop constraint if exists channel_integrations_channel_check;

alter table public.channel_integrations
  add constraint channel_integrations_channel_check
  check (
    channel = any (
      array[
        'whatsapp_waha'::text,
        'whatsapp_meta'::text,
        'instagram_direct'::text,
        'facebook_messenger'::text,
        'meta_ads'::text,
        'google_calendar'::text,
        'google_sheets'::text,
        'google_business'::text,
        'custom_email'::text,
        'notion'::text,
        'webhooks'::text,
        'telegram'::text,
        'olx'::text,
        'webmotors'::text,
        'tiktok_business'::text
      ]
    )
  );
