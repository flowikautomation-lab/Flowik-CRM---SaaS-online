-- Migration: 202612210005_restore_admin_rpc_grants.sql
-- Restores EXECUTE privilege to authenticated users on the 6 admin_* RPCs.
-- Every function enforces `if not public.is_super_admin() then raise exception 'sem_permissao'; end if;` internally.
-- Anon and public remain strictly revoked.

REVOKE ALL ON FUNCTION public.admin_platform_stats() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_platform_stats() TO authenticated;

REVOKE ALL ON FUNCTION public.admin_list_users() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_users() TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_tenant(uuid, text, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_tenant(uuid, text, boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_toggle_super_admin(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_toggle_super_admin(uuid, boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_assign_user_tenant(uuid, uuid, member_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_assign_user_tenant(uuid, uuid, member_role) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_remove_user_tenant(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_remove_user_tenant(uuid, uuid) TO authenticated;
