-- ============================================================================
-- FLOWIK CRM — Phase A Automation Guardrails (Idempotency, Vault & Quotas)
-- ============================================================================

-- 1. Pre-Send Idempotency Keys (prevents duplicate messages on webhook retries)
create table if not exists public.automation_idempotency_keys (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  workflow_code text not null,
  idempotency_key text not null,
  status text not null default 'reserved' check (status in ('reserved', 'dispatched', 'failed')),
  external_ref text,
  error_message text,
  locked_until timestamptz not null default (timezone('utc', now()) + interval '5 minutes'),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (tenant_id, idempotency_key)
);

create index if not exists idx_automation_idempotency_tenant_created
  on public.automation_idempotency_keys (tenant_id, created_at desc);

drop trigger if exists trg_automation_idempotency_updated_at on public.automation_idempotency_keys;
create trigger trg_automation_idempotency_updated_at
  before update on public.automation_idempotency_keys
  for each row execute function public.set_updated_at();

alter table public.automation_idempotency_keys enable row level security;
revoke all on table public.automation_idempotency_keys from anon, authenticated;

-- 2. Encrypted Per-Tenant Integration Secrets (never stored in fixed n8n nodes)
create table if not exists public.tenant_integration_secrets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  provider text not null,
  label text not null default 'default',
  config_public jsonb not null default '{}'::jsonb,
  secret_encrypted text not null,
  secret_masked text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (tenant_id, provider, label)
);

create index if not exists idx_tenant_integration_secrets_lookup
  on public.tenant_integration_secrets (tenant_id, provider, is_active);

drop trigger if exists trg_tenant_integration_secrets_updated_at on public.tenant_integration_secrets;
create trigger trg_tenant_integration_secrets_updated_at
  before update on public.tenant_integration_secrets
  for each row execute function public.set_updated_at();

alter table public.tenant_integration_secrets enable row level security;
revoke all on table public.tenant_integration_secrets from anon, authenticated;

-- 3. Per-Tenant Monthly Quota & 1-Minute Burst Rate-Limit Counter
create table if not exists public.tenant_automation_quotas (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  month_key text not null,
  leads_processed integer not null default 0,
  executions_count integer not null default 0,
  window_started_at timestamptz not null default timezone('utc', now()),
  window_requests integer not null default 0,
  alert_80_sent boolean not null default false,
  alert_100_sent boolean not null default false,
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (tenant_id, month_key)
);

drop trigger if exists trg_tenant_automation_quotas_updated_at on public.tenant_automation_quotas;
create trigger trg_tenant_automation_quotas_updated_at
  before update on public.tenant_automation_quotas
  for each row execute function public.set_updated_at();

alter table public.tenant_automation_quotas enable row level security;
revoke all on table public.tenant_automation_quotas from anon, authenticated;

