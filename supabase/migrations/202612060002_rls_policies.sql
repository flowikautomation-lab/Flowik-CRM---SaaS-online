-- ============================================================================
-- FLOWIK CRM — Multi-Tenant Row Level Security (RLS) & Access Functions
-- ============================================================================

-- Helper: verify current user is a member of the organization
create or replace function public.is_org_member(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = org_id
      and m.user_id = auth.uid()
  );
$$;

-- Helper: verify current user holds one of the allowed roles in the organization
create or replace function public.has_org_role(org_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = org_id
      and m.user_id = auth.uid()
      and m.role = any(allowed_roles)
  );
$$;

-- Helper: verify organization has an active paid subscription
create or replace function public.has_active_subscription(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.subscriptions s
    where s.organization_id = org_id
      and s.status = 'active'
  );
$$;

-- Enable RLS on ALL tables
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.plans enable row level security;
alter table public.stripe_customers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.webhook_events enable row level security;
alter table public.leads enable row level security;
alter table public.pipelines enable row level security;
alter table public.deals enable row level security;
alter table public.activities enable row level security;
alter table public.ai_usage enable row level security;

-- 1. Profiles
create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 2. Plans (Public read-only for active plans; mutations via service_role only)
create policy "plans_select_active"
  on public.plans for select
  using (is_active = true);

-- 3. Organizations
create policy "organizations_select_member"
  on public.organizations for select
  using (public.is_org_member(id) or owner_id = auth.uid());

create policy "organizations_insert_owner"
  on public.organizations for insert
  with check (auth.uid() = owner_id);

create policy "organizations_update_admin"
  on public.organizations for update
  using (public.has_org_role(id, array['owner', 'admin']))
  with check (public.has_org_role(id, array['owner', 'admin']));

create policy "organizations_delete_owner"
  on public.organizations for delete
  using (public.has_org_role(id, array['owner']));

-- 4. Organization Members
create policy "org_members_select_member"
  on public.organization_members for select
  using (public.is_org_member(organization_id));

create policy "org_members_insert_admin"
  on public.organization_members for insert
  with check (
    public.has_org_role(organization_id, array['owner', 'admin'])
    or (
      user_id = auth.uid()
      and role = 'owner'
      and exists (
        select 1 from public.organizations o
        where o.id = organization_id and o.owner_id = auth.uid()
      )
    )
  );

create policy "org_members_update_owner"
  on public.organization_members for update
  using (public.has_org_role(organization_id, array['owner']))
  with check (public.has_org_role(organization_id, array['owner']));

create policy "org_members_delete_admin"
  on public.organization_members for delete
  using (
    public.has_org_role(organization_id, array['owner', 'admin'])
    and role <> 'owner'
  );

-- 5. Stripe Customers (Read-only for org members; mutations service_role only)
create policy "stripe_customers_select_member"
  on public.stripe_customers for select
  using (public.is_org_member(organization_id));

-- 6. Subscriptions (Read-only for org members; mutations service_role / webhook only)
create policy "subscriptions_select_member"
  on public.subscriptions for select
  using (public.is_org_member(organization_id));

-- 7. Webhook Events (No client policies -> service_role only)

-- 8. Leads (Requires org membership + active subscription)
create policy "leads_select_active_member"
  on public.leads for select
  using (public.is_org_member(organization_id) and public.has_active_subscription(organization_id));

create policy "leads_insert_active_member"
  on public.leads for insert
  with check (public.is_org_member(organization_id) and public.has_active_subscription(organization_id));

create policy "leads_update_active_member"
  on public.leads for update
  using (public.is_org_member(organization_id) and public.has_active_subscription(organization_id))
  with check (public.is_org_member(organization_id) and public.has_active_subscription(organization_id));

create policy "leads_delete_active_admin"
  on public.leads for delete
  using (public.has_org_role(organization_id, array['owner', 'admin']) and public.has_active_subscription(organization_id));

-- 9. Pipelines
create policy "pipelines_select_active_member"
  on public.pipelines for select
  using (public.is_org_member(organization_id) and public.has_active_subscription(organization_id));

create policy "pipelines_insert_active_admin"
  on public.pipelines for insert
  with check (public.has_org_role(organization_id, array['owner', 'admin']) and public.has_active_subscription(organization_id));

create policy "pipelines_update_active_admin"
  on public.pipelines for update
  using (public.has_org_role(organization_id, array['owner', 'admin']) and public.has_active_subscription(organization_id));

-- 10. Deals
create policy "deals_select_active_member"
  on public.deals for select
  using (public.is_org_member(organization_id) and public.has_active_subscription(organization_id));

create policy "deals_insert_active_member"
  on public.deals for insert
  with check (public.is_org_member(organization_id) and public.has_active_subscription(organization_id));

create policy "deals_update_active_member"
  on public.deals for update
  using (public.is_org_member(organization_id) and public.has_active_subscription(organization_id))
  with check (public.is_org_member(organization_id) and public.has_active_subscription(organization_id));

create policy "deals_delete_active_admin"
  on public.deals for delete
  using (public.has_org_role(organization_id, array['owner', 'admin']) and public.has_active_subscription(organization_id));

-- 11. Activities
create policy "activities_select_active_member"
  on public.activities for select
  using (public.is_org_member(organization_id) and public.has_active_subscription(organization_id));

create policy "activities_insert_active_member"
  on public.activities for insert
  with check (public.is_org_member(organization_id) and public.has_active_subscription(organization_id));

-- 12. AI Usage
create policy "ai_usage_select_active_member"
  on public.ai_usage for select
  using (public.is_org_member(organization_id) and public.has_active_subscription(organization_id));

create policy "ai_usage_insert_active_member"
  on public.ai_usage for insert
  with check (public.is_org_member(organization_id) and public.has_active_subscription(organization_id));
