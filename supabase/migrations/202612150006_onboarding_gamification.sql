-- ============================================================================
-- FLOWIK CRM — Gamified Onboarding State, Progress, Achievements & Invites
-- ============================================================================

-- 1. Workspace-level Onboarding State (XP, Level, Streak, Sandbox Caps, Rewards)
create table if not exists public.onboarding_workspace_state (
  workspace_id uuid primary key references public.organizations(id) on delete cascade,
  current_step_key text not null default 'welcome' check (
    current_step_key in (
      'welcome',
      'whatsapp',
      'knowledge',
      'qualification',
      'funnel',
      'team',
      'sandbox',
      'launch',
      'bonus_flows',
      'bonus_hours'
    )
  ),
  total_xp integer not null default 0 check (total_xp >= 0),
  level_index integer not null default 1 check (level_index >= 1 and level_index <= 4),
  streak_days integer not null default 1 check (streak_days >= 0),
  last_active_date date not null default current_date,
  sandbox_messages_used integer not null default 0 check (sandbox_messages_used >= 0),
  sandbox_credits_used integer not null default 0 check (sandbox_credits_used >= 0),
  extra_credits_rewarded integer not null default 0 check (extra_credits_rewarded >= 0),
  founder_badge_unlocked boolean not null default false,
  personalization jsonb not null default '{}'::jsonb,
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_onboarding_workspace_state_updated_at on public.onboarding_workspace_state;
create trigger trg_onboarding_workspace_state_updated_at
  before update on public.onboarding_workspace_state
  for each row execute function public.set_updated_at();

alter table public.onboarding_workspace_state enable row level security;
drop policy if exists "onboarding_workspace_state_select_member" on public.onboarding_workspace_state;
create policy "onboarding_workspace_state_select_member"
  on public.onboarding_workspace_state for select
  using (public.is_org_member(workspace_id));

revoke insert, update, delete on table public.onboarding_workspace_state from public, anon, authenticated;

-- 2. Per-Step Progress (Server-verified only; no client-side XP/completion tampering)
create table if not exists public.onboarding_progress (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  step_key text not null check (
    step_key in (
      'welcome',
      'whatsapp',
      'knowledge',
      'qualification',
      'funnel',
      'team',
      'sandbox',
      'launch',
      'bonus_flows',
      'bonus_hours'
    )
  ),
  status text not null default 'locked' check (status in ('locked', 'current', 'completed', 'skipped')),
  xp integer not null default 0 check (xp >= 0),
  completed_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (workspace_id, step_key)
);

create index if not exists idx_onboarding_progress_workspace
  on public.onboarding_progress (workspace_id, status);

drop trigger if exists trg_onboarding_progress_updated_at on public.onboarding_progress;
create trigger trg_onboarding_progress_updated_at
  before update on public.onboarding_progress
  for each row execute function public.set_updated_at();

alter table public.onboarding_progress enable row level security;
drop policy if exists "onboarding_progress_select_member" on public.onboarding_progress;
create policy "onboarding_progress_select_member"
  on public.onboarding_progress for select
  using (public.is_org_member(workspace_id));

revoke insert, update, delete on table public.onboarding_progress from public, anon, authenticated;

-- 3. Achievements / Badges (Server-verified only)
create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  badge_key text not null check (
    badge_key in (
      'first_contact',
      'ai_trained',
      'funnel_built',
      'team_gathered',
      'live_founder'
    )
  ),
  xp_bonus integer not null default 0 check (xp_bonus >= 0),
  unlocked_at timestamptz not null default timezone('utc', now()),
  metadata jsonb not null default '{}'::jsonb,
  unique (workspace_id, badge_key)
);

create index if not exists idx_achievements_workspace
  on public.achievements (workspace_id, unlocked_at desc);

alter table public.achievements enable row level security;
drop policy if exists "achievements_select_member" on public.achievements;
create policy "achievements_select_member"
  on public.achievements for select
  using (public.is_org_member(workspace_id));

revoke insert, update, delete on table public.achievements from public, anon, authenticated;

-- 4. Workspace Invites (Counts against seat quota; owner/admin managed)
create table if not exists public.workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.organizations(id) on delete cascade,
  email text not null,
  role text not null check (role in ('admin', 'manager', 'agent', 'viewer', 'member')),
  invited_by uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (workspace_id, email)
);

create index if not exists idx_workspace_invites_workspace_status
  on public.workspace_invites (workspace_id, status);

drop trigger if exists trg_workspace_invites_updated_at on public.workspace_invites;
create trigger trg_workspace_invites_updated_at
  before update on public.workspace_invites
  for each row execute function public.set_updated_at();

alter table public.workspace_invites enable row level security;
drop policy if exists "workspace_invites_select_member" on public.workspace_invites;
create policy "workspace_invites_select_member"
  on public.workspace_invites for select
  using (public.is_org_member(workspace_id));

drop policy if exists "workspace_invites_manage_admin" on public.workspace_invites;
create policy "workspace_invites_manage_admin"
  on public.workspace_invites for all
  using (public.has_org_role(workspace_id, array['owner', 'admin']))
  with check (public.has_org_role(workspace_id, array['owner', 'admin']));
