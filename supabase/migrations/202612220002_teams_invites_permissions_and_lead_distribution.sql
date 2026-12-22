-- Migration #8: Teams, Resend invites, page permissions & WhatsApp lead round-robin distribution
-- Never edit previously applied migrations.

-- 1) Extend public.tenant_members with per-member permissions, lead eligibility, and active toggle
ALTER TABLE public.tenant_members
  ADD COLUMN IF NOT EXISTS allowed_pages text[] DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS recebe_leads boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS ativo boolean NOT NULL DEFAULT true;

-- 2) Custom teams inside each workspace (name, color, mission, vision, values, round-robin state)
CREATE TABLE IF NOT EXISTS public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nome text NOT NULL,
  cor text NOT NULL DEFAULT '#2563EB',
  missao text,
  visao text,
  valores text,
  descricao text,
  distribuicao_ativa boolean NOT NULL DEFAULT true,
  ultimo_indice_roleta integer NOT NULL DEFAULT -1,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_teams_tenant ON public.teams(tenant_id);

CREATE TABLE IF NOT EXISTS public.team_members (
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recebe_leads boolean NOT NULL DEFAULT true,
  ordem integer NOT NULL DEFAULT 0,
  criado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (team_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_team_members_tenant ON public.team_members(tenant_id, user_id);
CREATE INDEX IF NOT EXISTS idx_team_members_team ON public.team_members(team_id, ordem);

ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams FORCE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS teams_select ON public.teams;
CREATE POLICY teams_select ON public.teams
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id));

DROP POLICY IF EXISTS teams_insert ON public.teams;
CREATE POLICY teams_insert ON public.teams
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]) OR public.is_super_admin());

DROP POLICY IF EXISTS teams_update ON public.teams;
CREATE POLICY teams_update ON public.teams
  FOR UPDATE TO authenticated
  USING (public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]) OR public.is_super_admin())
  WITH CHECK (public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]) OR public.is_super_admin());

DROP POLICY IF EXISTS teams_delete ON public.teams;
CREATE POLICY teams_delete ON public.teams
  FOR DELETE TO authenticated
  USING (public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]) OR public.is_super_admin());

DROP POLICY IF EXISTS team_members_select ON public.team_members;
CREATE POLICY team_members_select ON public.team_members
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id));

DROP POLICY IF EXISTS team_members_insert ON public.team_members;
CREATE POLICY team_members_insert ON public.team_members
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]) OR public.is_super_admin());

DROP POLICY IF EXISTS team_members_update ON public.team_members;
CREATE POLICY team_members_update ON public.team_members
  FOR UPDATE TO authenticated
  USING (public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]) OR public.is_super_admin())
  WITH CHECK (public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]) OR public.is_super_admin());

DROP POLICY IF EXISTS team_members_delete ON public.team_members;
CREATE POLICY team_members_delete ON public.team_members
  FOR DELETE TO authenticated
  USING (public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]) OR public.is_super_admin());

-- 3) Extend public.workspace_invites for custom Resend token flow + pre-assigned teams & pages
ALTER TABLE public.workspace_invites
  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS token_hash text,
  ADD COLUMN IF NOT EXISTS team_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  ADD COLUMN IF NOT EXISTS allowed_pages text[] DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS invited_name text,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz DEFAULT (now() + interval '7 days'),
  ADD COLUMN IF NOT EXISTS accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS revoked_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS idx_workspace_invites_token_hash
  ON public.workspace_invites(token_hash)
  WHERE token_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_workspace_invites_tenant_status
  ON public.workspace_invites(tenant_id, status);

-- 4) Lead assignment columns on public.contacts
ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS assigned_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_contacts_assigned_user ON public.contacts(tenant_id, assigned_user_id);
CREATE INDEX IF NOT EXISTS idx_contacts_assigned_team ON public.contacts(tenant_id, assigned_team_id);

