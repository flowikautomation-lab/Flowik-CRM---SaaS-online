-- ============================================================================
-- FLOWIK CRM â€” Multi-Tenant Entitlements, RBAC, Atomic AI Credits & Security
-- ============================================================================

-- 1. Expand subscriptions & organization_members constraints for trial, paused & full RBAC
alter table public.subscriptions
  drop constraint if exists subscriptions_status_check;

alter table public.subscriptions
  add constraint subscriptions_status_check
  check (
    status in (
      'pending',
      'trialing',
      'incomplete',
      'active',
      'past_due',
      'paused',
      'canceled',
      'unpaid',
      'incomplete_expired'
    )
  );

alter table public.subscriptions
  add column if not exists trial_ends_at timestamptz,
  add column if not exists read_only_mode boolean not null default false,
  add column if not exists ai_paused boolean not null default false,
  add column if not exists ai_paused_reason text;

alter table public.organization_members
  drop constraint if exists organization_members_role_check;

alter table public.organization_members
  add constraint organization_members_role_check
  check (role in ('owner', 'admin', 'manager', 'agent', 'viewer', 'member'));

-- 2. Sync official plan limits into public.plans (mirrored from /config/plans.ts)
update public.plans
   set name = 'START',
       limits = limits || jsonb_build_object(
         'max_leads', 500,
         'max_users', 3,
         'ai_credits_monthly', 500,
         'max_pipelines', 1,
         'custom_stages', false,
         'max_whatsapp_numbers', 1,
         'rbac_mode', 'basic',
         'automations_enabled', false,
         'support_level', 'standard'
       )
 where slug = 'starter';

update public.plans
   set name = 'PROFESSIONAL',
       limits = limits || jsonb_build_object(
         'max_leads', 2000,
         'max_users', 15,
         'ai_credits_monthly', 3000,
         'max_pipelines', null,
         'custom_stages', true,
         'max_whatsapp_numbers', 3,
         'rbac_mode', 'full',
         'automations_enabled', true,
         'support_level', 'priority'
       )
 where slug = 'professional';

update public.plans
   set name = 'BUSINESS',
       limits = limits || jsonb_build_object(
         'max_leads', 6000,
         'max_users', 50,
         'ai_credits_monthly', 15000,
         'max_pipelines', null,
         'custom_stages', true,
         'max_whatsapp_numbers', 10,
         'rbac_mode', 'full_audit',
         'automations_enabled', true,
         'support_level', 'dedicated'
       )
 where slug = 'business';

