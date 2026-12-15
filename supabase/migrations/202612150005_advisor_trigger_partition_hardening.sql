-- Clear remaining anon/authenticated SECURITY DEFINER trigger lints and child partition RLS lints
do $$
declare
  fn record;
  part text;
begin
  for fn in
    select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'enforce_workspace_lead_limit',
        'enforce_workspace_pipeline_limit',
        'enforce_workspace_seat_limit',
        'sync_membership_from_org_members',
        'prevent_append_only_mutation'
      )
  loop
    execute format('revoke all on function %I.%I(%s) from public, anon, authenticated', fn.nspname, fn.proname, fn.args);
    execute format('grant execute on function %I.%I(%s) to service_role', fn.nspname, fn.proname, fn.args);
  end loop;

  foreach part in array array[
    'messages_monthly_2026_12',
    'messages_monthly_2027_01',
    'messages_monthly_2027_02',
    'messages_monthly_default'
  ] loop
    execute format('alter table public.%I enable row level security', part);
    execute format('drop policy if exists "messages_monthly_partition_select" on public.%I', part);
    execute format('create policy "messages_monthly_partition_select" on public.%I for select using (public.is_org_member(organization_id))', part);
  end loop;
end $$;
