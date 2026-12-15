-- 13. Entitlement Refresh & Atomic AI Credit Functions (Row-level FOR UPDATE lock + idempotency)
create or replace function public.refresh_workspace_entitlements(p_organization_id uuid)
returns public.workspace_entitlements
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_sub public.subscriptions%rowtype;
  v_db_slug text := 'starter';
  v_canonical text := 'start';
  v_status text := 'pending';
  v_is_trial boolean := false;
  v_read_only boolean := true;
  v_ai_paused boolean := true;
  v_limits jsonb;
  v_features text[];
  v_result public.workspace_entitlements%rowtype;
begin
  select s.*
    into v_sub
    from public.subscriptions s
   where s.organization_id = p_organization_id;

  if found then
    v_status := v_sub.status;
    select p.slug into v_db_slug from public.plans p where p.id = v_sub.plan_id;
    v_canonical := case coalesce(v_db_slug, 'starter')
      when 'business' then 'business'
      when 'professional' then 'professional'
      else 'start'
    end;

    v_is_trial := (v_status = 'trialing');
    if v_is_trial and v_sub.trial_ends_at is not null and v_sub.trial_ends_at <= v_now then
      v_read_only := true;
      v_ai_paused := true;
    elsif v_status in ('active', 'trialing') then
      v_read_only := coalesce(v_sub.read_only_mode, false);
      v_ai_paused := coalesce(v_sub.ai_paused, false);
    else
      v_read_only := true;
      v_ai_paused := true;
    end if;
  end if;

  if v_is_trial then
    v_limits := jsonb_build_object(
      'maxLeadsPerMonth', 50,
      'maxUsers', 2,
      'aiCreditsMonthly', 50,
      'maxPipelines', 1,
      'customStages', (v_canonical <> 'start'),
      'maxWhatsappNumbers', 1,
      'rbacMode', case v_canonical when 'business' then 'full_audit' when 'professional' then 'full' else 'basic' end
    );
  else
    v_limits := case v_canonical
      when 'business' then jsonb_build_object(
        'maxLeadsPerMonth', 6000,
        'maxUsers', 50,
        'aiCreditsMonthly', 15000,
        'maxPipelines', null,
        'customStages', true,
        'maxWhatsappNumbers', 10,
        'rbacMode', 'full_audit'
      )
      when 'professional' then jsonb_build_object(
        'maxLeadsPerMonth', 2000,
        'maxUsers', 15,
        'aiCreditsMonthly', 3000,
        'maxPipelines', null,
        'customStages', true,
        'maxWhatsappNumbers', 3,
        'rbacMode', 'full'
      )
      else jsonb_build_object(
        'maxLeadsPerMonth', 500,
        'maxUsers', 3,
        'aiCreditsMonthly', 500,
        'maxPipelines', 1,
        'customStages', false,
        'maxWhatsappNumbers', 1,
        'rbacMode', 'basic'
      )
    end;
  end if;

  select coalesce(array_agg(pf.feature_key), array[]::text[])
    into v_features
    from public.plan_features pf
   where pf.status = 'enabled'
     and (
       (v_canonical = 'business')
       or (v_canonical = 'professional' and pf.minimum_plan in ('start', 'professional'))
       or (v_canonical = 'start' and pf.minimum_plan = 'start')
     );

  insert into public.workspace_entitlements (
    organization_id,
    plan_slug,
    subscription_status,
    effective_limits,
    enabled_features,
    is_trial,
    read_only,
    ai_paused,
    expires_at,
    updated_at
  )
  values (
    p_organization_id,
    v_canonical,
    v_status,
    v_limits,
    v_features,
    v_is_trial,
    v_read_only,
    v_ai_paused,
    v_now + interval '2 minutes',
    v_now
  )
  on conflict (organization_id) do update
    set plan_slug = excluded.plan_slug,
        subscription_status = excluded.subscription_status,
        effective_limits = excluded.effective_limits,
        enabled_features = excluded.enabled_features,
        is_trial = excluded.is_trial,
        read_only = excluded.read_only,
        ai_paused = excluded.ai_paused,
        expires_at = excluded.expires_at,
        updated_at = v_now
  returning * into v_result;

  return v_result;
end;
$$;

