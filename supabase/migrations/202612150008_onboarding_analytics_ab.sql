create table if not exists public.onboarding_analytics_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  event_name text not null check (
    event_name in (
      'onboarding_started',
      'step_viewed',
      'step_completed',
      'step_skipped',
      'time_per_step',
      'drop_off',
      'whatsapp_connected',
      'ai_trained',
      'first_real_lead_qualified',
      'onboarding_completed',
      'web_vital_recorded'
    )
  ),
  step_key text,
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  ab_copy_variant text not null default 'control' check (ab_copy_variant in ('control', 'action_focused')),
  ab_order_variant text not null default 'standard' check (ab_order_variant in ('standard', 'knowledge_first')),
  quality_tier text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_onboarding_analytics_workspace_created
  on public.onboarding_analytics_events (workspace_id, created_at desc);
create index if not exists idx_onboarding_analytics_event_step
  on public.onboarding_analytics_events (event_name, step_key, created_at desc);

drop trigger if exists trg_onboarding_analytics_immutable on public.onboarding_analytics_events;
create trigger trg_onboarding_analytics_immutable
  before update or delete on public.onboarding_analytics_events
  for each row execute function public.prevent_append_only_mutation();

alter table public.onboarding_analytics_events enable row level security;
drop policy if exists "onboarding_analytics_select_admin" on public.onboarding_analytics_events;
create policy "onboarding_analytics_select_admin"
  on public.onboarding_analytics_events for select
  using (public.has_org_role(workspace_id, array['owner', 'admin']));

revoke insert, update, delete on table public.onboarding_analytics_events from public, anon, authenticated;