-- 4. Atomic Idempotency Reservation RPC
create or replace function public.reserve_automation_idempotency(
  p_tenant_id uuid,
  p_workflow_code text,
  p_idempotency_key text,
  p_lock_seconds integer default 300
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_lock_until timestamptz := v_now + make_interval(secs => greatest(30, coalesce(p_lock_seconds, 300)));
  v_existing public.automation_idempotency_keys%rowtype;
  v_inserted_id uuid;
begin
  insert into public.automation_idempotency_keys (
    tenant_id,
    workflow_code,
    idempotency_key,
    status,
    locked_until
  )
  values (
    p_tenant_id,
    p_workflow_code,
    p_idempotency_key,
    'reserved',
    v_lock_until
  )
  on conflict (tenant_id, idempotency_key) do nothing
  returning id into v_inserted_id;

  if v_inserted_id is not null then
    return jsonb_build_object(
      'acquired', true,
      'duplicate', false,
      'record_id', v_inserted_id,
      'status', 'reserved'
    );
  end if;

  select *
    into v_existing
    from public.automation_idempotency_keys
   where tenant_id = p_tenant_id
     and idempotency_key = p_idempotency_key
   for update;

  if v_existing.status = 'failed'
     or (v_existing.status = 'reserved' and v_existing.locked_until < v_now) then
    update public.automation_idempotency_keys
       set workflow_code = p_workflow_code,
           status = 'reserved',
           error_message = null,
           locked_until = v_lock_until,
           updated_at = v_now
     where id = v_existing.id;

    return jsonb_build_object(
      'acquired', true,
      'duplicate', false,
      'record_id', v_existing.id,
      'status', 'reserved'
    );
  end if;

  return jsonb_build_object(
    'acquired', false,
    'duplicate', true,
    'record_id', v_existing.id,
    'status', v_existing.status
  );
end;
$$;

-- 5. Complete Idempotency Record RPC
create or replace function public.complete_automation_idempotency(
  p_record_id uuid,
  p_status text,
  p_external_ref text default null,
  p_error_message text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_status not in ('dispatched', 'failed') then
    raise exception 'Invalid idempotency completion status: %', p_status;
  end if;

  update public.automation_idempotency_keys
     set status = p_status,
         external_ref = coalesce(p_external_ref, external_ref),
         error_message = p_error_message,
         updated_at = timezone('utc', now())
   where id = p_record_id;
end;
$$;

-- 6. Atomic Per-Tenant Quota & Burst Rate-Limit RPC (runs BEFORE calling n8n)
create or replace function public.consume_tenant_automation_quota(
  p_tenant_id uuid,
  p_count_lead boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_month_key text := to_char(v_now, 'YYYY-MM');
  v_plan_slug text := 'starter';
  v_max_leads integer := 500;
  v_max_rpm integer := 30;
  v_quota public.tenant_automation_quotas%rowtype;
  v_next_window_start timestamptz;
  v_next_window_reqs integer;
  v_next_leads integer;
  v_usage_percent numeric;
  v_hit_80 boolean := false;
  v_hit_100 boolean := false;
begin
  select coalesce(p.slug, case when lower(t.plano) in ('starter', 'professional', 'business') then lower(t.plano) else 'starter' end),
         coalesce((p.limits ->> 'max_leads')::integer,
           case coalesce(p.slug, lower(t.plano))
             when 'business' then 6000
             when 'professional' then 2000
             else 500
           end
         )
    into v_plan_slug, v_max_leads
    from public.tenants t
    left join public.subscriptions s on s.organization_id = t.organization_id and s.status = 'active'
    left join public.plans p on p.id = s.plan_id
   where t.id = p_tenant_id;

  if not found then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'tenant_not_found',
      'leads_processed', 0,
      'max_leads', 0,
      'window_requests', 0,
      'max_rpm', 0,
      'usage_percent', 0,
      'hit_80_threshold', false,
      'hit_100_threshold', false
    );
  end if;

  v_max_rpm := case v_plan_slug
    when 'business' then 240
    when 'professional' then 90
    else 30
  end;

  insert into public.tenant_automation_quotas (tenant_id, month_key)
  values (p_tenant_id, v_month_key)
  on conflict (tenant_id, month_key) do nothing;

  select *
    into v_quota
    from public.tenant_automation_quotas
   where tenant_id = p_tenant_id
     and month_key = v_month_key
   for update;

  if v_quota.window_started_at + interval '1 minute' <= v_now then
    v_next_window_start := v_now;
    v_next_window_reqs := 1;
  else
    v_next_window_start := v_quota.window_started_at;
    v_next_window_reqs := v_quota.window_requests + 1;
  end if;

  if v_next_window_reqs > v_max_rpm then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'rate_limit_exceeded',
      'leads_processed', v_quota.leads_processed,
      'max_leads', v_max_leads,
      'window_requests', v_quota.window_requests,
      'max_rpm', v_max_rpm,
      'usage_percent', round((v_quota.leads_processed::numeric / greatest(1, v_max_leads)) * 100, 1),
      'hit_80_threshold', false,
      'hit_100_threshold', false
    );
  end if;

  v_next_leads := v_quota.leads_processed + (case when p_count_lead then 1 else 0 end);

  if p_count_lead and v_next_leads > v_max_leads then
    if not v_quota.alert_100_sent then
      v_hit_100 := true;
    end if;

    update public.tenant_automation_quotas
       set alert_100_sent = true,
           updated_at = v_now
     where tenant_id = p_tenant_id
       and month_key = v_month_key;

    return jsonb_build_object(
      'allowed', false,
      'reason', 'monthly_lead_quota_exceeded',
      'leads_processed', v_quota.leads_processed,
      'max_leads', v_max_leads,
      'window_requests', v_quota.window_requests,
      'max_rpm', v_max_rpm,
      'usage_percent', 100,
      'hit_80_threshold', false,
      'hit_100_threshold', v_hit_100
    );
  end if;

  v_usage_percent := round((v_next_leads::numeric / greatest(1, v_max_leads)) * 100, 1);

  if v_usage_percent >= 80 and not v_quota.alert_80_sent then
    v_hit_80 := true;
  end if;
  if v_usage_percent >= 100 and not v_quota.alert_100_sent then
    v_hit_100 := true;
  end if;

  update public.tenant_automation_quotas
     set leads_processed = v_next_leads,
         executions_count = v_quota.executions_count + 1,
         window_started_at = v_next_window_start,
         window_requests = v_next_window_reqs,
         alert_80_sent = v_quota.alert_80_sent or v_hit_80,
         alert_100_sent = v_quota.alert_100_sent or v_hit_100,
         updated_at = v_now
   where tenant_id = p_tenant_id
     and month_key = v_month_key;

  return jsonb_build_object(
    'allowed', true,
    'reason', 'ok',
    'leads_processed', v_next_leads,
    'max_leads', v_max_leads,
    'window_requests', v_next_window_reqs,
    'max_rpm', v_max_rpm,
    'usage_percent', v_usage_percent,
    'hit_80_threshold', v_hit_80,
    'hit_100_threshold', v_hit_100
  );
end;
$$;

-- Restrict RPC execution strictly to service_role
revoke all on function public.reserve_automation_idempotency(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.reserve_automation_idempotency(uuid, text, text, integer) to service_role;

revoke all on function public.complete_automation_idempotency(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.complete_automation_idempotency(uuid, text, text, text) to service_role;

revoke all on function public.consume_tenant_automation_quota(uuid, boolean) from public, anon, authenticated;
grant execute on function public.consume_tenant_automation_quota(uuid, boolean) to service_role;