create or replace function public.reserve_and_debit_ai_credits(
  p_organization_id uuid,
  p_action_type text,
  p_idempotency_key text,
  p_actor_user_id uuid default null,
  p_metadata jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_cost integer;
  v_ent public.workspace_entitlements%rowtype;
  v_existing_event public.usage_events%rowtype;
  v_period_start date;
  v_period_end date;
  v_counter public.usage_counters%rowtype;
  v_credit_limit integer;
  v_next_used integer;
begin
  v_cost := case p_action_type
    when 'text' then 1
    when 'image' then 2
    when 'audio' then 3
    when 'pdf' then 5
    when 'assistant_question' then 2
    else null
  end;

  if v_cost is null then
    raise exception 'Unsupported AI credit action_type: %', p_action_type;
  end if;

  if p_idempotency_key is null or char_length(trim(p_idempotency_key)) = 0 then
    raise exception 'idempotency_key is required for atomic AI credit debit';
  end if;

  select *
    into v_existing_event
    from public.usage_events
   where organization_id = p_organization_id
     and idempotency_key = p_idempotency_key;

  if found then
    return jsonb_build_object(
      'allowed', true,
      'duplicate', true,
      'cost', v_existing_event.action_cost,
      'ai_paused', false,
      'handoff_to_human', false
    );
  end if;

  v_ent := public.refresh_workspace_entitlements(p_organization_id);

  if v_ent.read_only or v_ent.ai_paused then
    return jsonb_build_object(
      'allowed', false,
      'reason', case when v_ent.read_only then 'workspace_read_only' else 'ai_paused' end,
      'ai_paused', true,
      'handoff_to_human', true,
      'notify_owner', true,
      'plan_slug', v_ent.plan_slug
    );
  end if;

  v_credit_limit := coalesce((v_ent.effective_limits ->> 'aiCreditsMonthly')::integer, 50);

  select coalesce(s.current_period_start::date, date_trunc('month', v_now)::date),
         coalesce(s.current_period_end::date, (date_trunc('month', v_now) + interval '1 month - 1 day')::date)
    into v_period_start, v_period_end
    from public.subscriptions s
   where s.organization_id = p_organization_id;

  if v_period_start is null then
    v_period_start := date_trunc('month', v_now)::date;
    v_period_end := (date_trunc('month', v_now) + interval '1 month - 1 day')::date;
  end if;

  insert into public.usage_counters (organization_id, period_start, period_end)
  values (p_organization_id, v_period_start, v_period_end)
  on conflict (organization_id, period_start) do nothing;

  select *
    into v_counter
    from public.usage_counters
   where organization_id = p_organization_id
     and period_start = v_period_start
   for update;

  v_next_used := v_counter.ai_credits_used + v_cost;

  if v_next_used > v_credit_limit then
    update public.subscriptions
       set ai_paused = true,
           ai_paused_reason = 'credits_exhausted',
           updated_at = v_now
     where organization_id = p_organization_id;

    perform public.refresh_workspace_entitlements(p_organization_id);

    insert into public.security_events (
      organization_id,
      request_id,
      actor_user_id,
      actor_type,
      event_type,
      resource,
      severity,
      metadata
    ) values (
      p_organization_id,
      coalesce(p_metadata ->> 'request_id', gen_random_uuid()::text),
      p_actor_user_id,
      'system',
      'ai_credits_exhausted',
      'ai_credits',
      'warning',
      jsonb_build_object(
        'used', v_counter.ai_credits_used,
        'limit', v_credit_limit,
        'attempted_cost', v_cost,
        'plan_slug', v_ent.plan_slug
      )
    );

    return jsonb_build_object(
      'allowed', false,
      'reason', 'credits_exhausted',
      'ai_paused', true,
      'handoff_to_human', true,
      'notify_owner', true,
      'used', v_counter.ai_credits_used,
      'limit', v_credit_limit,
      'remaining', greatest(0, v_credit_limit - v_counter.ai_credits_used),
      'plan_slug', v_ent.plan_slug
    );
  end if;

  update public.usage_counters
     set ai_credits_used = v_next_used,
         updated_at = v_now
   where organization_id = p_organization_id
     and period_start = v_period_start;

  insert into public.usage_events (
    organization_id,
    actor_user_id,
    event_type,
    action_cost,
    idempotency_key,
    metadata
  ) values (
    p_organization_id,
    p_actor_user_id,
    'ai_credit_debit:' || p_action_type,
    v_cost,
    p_idempotency_key,
    p_metadata
  );

  return jsonb_build_object(
    'allowed', true,
    'duplicate', false,
    'cost', v_cost,
    'used', v_next_used,
    'limit', v_credit_limit,
    'remaining', greatest(0, v_credit_limit - v_next_used),
    'ai_paused', false,
    'handoff_to_human', false,
    'plan_slug', v_ent.plan_slug
  );
end;
$$;

create or replace function public.check_workspace_feature(p_organization_id uuid, p_feature_key text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_entitlements we
    where we.organization_id = p_organization_id
      and not we.read_only
      and p_feature_key = any(we.enabled_features)
  );
$$;

-- 14. Server/DB Quota Triggers (Enforce plan limits even against direct DB mutations)
create or replace function public.enforce_workspace_pipeline_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ent public.workspace_entitlements%rowtype;
  v_current_count integer;
  v_max integer;
begin
  v_ent := public.refresh_workspace_entitlements(new.organization_id);
  if v_ent.read_only then
    raise exception 'Workspace is in read-only mode (code=read_only_workspace)';
  end if;

  if v_ent.effective_limits ->> 'maxPipelines' is not null then
    v_max := (v_ent.effective_limits ->> 'maxPipelines')::integer;
    select count(*) into v_current_count from public.pipelines where organization_id = new.organization_id;
    if v_current_count >= v_max then
      raise exception 'Pipeline limit reached for plan % (code=plan_required)', v_ent.plan_slug;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_pipeline_limit on public.pipelines;
create trigger trg_enforce_pipeline_limit
  before insert on public.pipelines
  for each row execute function public.enforce_workspace_pipeline_limit();

create or replace function public.enforce_workspace_seat_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ent public.workspace_entitlements%rowtype;
  v_current_count integer;
  v_max integer;
begin
  select count(*) into v_current_count from public.organization_members where organization_id = new.organization_id;
  -- Always allow the founding owner (first row)
  if v_current_count = 0 and new.role = 'owner' then
    return new;
  end if;

  v_ent := public.refresh_workspace_entitlements(new.organization_id);
  v_max := coalesce((v_ent.effective_limits ->> 'maxUsers')::integer, 2);

  if v_current_count >= v_max then
    raise exception 'Team seat limit reached for plan % (code=plan_required)', v_ent.plan_slug;
  end if;

  if v_ent.plan_slug = 'start' and new.role not in ('owner', 'member') then
    raise exception 'Full RBAC roles require Professional plan (code=plan_required)';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_seat_limit on public.organization_members;
create trigger trg_enforce_seat_limit
  before insert on public.organization_members
  for each row execute function public.enforce_workspace_seat_limit();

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
      and coalesce(s.read_only_mode, false) = false
      and (
        s.status = 'active'
        or (s.status = 'trialing' and (s.trial_ends_at is null or s.trial_ends_at > timezone('utc', now())))
      )
  );