-- 3. Feature Flags Table (plan_features)
create table if not exists public.plan_features (
  feature_key text primary key,
  minimum_plan text not null check (minimum_plan in ('start', 'professional', 'business')),
  status text not null default 'enabled' check (status in ('enabled', 'coming_soon')),
  description text not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_plan_features_updated_at on public.plan_features;
create trigger trg_plan_features_updated_at
  before update on public.plan_features
  for each row execute function public.set_updated_at();

alter table public.plan_features enable row level security;
drop policy if exists "plan_features_select_all" on public.plan_features;
create policy "plan_features_select_all"
  on public.plan_features for select
  using (true);

insert into public.plan_features (feature_key, minimum_plan, status, description) values
  ('whatsapp_ai_24_7', 'start', 'enabled', 'IA responde 24/7 no WhatsApp'),
  ('multimodal_understanding', 'start', 'enabled', 'Compreende texto, Ã¡udio, imagem e PDF'),
  ('lead_scoring_summary', 'start', 'enabled', 'Nota do lead (quente, morno, frio) e resumo de intenÃ§Ã£o'),
  ('shared_inbox', 'start', 'enabled', 'Caixa de entrada compartilhada para a equipe'),
  ('pipeline_drag_drop', 'start', 'enabled', 'Funil de vendas com arrastar e soltar'),
  ('human_handoff_1click', 'start', 'enabled', 'Passagem para humano em 1 clique com histÃ³rico'),
  ('knowledge_base', 'start', 'enabled', 'Base de conhecimento com FAQs e documentos'),
  ('google_oauth_workspace_isolation', 'start', 'enabled', 'Login com Google e ambiente isolado'),
  ('standard_support', 'start', 'enabled', 'Suporte padrÃ£o (atÃ© 1 dia Ãºtil)'),
  ('assistant_questions', 'start', 'enabled', 'Assistente de IA do CRM em modo perguntas'),
  ('security_settings', 'start', 'enabled', 'ConfiguraÃ§Ãµes de seguranÃ§a, MFA e privacidade'),
  ('qualification_flows', 'professional', 'enabled', 'Fluxos automÃ¡ticos de qualificaÃ§Ã£o'),
  ('multi_pipeline_custom_stages', 'professional', 'enabled', 'VÃ¡rios funis e etapas personalizadas'),
  ('business_hours_rules', 'professional', 'enabled', 'Regras de horÃ¡rio comercial'),
  ('assistant_suggestions', 'professional', 'enabled', 'Assistente do CRM com sugestÃµes proativas'),
  ('rbac_full', 'professional', 'enabled', 'FunÃ§Ãµes e permissÃµes RBAC para atÃ© 15/50 usuÃ¡rios'),
  ('weekly_reports', 'professional', 'enabled', 'RelatÃ³rio semanal de desempenho'),
  ('priority_support', 'professional', 'enabled', 'Suporte prioritÃ¡rio (atÃ© 4 horas Ãºteis)'),
  ('multilingual_ai', 'business', 'enabled', 'IA multilÃ­ngue para operaÃ§Ãµes multirregionais'),
  ('audit_trail', 'business', 'enabled', 'Trilha de auditoria (/audit)'),
  ('advanced_governance_exports', 'business', 'enabled', 'GovernanÃ§a avanÃ§ada e relatÃ³rios personalizados (CSV/JSON)'),
  ('dedicated_onboarding', 'business', 'enabled', 'Onboarding dedicado com especialista'),
  ('priority_sla', 'business', 'enabled', 'SLA prioritÃ¡rio (1 hora Ãºtil em incidentes crÃ­ticos)'),
  ('security_dpa_support', 'business', 'enabled', 'Apoio com questionÃ¡rios de seguranÃ§a e DPA'),
  ('sms_channel', 'business', 'coming_soon', 'Canal SMS omnichannel (em desenvolvimento)'),
  ('voice_calls_ai', 'business', 'coming_soon', 'LigaÃ§Ãµes com agente de voz IA (em desenvolvimento)')
on conflict (feature_key) do update
  set minimum_plan = excluded.minimum_plan,
      status = excluded.status,
      description = excluded.description,
      updated_at = timezone('utc', now());

-- 4. Roles & Memberships (synchronized with organization_members)
create table if not exists public.roles (
  role_key text primary key check (role_key in ('owner', 'admin', 'manager', 'agent', 'viewer', 'member')),
  label text not null,
  requires_mfa boolean not null default false,
  min_rbac_tier text not null default 'basic' check (min_rbac_tier in ('basic', 'full')),
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.roles enable row level security;
drop policy if exists "roles_select_authenticated" on public.roles;
create policy "roles_select_authenticated"
  on public.roles for select
  to authenticated
  using (true);

insert into public.roles (role_key, label, requires_mfa, min_rbac_tier) values
  ('owner', 'Owner', true, 'basic'),
  ('admin', 'Administrator', true, 'full'),
  ('manager', 'Manager', false, 'full'),
  ('agent', 'Agent', false, 'full'),
  ('viewer', 'Viewer', false, 'full'),
  ('member', 'Member', false, 'basic')
on conflict (role_key) do update
  set label = excluded.label,
      requires_mfa = excluded.requires_mfa,
      min_rbac_tier = excluded.min_rbac_tier;

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_key text not null references public.roles(role_key) on delete restrict,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, user_id)
);

create index if not exists idx_memberships_org_user on public.memberships (organization_id, user_id);
create index if not exists idx_memberships_user on public.memberships (user_id);

drop trigger if exists trg_memberships_updated_at on public.memberships;
create trigger trg_memberships_updated_at
  before update on public.memberships
  for each row execute function public.set_updated_at();

alter table public.memberships enable row level security;
drop policy if exists "memberships_select_org_member" on public.memberships;
create policy "memberships_select_org_member"
  on public.memberships for select
  using (public.is_org_member(organization_id));

-- Keep memberships mirrored from organization_members
create or replace function public.sync_membership_from_org_members()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (tg_op = 'DELETE') then
    delete from public.memberships
     where organization_id = old.organization_id
       and user_id = old.user_id;
    return old;
  end if;

  insert into public.memberships (organization_id, user_id, role_key)
  values (new.organization_id, new.user_id, new.role)
  on conflict (organization_id, user_id) do update
    set role_key = excluded.role_key,
        is_active = true,
        updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists trg_sync_membership on public.organization_members;
create trigger trg_sync_membership
  after insert or update or delete on public.organization_members
  for each row execute function public.sync_membership_from_org_members();

insert into public.memberships (organization_id, user_id, role_key)
select organization_id, user_id, role from public.organization_members
on conflict (organization_id, user_id) do nothing;

-- 5. Workspace Entitlements Cache Table
create table if not exists public.workspace_entitlements (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  plan_slug text not null check (plan_slug in ('start', 'professional', 'business')),
  subscription_status text not null,
  effective_limits jsonb not null default '{}'::jsonb,
  enabled_features text[] not null default array[]::text[],
  is_trial boolean not null default false,
  read_only boolean not null default false,
  ai_paused boolean not null default false,
  expires_at timestamptz not null default (timezone('utc', now()) + interval '5 minutes'),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_workspace_entitlements_expires on public.workspace_entitlements (expires_at);

alter table public.workspace_entitlements enable row level security;
drop policy if exists "workspace_entitlements_select_member" on public.workspace_entitlements;
create policy "workspace_entitlements_select_member"
  on public.workspace_entitlements for select
  using (public.is_org_member(organization_id));

