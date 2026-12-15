create index if not exists idx_onboarding_progress_workspace on public.onboarding_progress (workspace_id, status);
create index if not exists idx_achievements_workspace on public.achievements (workspace_id, unlocked_at desc);
create index if not exists idx_workspace_invites_workspace_status on public.workspace_invites (workspace_id, status);

drop trigger if exists trg_onboarding_workspace_state_updated_at on public.onboarding_workspace_state;
create trigger trg_onboarding_workspace_state_updated_at
  before update on public.onboarding_workspace_state
  for each row execute function public.set_updated_at();

drop trigger if exists trg_onboarding_progress_updated_at on public.onboarding_progress;
create trigger trg_onboarding_progress_updated_at
  before update on public.onboarding_progress
  for each row execute function public.set_updated_at();

drop trigger if exists trg_workspace_invites_updated_at on public.workspace_invites;
create trigger trg_workspace_invites_updated_at
  before update on public.workspace_invites
  for each row execute function public.set_updated_at();

alter table public.onboarding_workspace_state enable row level security;
drop policy if exists "onboarding_workspace_state_select_member" on public.onboarding_workspace_state;
create policy "onboarding_workspace_state_select_member"
  on public.onboarding_workspace_state for select
  using (public.is_org_member(workspace_id));
revoke insert, update, delete on table public.onboarding_workspace_state from public, anon, authenticated;

alter table public.onboarding_progress enable row level security;
drop policy if exists "onboarding_progress_select_member" on public.onboarding_progress;
create policy "onboarding_progress_select_member"
  on public.onboarding_progress for select
  using (public.is_org_member(workspace_id));
revoke insert, update, delete on table public.onboarding_progress from public, anon, authenticated;

alter table public.achievements enable row level security;
drop policy if exists "achievements_select_member" on public.achievements;
create policy "achievements_select_member"
  on public.achievements for select
  using (public.is_org_member(workspace_id));
revoke insert, update, delete on table public.achievements from public, anon, authenticated;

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