$$;

create or replace function public.enforce_workspace_lead_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_ent public.workspace_entitlements%rowtype;
  v_period_start date := date_trunc('month', v_now)::date;
  v_period_end date := (date_trunc('month', v_now) + interval '1 month - 1 day')::date;
  v_max integer;
  v_counter public.usage_counters%rowtype;
begin
  v_ent := public.refresh_workspace_entitlements(new.organization_id);
  if v_ent.read_only then
    raise exception 'Workspace is in read-only mode (code=read_only_workspace)';
  end if;

  v_max := coalesce((v_ent.effective_limits ->> 'maxLeadsPerMonth')::integer, 50);

  insert into public.usage_counters (organization_id, period_start, period_end)
  values (new.organization_id, v_period_start, v_period_end)
  on conflict (organization_id, period_start) do nothing;

  select *
    into v_counter
    from public.usage_counters
   where organization_id = new.organization_id
     and period_start = v_period_start
   for update;

  if v_counter.leads_used + 1 > v_max then
    raise exception 'Monthly lead quota exceeded for plan % (code=plan_required)', v_ent.plan_slug;
  end if;

  update public.usage_counters
     set leads_used = v_counter.leads_used + 1,
         updated_at = v_now
   where organization_id = new.organization_id
     and period_start = v_period_start;

  return new;
end;
$$;

drop trigger if exists trg_enforce_lead_limit on public.leads;
create trigger trg_enforce_lead_limit
  before insert on public.leads
  for each row execute function public.enforce_workspace_lead_limit();

-- 15. Lock down admin_* SECURITY DEFINER RPCs flagged by Supabase Security Advisor
do $$
declare
  fn record;
begin
  for fn in
    select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'admin_assign_user_tenant',
        'admin_list_users',
        'admin_platform_stats',
        'admin_remove_user_tenant',
        'admin_toggle_super_admin',
        'admin_update_tenant',
        'refresh_workspace_entitlements',
        'reserve_and_debit_ai_credits',
        'check_workspace_feature'
      )
  loop
    execute format('revoke all on function %I.%I(%s) from public, anon, authenticated', fn.nspname, fn.proname, fn.args);
    execute format('grant execute on function %I.%I(%s) to service_role', fn.nspname, fn.proname, fn.args);
  end loop;
end $$;

