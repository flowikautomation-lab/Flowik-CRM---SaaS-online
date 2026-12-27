-- Security Audit Fixes (cloudflare/security-audit-skill methodology)
-- 1. Fix privilege escalation in ensure_workspace(): preserve tenant_members.role
--    instead of hardcoding 'owner' when bridging into organization_members.
CREATE OR REPLACE FUNCTION public.ensure_workspace(p_nome text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_tenant_id uuid;
  v_org_id uuid;
  v_member_role public.member_role;
  v_org_role text;
  v_nome text;
  v_slug text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'nao_autenticado';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_uid::text));

  -- 1) Prefer an active tenant where this user is already a member (owner first)
  SELECT tm.tenant_id, tm.role INTO v_tenant_id, v_member_role
  FROM public.tenant_members tm
  WHERE tm.user_id = v_uid
    AND coalesce(tm.ativo, true) = true
  ORDER BY (tm.role = 'owner') DESC, tm.criado_em ASC
  LIMIT 1;

  IF v_tenant_id IS NOT NULL THEN
    SELECT organization_id INTO v_org_id FROM public.tenants WHERE id = v_tenant_id;
    IF v_org_id IS NOT NULL THEN
      v_org_role := CASE v_member_role
        WHEN 'owner'::public.member_role THEN 'owner'
        WHEN 'admin'::public.member_role THEN 'admin'
        ELSE 'member'
      END;
      INSERT INTO public.organization_members (organization_id, user_id, role)
      VALUES (v_org_id, v_uid, v_org_role)
      ON CONFLICT (organization_id, user_id) DO NOTHING;
    END IF;
    RETURN v_tenant_id;
  END IF;

  -- 2) If user already belongs to an organization without a synced tenant, bridge it
  SELECT om.organization_id, om.role INTO v_org_id, v_org_role
  FROM public.organization_members om
  WHERE om.user_id = v_uid
  ORDER BY (om.role = 'owner') DESC, om.created_at ASC
  LIMIT 1;

  IF v_org_id IS NOT NULL THEN
    SELECT id INTO v_tenant_id FROM public.tenants WHERE organization_id = v_org_id LIMIT 1;
    IF v_tenant_id IS NULL THEN
      INSERT INTO public.tenants (organization_id, nome, slug)
      SELECT o.id, o.name, o.slug FROM public.organizations o WHERE o.id = v_org_id
      ON CONFLICT (organization_id) DO UPDATE SET nome = excluded.nome
      RETURNING id INTO v_tenant_id;
    END IF;
    v_member_role := CASE v_org_role
      WHEN 'owner' THEN 'owner'::public.member_role
      WHEN 'admin' THEN 'admin'::public.member_role
      ELSE 'agente'::public.member_role
    END;
    INSERT INTO public.tenant_members (tenant_id, user_id, role)
    VALUES (v_tenant_id, v_uid, v_member_role)
    ON CONFLICT (tenant_id, user_id) DO NOTHING;
    RETURN v_tenant_id;
  END IF;

  -- 3) Create new organization (trg_sync_org_to_tenant creates tenants + tenant_members)
  v_nome := coalesce(
    nullif(trim(p_nome), ''),
    (SELECT coalesce(nullif(trim(nome), ''), nullif(trim(full_name), '')) FROM public.profiles WHERE id = v_uid),
    'Meu workspace'
  );
  v_slug := regexp_replace(lower(v_nome), '[^a-z0-9]+', '-', 'g');
  v_slug := trim(both '-' from v_slug);
  IF v_slug = '' THEN v_slug := 'workspace'; END IF;
  v_slug := v_slug || '-' || substr(gen_random_uuid()::text, 1, 6);

  INSERT INTO public.organizations (name, slug, owner_id, onboarding_completed, onboarding_step)
  VALUES (v_nome, v_slug, v_uid, false, 1)
  RETURNING id INTO v_org_id;

  INSERT INTO public.organization_members (organization_id, user_id, role)
  VALUES (v_org_id, v_uid, 'owner')
  ON CONFLICT (organization_id, user_id) DO NOTHING;

  SELECT id INTO v_tenant_id FROM public.tenants WHERE organization_id = v_org_id LIMIT 1;
  IF v_tenant_id IS NULL THEN
    INSERT INTO public.tenants (organization_id, nome, slug, onboarding_completed, onboarding_step)
    VALUES (v_org_id, v_nome, v_slug, false, 1)
    RETURNING id INTO v_tenant_id;
  END IF;

  INSERT INTO public.tenant_members (tenant_id, user_id, role)
  VALUES (v_tenant_id, v_uid, 'owner')
  ON CONFLICT (tenant_id, user_id) DO NOTHING;

  RETURN v_tenant_id;
END;
$function$;

-- 2. Revoke direct RPC execution on trigger function auto_create_appointment_reminder()
REVOKE ALL ON FUNCTION public.auto_create_appointment_reminder() FROM PUBLIC, anon, authenticated;

-- 3. Restrict public.email_domains (contains secrets_encrypted & webhook_secret_token)
--    to service_role and super_admin only (all tenant UI access goes through /api/email/domain).
DROP POLICY IF EXISTS email_domains_select ON public.email_domains;
DROP POLICY IF EXISTS email_domains_insert ON public.email_domains;
DROP POLICY IF EXISTS email_domains_update ON public.email_domains;
DROP POLICY IF EXISTS email_domains_delete ON public.email_domains;

CREATE POLICY email_domains_super_admin_all
  ON public.email_domains
  FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());
