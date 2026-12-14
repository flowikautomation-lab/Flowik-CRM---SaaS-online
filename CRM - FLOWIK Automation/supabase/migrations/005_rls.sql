revoke all on all tables in schema public from anon;

alter table public.tenants enable row level security;
alter table public.profiles enable row level security;
alter table public.tenant_members enable row level security;
alter table public.pipeline_stages enable row level security;
alter table public.whatsapp_sessions enable row level security;

-- tenants
create policy tenants_select on public.tenants for select to authenticated using (public.is_member(id));
create policy tenants_update on public.tenants for update to authenticated
  using (public.has_role(id, array['owner','admin']::public.member_role[]))
  with check (public.has_role(id, array['owner','admin']::public.member_role[]));

-- profiles
create policy profiles_select on public.profiles for select to authenticated using (
  id = (select auth.uid()) or public.is_super_admin() or exists (
    select 1 from public.tenant_members a join public.tenant_members b on a.tenant_id = b.tenant_id
    where a.user_id = (select auth.uid()) and b.user_id = profiles.id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()) and is_super_admin = public.is_super_admin());

-- membros
create policy members_select on public.tenant_members for select to authenticated using (public.is_member(tenant_id));
create policy members_insert on public.tenant_members for insert to authenticated
  with check (public.has_role(tenant_id, array['owner']::public.member_role[]));
create policy members_update on public.tenant_members for update to authenticated
  using (public.has_role(tenant_id, array['owner']::public.member_role[]))
  with check (public.has_role(tenant_id, array['owner']::public.member_role[]));
create policy members_delete on public.tenant_members for delete to authenticated
  using (public.has_role(tenant_id, array['owner']::public.member_role[]));

-- estágios
create policy stages_select on public.pipeline_stages for select to authenticated using (public.is_member(tenant_id));
create policy stages_insert on public.pipeline_stages for insert to authenticated
  with check (public.has_role(tenant_id, array['owner','admin']::public.member_role[]));
create policy stages_update on public.pipeline_stages for update to authenticated
  using (public.has_role(tenant_id, array['owner','admin']::public.member_role[]))
  with check (public.has_role(tenant_id, array['owner','admin']::public.member_role[]));
create policy stages_delete on public.pipeline_stages for delete to authenticated
  using (public.has_role(tenant_id, array['owner','admin']::public.member_role[]));

-- sessões WhatsApp
create policy sessions_select on public.whatsapp_sessions for select to authenticated using (public.is_member(tenant_id));

-- contacts, messages, appointments, products
do $$ declare t text; begin
  foreach t in array array['contacts','messages','appointments','products'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_member(tenant_id))', t||'_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_member(tenant_id))', t||'_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_member(tenant_id)) with check (public.is_member(tenant_id))', t||'_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.has_role(tenant_id, array[''owner'',''admin'']::public.member_role[]))', t||'_delete', t);
  end loop;
end $$;
