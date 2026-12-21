-- Migration: 202612210002_onboarding_profiles_and_ensure_workspace.sql
-- Part A DB Foundation: onboarding progress on profiles, Google OAuth picture support,
-- and idempotent ensure_workspace() RPC protected with pg_advisory_xact_lock.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS onboarding_passo integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS onboarding_concluido_em timestamptz;

UPDATE public.profiles p
SET onboarding_concluido_em = coalesce(p.onboarding_concluido_em, now())
WHERE p.onboarding_concluido_em IS NULL
  AND (
    p.is_super_admin = true
    OR EXISTS (
      SELECT 1
      FROM public.organizations o
      WHERE o.owner_id = p.id
        AND o.onboarding_completed = true
    )
  );

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text;
  v_raw_avatar text;
  v_avatar text;
BEGIN
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'nome'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );

  v_raw_avatar := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'picture'), '')
  );
  IF v_raw_avatar IS NOT NULL AND v_raw_avatar !~* '^data:' AND length(v_raw_avatar) <= 512 THEN
    v_avatar := v_raw_avatar;
  ELSE
    v_avatar := NULL;
  END IF;

  INSERT INTO public.profiles (id, full_name, nome, email, avatar_url)
  VALUES (
    new.id,
    v_name,
    v_name,
    coalesce(new.email, ''),
    v_avatar
  )
  ON CONFLICT (id) DO UPDATE
    SET full_name = coalesce(excluded.full_name, public.profiles.full_name),
        nome = coalesce(excluded.nome, public.profiles.nome),
        email = coalesce(nullif(excluded.email, ''), public.profiles.email),
        avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
        updated_at = timezone('utc', now());
  RETURN new;
END;
$$;

CREATE OR REPLACE FUNCTION public.ensure_workspace(p_nome text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_tenant_id uuid;
  v_org_id uuid;
  v_nome text;
  v_slug text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'nao_autenticado';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_uid::text));

  -- 1) Prefer a tenant where this user is already a member (owner first)
  SELECT tm.tenant_id INTO v_tenant_id
  FROM public.tenant_members tm
  WHERE tm.user_id = v_uid
  ORDER BY (tm.role = 'owner') DESC, tm.criado_em ASC
  LIMIT 1;

  IF v_tenant_id IS NOT NULL THEN
    SELECT organization_id INTO v_org_id FROM public.tenants WHERE id = v_tenant_id;
    IF v_org_id IS NOT NULL THEN
      INSERT INTO public.organization_members (organization_id, user_id, role)
      VALUES (v_org_id, v_uid, 'owner')
      ON CONFLICT (organization_id, user_id) DO NOTHING;
    END IF;
    RETURN v_tenant_id;
  END IF;

  -- 2) If user already belongs to an organization without a synced tenant, bridge it
  SELECT om.organization_id INTO v_org_id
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
    INSERT INTO public.tenant_members (tenant_id, user_id, role)
    VALUES (v_tenant_id, v_uid, 'owner')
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
$$;

REVOKE ALL ON FUNCTION public.ensure_workspace(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ensure_workspace(text) TO authenticated;
