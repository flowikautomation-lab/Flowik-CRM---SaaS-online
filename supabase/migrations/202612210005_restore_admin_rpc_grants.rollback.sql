-- Rollback: 202612210005_restore_admin_rpc_grants.rollback.sql

REVOKE EXECUTE ON FUNCTION public.admin_platform_stats() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_list_users() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_update_tenant(uuid, text, boolean) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_toggle_super_admin(uuid, boolean) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_assign_user_tenant(uuid, uuid, member_role) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_remove_user_tenant(uuid, uuid) FROM authenticated;
