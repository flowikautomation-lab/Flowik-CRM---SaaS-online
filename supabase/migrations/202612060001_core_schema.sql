-- ============================================================================
-- FLOWIK CRM — Core Multi-Tenant SaaS & Billing Schema
-- ============================================================================

create extension if not exists "pgcrypto";

-- Updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. Profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text not null,
  avatar_url text,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'es', 'pt-BR')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create profile on Supabase Auth signup (Google OAuth)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    coalesce(new.email, ''),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update
    set full_name = coalesce(excluded.full_name, public.profiles.full_name),
        email = coalesce(excluded.email, public.profiles.email),
        avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
        updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Organizations
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  owner_id uuid not null references public.profiles(id) on delete restrict,
  business_segment text,
  team_size text,
  onboarding_completed boolean not null default false,
  onboarding_step integer not null default 1 check (onboarding_step >= 1 and onboarding_step <= 4),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_organizations_owner_id on public.organizations(owner_id);

create trigger trg_organizations_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

-- 3. Organization Members
create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, user_id)
);

create index if not exists idx_org_members_user_id on public.organization_members(user_id);
create index if not exists idx_org_members_org_id on public.organization_members(organization_id);

-- 4. Plans (Centralized commercial catalog)
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug in ('starter', 'professional', 'business')),
  description text not null,
  stripe_product_id text,
  stripe_price_id text unique,
  currency text not null default 'USD',
  monthly_price numeric(10, 2),
  limits jsonb not null default '{}'::jsonb,
  features jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  is_recommended boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_plans_updated_at
  before update on public.plans
  for each row execute function public.set_updated_at();

-- 5. Stripe Customers
create table if not exists public.stripe_customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  stripe_customer_id text not null unique,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_stripe_customers_user_id on public.stripe_customers(user_id);

-- 6. Subscriptions (Controlled state machine)
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  plan_id uuid not null references public.plans(id) on delete restrict,
  stripe_customer_id text,
  stripe_subscription_id text unique,
  stripe_price_id text,
  status text not null default 'pending' check (
    status in (
      'pending',
      'incomplete',
      'active',
      'past_due',
      'canceled',
      'unpaid',
      'incomplete_expired'
    )
  ),
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_subscriptions_status on public.subscriptions(status);
create index if not exists idx_subscriptions_stripe_sub_id on public.subscriptions(stripe_subscription_id);

create trigger trg_subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- 7. Webhook Events (Idempotency & audit trail)
create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  stripe_event_id text not null unique,
  event_type text not null,
  processing_status text not null default 'processing' check (
    processing_status in ('processing', 'processed', 'failed', 'ignored')
  ),
  error_message text,
  processed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_webhook_events_type on public.webhook_events(event_type);

-- 8. CRM Domain Tables (Tenant-owned)
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  email text,
  phone text,
  company text,
  source text not null default 'manual',
  status text not null default 'new' check (
    status in ('new', 'contacted', 'qualified', 'proposal', 'won', 'lost')
  ),
  qualification_score integer not null default 0 check (qualification_score >= 0 and qualification_score <= 100),
  ai_summary text,
  suggested_action text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_leads_org_id on public.leads(organization_id);
create index if not exists idx_leads_org_status on public.leads(organization_id, status);

create trigger trg_leads_updated_at
  before update on public.leads
  for each row execute function public.set_updated_at();

create table if not exists public.pipelines (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_pipelines_org_id on public.pipelines(organization_id);

create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  pipeline_id uuid not null references public.pipelines(id) on delete cascade,
  title text not null default 'Untitled Deal',
  stage text not null default 'qualification',
  value numeric(12, 2) not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_deals_org_id on public.deals(organization_id);
create index if not exists idx_deals_pipeline_id on public.deals(pipeline_id);

create trigger trg_deals_updated_at
  before update on public.deals
  for each row execute function public.set_updated_at();

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  activity_type text not null,
  description text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_activities_org_id on public.activities(organization_id);

create table if not exists public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  usage_type text not null,
  quantity integer not null default 1 check (quantity > 0),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_ai_usage_org_id on public.ai_usage(organization_id);