-- 5) Updated get_access_state honoring per-member allowed_pages and active status
CREATE OR REPLACE FUNCTION public.get_access_state(p_tenant uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  s public.subscriptions;
  v_org_id uuid;
  v_plan_slug text;
  v_acesso text;
  v_dias_restantes int;
  v_is_super boolean;
  v_role text;
  v_ativo boolean := true;
  v_allowed_pages text[] := NULL;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_member(p_tenant) THEN
    RAISE EXCEPTION 'sem_permissao';
  END IF;

  v_is_super := public.is_super_admin();

  SELECT tm.role::text, COALESCE(tm.ativo, true), tm.allowed_pages
  INTO v_role, v_ativo, v_allowed_pages
  FROM public.tenant_members tm
  WHERE tm.tenant_id = p_tenant AND tm.user_id = auth.uid()
  LIMIT 1;

  SELECT organization_id INTO v_org_id FROM public.tenants WHERE id = p_tenant LIMIT 1;

  SELECT * INTO s
  FROM public.subscriptions
  WHERE tenant_id = p_tenant
     OR (v_org_id IS NOT NULL AND organization_id = v_org_id)
  LIMIT 1;

  IF s.plan_id IS NOT NULL THEN
    SELECT slug INTO v_plan_slug FROM public.plans WHERE id = s.plan_id LIMIT 1;
  END IF;

  v_acesso := public.tenant_access(p_tenant);

  IF s.status IN ('trialing', 'trial') AND s.trial_ends_at IS NOT NULL THEN
    v_dias_restantes := greatest(0, ceil(extract(epoch FROM (s.trial_ends_at - now())) / 86400))::int;
  ELSE
    v_dias_restantes := NULL;
  END IF;

  RETURN jsonb_build_object(
    'acesso', v_acesso,
    'status', s.status,
    'plano', v_plan_slug,
    'trial_inicio', s.trial_inicio,
    'trial_fim', s.trial_ends_at,
    'valido_ate', s.current_period_end,
    'cancelar_no_fim', coalesce(s.cancel_at_period_end, false),
    'dias_restantes', v_dias_restantes,
    'is_super_admin', v_is_super,
    'member_role', v_role,
    'member_ativo', coalesce(v_ativo, true),
    'allowed_pages', v_allowed_pages,
    'paginas', (
      SELECT coalesce(
        jsonb_agg(
          jsonb_build_object(
            'slug', p.slug,
            'nome', p.nome,
            'liberada', (
              public.page_liberada(p_tenant, p.slug)
              AND (
                v_is_super
                OR v_role IN ('owner', 'admin')
                OR p.slug = 'usuario'
                OR (
                  coalesce(v_ativo, true)
                  AND (v_allowed_pages IS NULL OR p.slug = ANY(v_allowed_pages))
                )
              )
            ),
            'restrita_por_admin', (
              NOT v_is_super
              AND coalesce(v_role, 'agente') NOT IN ('owner', 'admin')
              AND p.slug <> 'usuario'
              AND (
                NOT coalesce(v_ativo, true)
                OR (v_allowed_pages IS NOT NULL AND NOT (p.slug = ANY(v_allowed_pages)))
              )
            ),
            'titulo_bloqueio', p.titulo_bloqueio,
            'descricao', p.descricao,
            'beneficios', p.beneficios
          ) ORDER BY p.ordem, p.slug
        ),
        '[]'::jsonb
      )
      FROM public.app_pages p
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_access_state(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_access_state(uuid) TO authenticated;

-- 6) Updated list_tenant_members returning permissions, active flag, lead eligibility, and team_ids
DROP FUNCTION IF EXISTS public.list_tenant_members(uuid);
CREATE FUNCTION public.list_tenant_members(p_tenant uuid)
RETURNS TABLE (
  user_id uuid,
  role member_role,
  criado_em timestamptz,
  nome text,
  email text,
  avatar_url text,
  allowed_pages text[],
  recebe_leads boolean,
  ativo boolean,
  team_ids uuid[]
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_member(p_tenant) THEN
    RAISE EXCEPTION 'sem_permissao';
  END IF;

  RETURN QUERY
  SELECT
    m.user_id,
    m.role,
    m.criado_em,
    coalesce(nullif(p.nome, ''), nullif(p.full_name, ''), split_part(coalesce(p.email, ''), '@', 1)) AS nome,
    p.email,
    p.avatar_url,
    m.allowed_pages,
    coalesce(m.recebe_leads, true) AS recebe_leads,
    coalesce(m.ativo, true) AS ativo,
    coalesce((
      SELECT array_agg(tm.team_id ORDER BY tm.team_id)
      FROM public.team_members tm
      WHERE tm.tenant_id = p_tenant AND tm.user_id = m.user_id
    ), '{}'::uuid[]) AS team_ids
  FROM public.tenant_members m
  LEFT JOIN public.profiles p ON p.id = m.user_id
  WHERE m.tenant_id = p_tenant
  ORDER BY
    CASE m.role
      WHEN 'owner'::member_role THEN 1
      WHEN 'admin'::member_role THEN 2
      ELSE 3
    END,
    m.criado_em ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.list_tenant_members(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.list_tenant_members(uuid) TO authenticated;

-- 7) Atomic round-robin lead distribution for incoming WhatsApp leads
CREATE OR REPLACE FUNCTION public.assign_lead_round_robin(
  p_tenant uuid,
  p_contact_id uuid,
  p_team_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_team record;
  v_members uuid[];
  v_count int;
  v_next_idx int;
  v_chosen_user uuid;
  v_chosen_team uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('round_robin:' || p_tenant::text));

  IF p_team_id IS NOT NULL THEN
    SELECT id, ultimo_indice_roleta INTO v_team
    FROM public.teams
    WHERE id = p_team_id AND tenant_id = p_tenant AND distribuicao_ativa = true
    LIMIT 1;
  ELSE
    SELECT t.id, t.ultimo_indice_roleta INTO v_team
    FROM public.teams t
    WHERE t.tenant_id = p_tenant
      AND t.distribuicao_ativa = true
      AND EXISTS (
        SELECT 1
        FROM public.team_members tmm
        JOIN public.tenant_members m
          ON m.tenant_id = tmm.tenant_id AND m.user_id = tmm.user_id
        WHERE tmm.team_id = t.id
          AND tmm.recebe_leads = true
          AND coalesce(m.ativo, true) = true
          AND coalesce(m.recebe_leads, true) = true
      )
    ORDER BY t.criado_em ASC
    LIMIT 1;
  END IF;

  IF v_team.id IS NOT NULL THEN
    SELECT array_agg(tmm.user_id ORDER BY tmm.ordem ASC, tmm.criado_em ASC)
    INTO v_members
    FROM public.team_members tmm
    JOIN public.tenant_members m
      ON m.tenant_id = tmm.tenant_id AND m.user_id = tmm.user_id
    WHERE tmm.team_id = v_team.id
      AND tmm.tenant_id = p_tenant
      AND tmm.recebe_leads = true
      AND coalesce(m.ativo, true) = true
      AND coalesce(m.recebe_leads, true) = true;

    v_count := coalesce(array_length(v_members, 1), 0);
    IF v_count > 0 THEN
      v_next_idx := ((coalesce(v_team.ultimo_indice_roleta, -1) + 1) % v_count);
      v_chosen_user := v_members[v_next_idx + 1];
      v_chosen_team := v_team.id;

      UPDATE public.teams
      SET ultimo_indice_roleta = v_next_idx, atualizado_em = now()
      WHERE id = v_team.id;
    END IF;
  END IF;

  -- Fallback: distribute across active workspace members with recebe_leads = true
  IF v_chosen_user IS NULL THEN
    SELECT array_agg(m.user_id ORDER BY m.criado_em ASC)
    INTO v_members
    FROM public.tenant_members m
    WHERE m.tenant_id = p_tenant
      AND coalesce(m.ativo, true) = true
      AND coalesce(m.recebe_leads, true) = true;

    v_count := coalesce(array_length(v_members, 1), 0);
    IF v_count > 0 THEN
      SELECT m.user_id INTO v_chosen_user
      FROM public.tenant_members m
      LEFT JOIN (
        SELECT assigned_user_id, count(*)::int AS cnt
        FROM public.contacts
        WHERE tenant_id = p_tenant AND assigned_user_id IS NOT NULL
        GROUP BY assigned_user_id
      ) c ON c.assigned_user_id = m.user_id
      WHERE m.tenant_id = p_tenant
        AND coalesce(m.ativo, true) = true
        AND coalesce(m.recebe_leads, true) = true
      ORDER BY coalesce(c.cnt, 0) ASC, m.criado_em ASC
      LIMIT 1;
    END IF;
  END IF;

  IF v_chosen_user IS NOT NULL AND p_contact_id IS NOT NULL THEN
    UPDATE public.contacts
    SET
      assigned_user_id = v_chosen_user,
      assigned_team_id = coalesce(v_chosen_team, assigned_team_id),
      atualizado_em = now()
    WHERE id = p_contact_id AND tenant_id = p_tenant AND assigned_user_id IS NULL;
  END IF;

  RETURN jsonb_build_object(
    'assigned_user_id', v_chosen_user,
    'assigned_team_id', v_chosen_team
  );
END;
$$;

REVOKE ALL ON FUNCTION public.assign_lead_round_robin(uuid, uuid, uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assign_lead_round_robin(uuid, uuid, uuid) TO service_role;

-- 8) Audit trigger for teams & team_members
DO $$
DECLARE
  v_tbl text;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY['teams', 'team_members'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', 'trg_audit_' || v_tbl, v_tbl);
    EXECUTE format(
      'CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.fn_audit_log_trigger()',
      'trg_audit_' || v_tbl, v_tbl
    );
  END LOOP;
END $$;
