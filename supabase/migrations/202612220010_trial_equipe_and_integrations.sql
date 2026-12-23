-- Unlock Equipe page for trial users (up to 2 invites = 3 total seats: owner + 2 invited),
-- clean em-dashes from app_pages copy, and align trial maxUsers in refresh_workspace_entitlements.

update public.app_pages
set trial_liberado = true
where slug = 'equipe';

update public.app_pages
set
  descricao = replace(replace(descricao, ' — ', ', '), '—', ', '),
  titulo_bloqueio = case
    when titulo_bloqueio is not null then replace(replace(titulo_bloqueio, ' — ', ', '), '—', ', ')
    else null
  end
where descricao like '%—%'
   or titulo_bloqueio like '%—%';

create or replace function public.refresh_workspace_entitlements(p_organization_id uuid)
 returns workspace_entitlements
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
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

    v_is_trial := (v_status in ('trialing', 'trial'));
    if v_is_trial and v_sub.trial_ends_at is not null and v_sub.trial_ends_at <= v_now then
      v_read_only := true;
      v_ai_paused := true;
    elsif v_status in ('active', 'ativo', 'trialing', 'trial') then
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
      'maxUsers', 3,
      'aiCreditsMonthly', 50,
      'maxWhatsappMessages', 50,
      'maxPipelines', 1,
      'customStages', false,
      'maxWhatsappNumbers', 1,
      'rbacMode', 'basic'
    );
  else
    v_limits := case v_canonical
      when 'business' then jsonb_build_object(
        'maxLeadsPerMonth', 6000,
        'maxUsers', 50,
        'aiCreditsMonthly', 15000,
        'maxWhatsappMessages', 15000,
        'maxPipelines', null,
        'customStages', true,
        'maxWhatsappNumbers', 10,
        'rbacMode', 'full_audit'
      )
      when 'professional' then jsonb_build_object(
        'maxLeadsPerMonth', 2000,
        'maxUsers', 15,
        'aiCreditsMonthly', 3000,
        'maxWhatsappMessages', 5000,
        'maxPipelines', null,
        'customStages', true,
        'maxWhatsappNumbers', 3,
        'rbacMode', 'full'
      )
      else jsonb_build_object(
        'maxLeadsPerMonth', 500,
        'maxUsers', 3,
        'aiCreditsMonthly', 500,
        'maxWhatsappMessages', 1000,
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
       (not v_is_trial and v_canonical = 'business')
       or (not v_is_trial and v_canonical = 'professional' and pf.minimum_plan in ('start', 'professional'))
       or (pf.minimum_plan = 'start')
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
$function$;
