-- Migration 008: Garantir permissões de schema, tabelas e RPCs para usuários autenticados
-- Resolve erro 403 Forbidden no PostgREST ao ler tenants e chamar create_tenant

grant usage on schema public to authenticated;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Garantir que segredos continuem inacessíveis via RLS (sem policies) e revogados de anon
revoke all on all tables in schema public from anon;

-- Permissões de execução das RPCs para authenticated
grant execute on function public.create_tenant(text) to authenticated;
grant execute on function public.dashboard_metrics(uuid, int) to authenticated;
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.has_role(uuid, public.member_role[]) to authenticated;
