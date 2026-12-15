-- 10. Fast Webhook Ingestion Queue + DLQ + Monthly Partitioned Messages
create table if not exists public.webhook_ingestion_queue (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  source text not null check (source in ('waha', 'stripe', 'n8n')),
  idempotency_key text not null,
  payload jsonb not null,
  status text not null default 'queued' check (status in ('queued', 'processing', 'done', 'dead_letter')),
  attempts integer not null default 0,
  next_retry_at timestamptz not null default timezone('utc', now()),
  last_error text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (source, idempotency_key)
);

create index if not exists idx_webhook_queue_status_retry
  on public.webhook_ingestion_queue (status, next_retry_at);

alter table public.webhook_ingestion_queue enable row level security;
drop policy if exists "webhook_queue_deny_client" on public.webhook_ingestion_queue;
create policy "webhook_queue_deny_client" on public.webhook_ingestion_queue for all using (false) with check (false);
revoke all on table public.webhook_ingestion_queue from public, anon, authenticated;

create table if not exists public.webhook_dead_letter_queue (
  id uuid primary key default gen_random_uuid(),
  queue_id uuid references public.webhook_ingestion_queue(id) on delete set null,
  source text not null,
  idempotency_key text not null,
  payload jsonb not null,
  error_reason text not null,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.webhook_dead_letter_queue enable row level security;
drop policy if exists "webhook_dlq_deny_client" on public.webhook_dead_letter_queue;
create policy "webhook_dlq_deny_client" on public.webhook_dead_letter_queue for all using (false) with check (false);
revoke all on table public.webhook_dead_letter_queue from public, anon, authenticated;

create table if not exists public.messages_monthly (
  id uuid not null default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  channel text not null default 'whatsapp',
  direction text not null check (direction in ('inbound', 'outbound', 'system')),
  sender_type text not null default 'lead' check (sender_type in ('lead', 'ai', 'human')),
  content_encrypted text,
  content_blind_index text,
  credits_cost integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (id, created_at)
) partition by range (created_at);

create table if not exists public.messages_monthly_2026_12 partition of public.messages_monthly
  for values from ('2026-12-01') to ('2027-01-01');
create table if not exists public.messages_monthly_2027_01 partition of public.messages_monthly
  for values from ('2027-01-01') to ('2027-02-01');
create table if not exists public.messages_monthly_2027_02 partition of public.messages_monthly
  for values from ('2027-02-01') to ('2027-03-01');
create table if not exists public.messages_monthly_default partition of public.messages_monthly default;

create index if not exists idx_messages_monthly_org_created
  on public.messages_monthly (organization_id, created_at desc);

alter table public.messages_monthly enable row level security;
drop policy if exists "messages_monthly_select_member" on public.messages_monthly;
create policy "messages_monthly_select_member"
  on public.messages_monthly for select
  using (public.is_org_member(organization_id));

-- 11. Workspace Privacy Settings & LGPD/GDPR Requests
create table if not exists public.workspace_privacy_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  ai_disclosure_enabled boolean not null default true,
  ai_disclosure_text text not null default 'VocÃª estÃ¡ falando com a assistente de IA da Flowik.',
  opt_out_model_training boolean not null default true,
  retention_days integer not null default 365 check (retention_days >= 30 and retention_days <= 3650),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.workspace_privacy_settings enable row level security;
drop policy if exists "workspace_privacy_select_member" on public.workspace_privacy_settings;
create policy "workspace_privacy_select_member"
  on public.workspace_privacy_settings for select
  using (public.is_org_member(organization_id));

drop policy if exists "workspace_privacy_update_owner" on public.workspace_privacy_settings;
create policy "workspace_privacy_update_owner"
  on public.workspace_privacy_settings for all
  using (public.has_org_role(organization_id, array['owner']))
  with check (public.has_org_role(organization_id, array['owner']));

create table if not exists public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete cascade,
  request_type text not null check (request_type in ('export', 'delete')),
  status text not null default 'pending' check (status in ('pending', 'processing', 'completed', 'rejected')),
  export_storage_path text,
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.privacy_requests enable row level security;
drop policy if exists "privacy_requests_select_owner" on public.privacy_requests;
create policy "privacy_requests_select_owner"
  on public.privacy_requests for select
  using (public.has_org_role(organization_id, array['owner']));

-- 12. Explicit deny-all client policies on server-only RLS tables (clears rls_enabled_no_policy lints)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'webhook_events',
    'ai_rate_limits',
    'automation_idempotency_keys',
    'platform_ai_settings',
    'tenant_automation_quotas',
    'tenant_integration_secrets',
    'whatsapp_session_secrets'
  ] loop
    execute format('drop policy if exists "deny_all_client" on public.%I', tbl);
    execute format('create policy "deny_all_client" on public.%I for all using (false) with check (false)', tbl);
  end loop;
end $$;


-- 16. Private Storage Bucket for Signed Workspace Uploads
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'workspace-uploads',
  'workspace-uploads',
  false,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'audio/ogg', 'audio/mpeg']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 10485760;

drop policy if exists "workspace_uploads_select_member" on storage.objects;
create policy "workspace_uploads_select_member"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'workspace-uploads'
    and split_part(name, '/', 1) ~* '^[0-9a-f-]{36}$'
    and public.is_org_member(split_part(name, '/', 1)::uuid)
  );

drop policy if exists "workspace_uploads_insert_active_member" on storage.objects;
create policy "workspace_uploads_insert_active_member"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'workspace-uploads'
    and split_part(name, '/', 1) ~* '^[0-9a-f-]{36}$'
    and public.is_org_member(split_part(name, '/', 1)::uuid)
    and public.has_active_subscription(split_part(name, '/', 1)::uuid)
  );
