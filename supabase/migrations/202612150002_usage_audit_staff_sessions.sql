-- 6. Usage Counters & Append-Only Usage Events
create table if not exists public.usage_counters (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  leads_used integer not null default 0 check (leads_used >= 0),
  ai_credits_used integer not null default 0 check (ai_credits_used >= 0),
  ai_credits_reserved integer not null default 0 check (ai_credits_reserved >= 0),
  active_users integer not null default 0 check (active_users >= 0),
  whatsapp_numbers integer not null default 0 check (whatsapp_numbers >= 0),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (organization_id, period_start)
);

create index if not exists idx_usage_counters_org on public.usage_counters (organization_id, period_start desc);

alter table public.usage_counters enable row level security;
drop policy if exists "usage_counters_select_member" on public.usage_counters;
create policy "usage_counters_select_member"
  on public.usage_counters for select
  using (public.is_org_member(organization_id));

create table if not exists public.usage_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_user_id uuid references public.profiles(id) on delete set null,
  event_type text not null,
  action_cost integer not null default 0,
  idempotency_key text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_usage_events_org_created on public.usage_events (organization_id, created_at desc);
create unique index if not exists idx_usage_events_idempotency
  on public.usage_events (organization_id, idempotency_key)
  where idempotency_key is not null;

alter table public.usage_events enable row level security;
drop policy if exists "usage_events_select_member" on public.usage_events;
create policy "usage_events_select_member"
  on public.usage_events for select
  using (public.is_org_member(organization_id));

-- 7. Security Events (Append-Only Audit Trail, 12-month retention)
create table if not exists public.security_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete set null,
  request_id text not null,
  actor_user_id uuid,
  actor_type text not null default 'user' check (actor_type in ('user', 'staff', 'system', 'webhook', 'api_key')),
  event_type text not null,
  resource text,
  severity text not null default 'info' check (severity in ('info', 'warning', 'critical')),
  ip_hash text,
  metadata jsonb not null default '{}'::jsonb,
  retain_until timestamptz not null default (timezone('utc', now()) + interval '12 months'),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_security_events_org_created
  on public.security_events (organization_id, created_at desc);
create index if not exists idx_security_events_type_created
  on public.security_events (event_type, created_at desc);

alter table public.security_events enable row level security;
drop policy if exists "security_events_select_business_audit" on public.security_events;
create policy "security_events_select_business_audit"
  on public.security_events for select
  using (
    organization_id is not null
    and public.has_org_role(organization_id, array['owner', 'admin'])
    and exists (
      select 1
      from public.subscriptions s
      join public.plans p on p.id = s.plan_id
      where s.organization_id = security_events.organization_id
        and s.status in ('active', 'trialing')
        and p.slug = 'business'
    )
  );

-- Enforce strict APPEND-ONLY immutability on usage_events & security_events
create or replace function public.prevent_append_only_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'Table % is strictly append-only; UPDATE and DELETE are forbidden.', tg_table_name;
end;
$$;

drop trigger if exists trg_usage_events_immutable on public.usage_events;
create trigger trg_usage_events_immutable
  before update or delete on public.usage_events
  for each row execute function public.prevent_append_only_mutation();

drop trigger if exists trg_security_events_immutable on public.security_events;
create trigger trg_security_events_immutable
  before update or delete on public.security_events
  for each row execute function public.prevent_append_only_mutation();

revoke update, delete on table public.usage_events from public, anon, authenticated;
revoke update, delete on table public.security_events from public, anon, authenticated;

-- 8. Staff Users & Staff Impersonation (Isolated from customer auth paths)
create table if not exists public.staff_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  staff_role text not null check (staff_role in ('platform_security_admin', 'platform_support')),
  mfa_required boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.staff_users enable row level security;
drop policy if exists "staff_users_deny_client" on public.staff_users;
create policy "staff_users_deny_client" on public.staff_users for all using (false) with check (false);
revoke all on table public.staff_users from public, anon, authenticated;

create table if not exists public.staff_impersonation_sessions (
  id uuid primary key default gen_random_uuid(),
  staff_user_id uuid not null references public.staff_users(user_id) on delete cascade,
  target_organization_id uuid not null references public.organizations(id) on delete cascade,
  target_user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (char_length(reason) >= 10),
  expires_at timestamptz not null,
  ended_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.staff_impersonation_sessions enable row level security;
drop policy if exists "staff_impersonation_deny_client" on public.staff_impersonation_sessions;
create policy "staff_impersonation_deny_client" on public.staff_impersonation_sessions for all using (false) with check (false);
revoke all on table public.staff_impersonation_sessions from public, anon, authenticated;

-- 9. Workspace Scoped API Keys & Active User Sessions
create table if not exists public.workspace_api_keys (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  label text not null,
  key_prefix text not null,
  key_hash text not null unique,
  scopes text[] not null default array['leads:read']::text[],
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_workspace_api_keys_org on public.workspace_api_keys (organization_id, revoked_at);

alter table public.workspace_api_keys enable row level security;
drop policy if exists "workspace_api_keys_select_admin" on public.workspace_api_keys;
create policy "workspace_api_keys_select_admin"
  on public.workspace_api_keys for select
  using (public.has_org_role(organization_id, array['owner', 'admin']));

create table if not exists public.user_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  session_token_hash text not null unique,
  device_label text not null default 'Web Browser',
  ip_hash text,
  last_activity_at timestamptz not null default timezone('utc', now()),
  expires_at timestamptz not null default (timezone('utc', now()) + interval '12 hours'),
  revoked_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_user_sessions_user_active on public.user_sessions (user_id, revoked_at, expires_at);

alter table public.user_sessions enable row level security;
drop policy if exists "user_sessions_select_own" on public.user_sessions;
create policy "user_sessions_select_own"
  on public.user_sessions for select
  using (auth.uid() = user_id);

