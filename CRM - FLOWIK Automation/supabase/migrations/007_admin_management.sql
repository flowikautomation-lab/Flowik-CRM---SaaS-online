-- Migration 007: Funções administrativas exclusivas para Super Admin (is_super_admin = true)

create or replace function public.admin_platform_stats()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_super_admin() then
    raise exception 'sem_permissao';
  end if;

  return jsonb_build_object(
    'total_tenants', (select count(*) from public.tenants),
    'total_users', (select count(*) from auth.users),
    'total_contacts', (select count(*) from public.contacts),
    'total_messages', (select count(*) from public.messages),
    'active_sessions', (select count(*) from public.whatsapp_sessions where status = 'WORKING')
  );
end $$;

create or replace function public.admin_list_users()
returns table (
  id uuid,
  email text,
  nome text,
  is_super_admin boolean,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  workspaces jsonb
)
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_super_admin() then
    raise exception 'sem_permissao';
  end if;

  return query
  select
    u.id,
    u.email::text,
    coalesce(p.nome, split_part(u.email::text, '@', 1)) as nome,
    coalesce(p.is_super_admin, false) as is_super_admin,
    u.created_at,
    u.last_sign_in_at,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'tenant_id', t.id,
            'tenant_nome', t.nome,
            'role', tm.role
          )
        )
        from public.tenant_members tm
        join public.tenants t on t.id = tm.tenant_id
        where tm.user_id = u.id
      ),
      '[]'::jsonb
    ) as workspaces
  from auth.users u
  left join public.profiles p on p.id = u.id
  order by u.created_at desc;
end $$;

create or replace function public.admin_toggle_super_admin(p_user_id uuid, p_is_super boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_super_admin() then
    raise exception 'sem_permissao';
  end if;
  if p_user_id = auth.uid() and p_is_super = false then
    raise exception 'nao_pode_remover_proprio_admin';
  end if;

  update public.profiles
  set is_super_admin = p_is_super
  where id = p_user_id;
end $$;

create or replace function public.admin_assign_user_tenant(
  p_user_id uuid,
  p_tenant_id uuid,
  p_role public.member_role default 'agente'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_super_admin() then
    raise exception 'sem_permissao';
  end if;

  insert into public.tenant_members (tenant_id, user_id, role)
  values (p_tenant_id, p_user_id, p_role)
  on conflict (tenant_id, user_id)
  do update set role = excluded.role;
end $$;

create or replace function public.admin_remove_user_tenant(p_user_id uuid, p_tenant_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_super_admin() then
    raise exception 'sem_permissao';
  end if;

  delete from public.tenant_members
  where tenant_id = p_tenant_id and user_id = p_user_id;
end $$;

create or replace function public.admin_update_tenant(
  p_tenant_id uuid,
  p_plano text,
  p_ia_ativa boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_super_admin() then
    raise exception 'sem_permissao';
  end if;

  update public.tenants
  set plano = p_plano, ia_ativa = p_ia_ativa
  where id = p_tenant_id;
end $$;

revoke execute on function public.admin_platform_stats() from public, anon;
revoke execute on function public.admin_list_users() from public, anon;
revoke execute on function public.admin_toggle_super_admin(uuid, boolean) from public, anon;
revoke execute on function public.admin_assign_user_tenant(uuid, uuid, public.member_role) from public, anon;
revoke execute on function public.admin_remove_user_tenant(uuid, uuid) from public, anon;
revoke execute on function public.admin_update_tenant(uuid, text, boolean) from public, anon;
