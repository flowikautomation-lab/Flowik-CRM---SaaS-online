-- Migration: 202612210004_part_c_business_hours_activities_audit_flows.sql
-- Part C DB Foundation: business_hours, automation_flows, activities tenant extension,
-- audit_logs + automatic triggers, list_tenant_members RPC, and tenant_members RLS.

-- 1) public.business_hours
CREATE TABLE IF NOT EXISTS public.business_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  schedule jsonb NOT NULL DEFAULT '[
    {"day":1,"key":"seg","label":"Segunda-feira","enabled":true,"start":"09:00","end":"18:00"},
    {"day":2,"key":"ter","label":"Terça-feira","enabled":true,"start":"09:00","end":"18:00"},
    {"day":3,"key":"qua","label":"Quarta-feira","enabled":true,"start":"09:00","end":"18:00"},
    {"day":4,"key":"qui","label":"Quinta-feira","enabled":true,"start":"09:00","end":"18:00"},
    {"day":5,"key":"sex","label":"Sexta-feira","enabled":true,"start":"09:00","end":"18:00"},
    {"day":6,"key":"sab","label":"Sábado","enabled":false,"start":"09:00","end":"13:00"},
    {"day":0,"key":"dom","label":"Domingo","enabled":false,"start":"09:00","end":"13:00"}
  ]'::jsonb,
  out_of_hours_message text NOT NULL DEFAULT 'Olá! Nosso atendimento humano funciona em horário comercial. Nossa IA já está analisando sua mensagem para te ajudar agora mesmo.',
  ai_handles_out_of_hours boolean NOT NULL DEFAULT true,
  holidays jsonb NOT NULL DEFAULT '[]'::jsonb,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_business_hours_updated_at ON public.business_hours;
CREATE TRIGGER trg_business_hours_updated_at
  BEFORE UPDATE ON public.business_hours
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_updated_at();

ALTER TABLE public.business_hours ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS business_hours_select ON public.business_hours;
CREATE POLICY business_hours_select ON public.business_hours
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id));

DROP POLICY IF EXISTS business_hours_ins ON public.business_hours;
CREATE POLICY business_hours_ins ON public.business_hours
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]));

DROP POLICY IF EXISTS business_hours_upd ON public.business_hours;
CREATE POLICY business_hours_upd ON public.business_hours
  FOR UPDATE TO authenticated
  USING (public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]))
  WITH CHECK (public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]));

DROP POLICY IF EXISTS business_hours_del ON public.business_hours;
CREATE POLICY business_hours_del ON public.business_hours
  FOR DELETE TO authenticated
  USING (public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]));

DROP POLICY IF EXISTS business_hours_plano_ins ON public.business_hours;
CREATE POLICY business_hours_plano_ins ON public.business_hours
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.page_liberada(tenant_id, 'horarios'));

DROP POLICY IF EXISTS business_hours_plano_upd ON public.business_hours;
CREATE POLICY business_hours_plano_upd ON public.business_hours
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (public.page_liberada(tenant_id, 'horarios'))
  WITH CHECK (public.page_liberada(tenant_id, 'horarios'));

DROP POLICY IF EXISTS business_hours_plano_del ON public.business_hours;
CREATE POLICY business_hours_plano_del ON public.business_hours
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (public.page_liberada(tenant_id, 'horarios'));

-- 2) public.automation_flows
CREATE TABLE IF NOT EXISTS public.automation_flows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nome text NOT NULL,
  descricao text,
  gatilho text NOT NULL DEFAULT 'mensagem_recebida',
  ativo boolean NOT NULL DEFAULT false,
  definicao jsonb NOT NULL DEFAULT '{"nodes":[],"edges":[]}'::jsonb,
  execucoes_total integer NOT NULL DEFAULT 0,
  ultima_execucao_em timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_automation_flows_tenant_criado
  ON public.automation_flows(tenant_id, criado_em DESC);

DROP TRIGGER IF EXISTS trg_automation_flows_updated_at ON public.automation_flows;
CREATE TRIGGER trg_automation_flows_updated_at
  BEFORE UPDATE ON public.automation_flows
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_updated_at();

ALTER TABLE public.automation_flows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS automation_flows_select ON public.automation_flows;
CREATE POLICY automation_flows_select ON public.automation_flows
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id));

DROP POLICY IF EXISTS automation_flows_ins ON public.automation_flows;
CREATE POLICY automation_flows_ins ON public.automation_flows
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]));

DROP POLICY IF EXISTS automation_flows_upd ON public.automation_flows;
CREATE POLICY automation_flows_upd ON public.automation_flows
  FOR UPDATE TO authenticated
  USING (public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]))
  WITH CHECK (public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]));

DROP POLICY IF EXISTS automation_flows_del ON public.automation_flows;
CREATE POLICY automation_flows_del ON public.automation_flows
  FOR DELETE TO authenticated
  USING (public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]));

DROP POLICY IF EXISTS automation_flows_plano_ins ON public.automation_flows;
CREATE POLICY automation_flows_plano_ins ON public.automation_flows
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.page_liberada(tenant_id, 'fluxos'));

DROP POLICY IF EXISTS automation_flows_plano_upd ON public.automation_flows;
CREATE POLICY automation_flows_plano_upd ON public.automation_flows
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (public.page_liberada(tenant_id, 'fluxos'))
  WITH CHECK (public.page_liberada(tenant_id, 'fluxos'));

DROP POLICY IF EXISTS automation_flows_plano_del ON public.automation_flows;
CREATE POLICY automation_flows_plano_del ON public.automation_flows
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (public.page_liberada(tenant_id, 'fluxos'));

-- 3) Extend public.activities (preserving legacy organization_id columns)
ALTER TABLE public.activities
  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS due_at timestamptz,
  ADD COLUMN IF NOT EXISTS completed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz;

UPDATE public.activities a
SET tenant_id = t.id
FROM public.tenants t
WHERE a.tenant_id IS NULL
  AND t.organization_id = a.organization_id;

CREATE OR REPLACE FUNCTION public.sync_activity_tenant_org()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF new.tenant_id IS NOT NULL AND new.organization_id IS NULL THEN
    SELECT organization_id INTO new.organization_id
    FROM public.tenants
    WHERE id = new.tenant_id
    LIMIT 1;
  ELSIF new.organization_id IS NOT NULL AND new.tenant_id IS NULL THEN
    SELECT id INTO new.tenant_id
    FROM public.tenants
    WHERE organization_id = new.organization_id
    LIMIT 1;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF new.completed AND new.completed_at IS NULL THEN
      new.completed_at := now();
    ELSIF NOT new.completed THEN
      new.completed_at := NULL;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF new.completed AND NOT coalesce(old.completed, false) AND new.completed_at IS NULL THEN
      new.completed_at := now();
    ELSIF NOT new.completed AND coalesce(old.completed, false) THEN
      new.completed_at := NULL;
    END IF;
  END IF;

  RETURN new;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_activity_tenant_org() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS trg_sync_activity_tenant_org ON public.activities;
CREATE TRIGGER trg_sync_activity_tenant_org
  BEFORE INSERT OR UPDATE ON public.activities
  FOR EACH ROW EXECUTE FUNCTION public.sync_activity_tenant_org();

CREATE INDEX IF NOT EXISTS idx_activities_tenant_created
  ON public.activities(tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_activities_contact
  ON public.activities(contact_id);

DROP POLICY IF EXISTS activities_select_active_member ON public.activities;
DROP POLICY IF EXISTS activities_insert_active_member ON public.activities;
DROP POLICY IF EXISTS activities_select ON public.activities;
DROP POLICY IF EXISTS activities_insert ON public.activities;
DROP POLICY IF EXISTS activities_update ON public.activities;
DROP POLICY IF EXISTS activities_delete ON public.activities;

CREATE POLICY activities_select ON public.activities
  FOR SELECT TO authenticated
  USING (
    (tenant_id IS NOT NULL AND public.is_member(tenant_id))
    OR public.is_org_member(organization_id)
  );

CREATE POLICY activities_insert ON public.activities
  FOR INSERT TO authenticated
  WITH CHECK (
    (tenant_id IS NOT NULL AND public.is_member(tenant_id))
    OR public.is_org_member(organization_id)
  );

CREATE POLICY activities_update ON public.activities
  FOR UPDATE TO authenticated
  USING (
    (tenant_id IS NOT NULL AND public.is_member(tenant_id))
    OR public.is_org_member(organization_id)
  )
  WITH CHECK (
    (tenant_id IS NOT NULL AND public.is_member(tenant_id))
    OR public.is_org_member(organization_id)
  );

CREATE POLICY activities_delete ON public.activities
  FOR DELETE TO authenticated
  USING (
    (tenant_id IS NOT NULL AND public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role]))
    OR public.is_org_member(organization_id)
  );

DROP POLICY IF EXISTS activities_plano_ins ON public.activities;
DROP POLICY IF EXISTS activities_plano_upd ON public.activities;
DROP POLICY IF EXISTS activities_plano_del ON public.activities;

CREATE POLICY activities_plano_ins ON public.activities
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    CASE
      WHEN tenant_id IS NOT NULL THEN public.page_liberada(tenant_id, 'activities')
      ELSE public.org_page_liberada(organization_id, 'activities')
    END
  );

CREATE POLICY activities_plano_upd ON public.activities
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    CASE
      WHEN tenant_id IS NOT NULL THEN public.page_liberada(tenant_id, 'activities')
      ELSE public.org_page_liberada(organization_id, 'activities')
    END
  )
  WITH CHECK (
    CASE
      WHEN tenant_id IS NOT NULL THEN public.page_liberada(tenant_id, 'activities')
      ELSE public.org_page_liberada(organization_id, 'activities')
    END
  );

CREATE POLICY activities_plano_del ON public.activities
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (
    CASE
      WHEN tenant_id IS NOT NULL THEN public.page_liberada(tenant_id, 'activities')
      ELSE public.org_page_liberada(organization_id, 'activities')
    END
  );

-- 4) public.audit_logs + automatic triggers (append-only)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email text,
  acao text NOT NULL,
  tabela text NOT NULL,
  registro_id text,
  detalhes jsonb NOT NULL DEFAULT '{}'::jsonb,
  criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_criado
  ON public.audit_logs(tenant_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_tabela
  ON public.audit_logs(tenant_id, tabela);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_user
  ON public.audit_logs(tenant_id, user_id);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS audit_logs_select ON public.audit_logs;
CREATE POLICY audit_logs_select ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id));

REVOKE INSERT, UPDATE, DELETE ON TABLE public.audit_logs FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.fn_audit_log_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row jsonb;
  v_old jsonb;
  v_tenant_id uuid;
  v_registro_id text;
  v_uid uuid;
  v_email text;
  v_detalhes jsonb := '{}'::jsonb;
  v_secret_keys text[] := ARRAY[
    'token','secret','api_key','apikey','password','senha',
    'access_token','refresh_token','webhook_secret','hmac_secret'
  ];
  v_k text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_row := to_jsonb(OLD);
    v_old := NULL;
  ELSIF TG_OP = 'UPDATE' THEN
    v_row := to_jsonb(NEW);
    v_old := to_jsonb(OLD);
  ELSE
    v_row := to_jsonb(NEW);
    v_old := NULL;
  END IF;

  BEGIN
    v_tenant_id := NULLIF(v_row ->> 'tenant_id', '')::uuid;
  EXCEPTION WHEN OTHERS THEN
    v_tenant_id := NULL;
  END;

  IF v_tenant_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- Skip if tenant is being cascade-deleted
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = v_tenant_id) THEN
    RETURN OLD;
  END IF;

  v_registro_id := COALESCE(v_row ->> 'id', v_row ->> 'user_id');

  v_uid := auth.uid();
  IF v_uid IS NOT NULL THEN
    SELECT email INTO v_email FROM public.profiles WHERE id = v_uid LIMIT 1;
  END IF;
  IF v_email IS NULL THEN
    v_email := NULLIF(auth.jwt() ->> 'email', '');
  END IF;

  -- Build sanitized snapshot
  FOR v_k IN SELECT key FROM jsonb_object_keys(v_row) AS key LOOP
    IF lower(v_k) = ANY(v_secret_keys) THEN
      CONTINUE;
    END IF;
    IF TG_OP = 'UPDATE' THEN
      IF v_row -> v_k IS DISTINCT FROM v_old -> v_k THEN
        v_detalhes := v_detalhes || jsonb_build_object(
          v_k, jsonb_build_object('de', v_old -> v_k, 'para', v_row -> v_k)
        );
      END IF;
    ELSE
      v_detalhes := v_detalhes || jsonb_build_object(v_k, v_row -> v_k);
    END IF;
  END LOOP;

  -- Ignore no-op updates
  IF TG_OP = 'UPDATE' AND v_detalhes = '{}'::jsonb THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.audit_logs (tenant_id, user_id, user_email, acao, tabela, registro_id, detalhes)
  VALUES (v_tenant_id, v_uid, v_email, TG_OP, TG_TABLE_NAME, v_registro_id, v_detalhes);

  RETURN COALESCE(NEW, OLD);
EXCEPTION WHEN OTHERS THEN
  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.fn_audit_log_trigger() FROM public, anon, authenticated;

DO $$
DECLARE
  v_tbl text;
  v_tables text[] := ARRAY[
    'contacts',
    'pipeline_stages',
    'products',
    'appointments',
    'tenant_members',
    'automation_flows',
    'business_hours',
    'ai_agents'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', 'trg_audit_' || v_tbl, v_tbl);
    EXECUTE format(
      'CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.fn_audit_log_trigger()',
      'trg_audit_' || v_tbl, v_tbl
    );
  END LOOP;
END $$;

-- 5) public.list_tenant_members RPC
CREATE OR REPLACE FUNCTION public.list_tenant_members(p_tenant uuid)
RETURNS TABLE (
  user_id uuid,
  role member_role,
  criado_em timestamptz,
  nome text,
  email text,
  avatar_url text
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
    p.avatar_url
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

-- 6) public.tenant_members RLS updates (owner + admin manage, admin cannot touch/promote owner)
DROP POLICY IF EXISTS members_insert ON public.tenant_members;
CREATE POLICY members_insert ON public.tenant_members
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(tenant_id, ARRAY['owner'::member_role])
    OR (public.has_role(tenant_id, ARRAY['admin'::member_role]) AND role <> 'owner'::member_role)
  );

DROP POLICY IF EXISTS members_update ON public.tenant_members;
CREATE POLICY members_update ON public.tenant_members
  FOR UPDATE TO authenticated
  USING (
    public.has_role(tenant_id, ARRAY['owner'::member_role])
    OR (public.has_role(tenant_id, ARRAY['admin'::member_role]) AND role <> 'owner'::member_role)
  )
  WITH CHECK (
    public.has_role(tenant_id, ARRAY['owner'::member_role])
    OR (public.has_role(tenant_id, ARRAY['admin'::member_role]) AND role <> 'owner'::member_role)
  );

DROP POLICY IF EXISTS members_delete ON public.tenant_members;
CREATE POLICY members_delete ON public.tenant_members
  FOR DELETE TO authenticated
  USING (
    public.has_role(tenant_id, ARRAY['owner'::member_role])
    OR (public.has_role(tenant_id, ARRAY['admin'::member_role]) AND role <> 'owner'::member_role)
  );

DROP POLICY IF EXISTS tenant_members_plano_ins ON public.tenant_members;
CREATE POLICY tenant_members_plano_ins ON public.tenant_members
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.page_liberada(tenant_id, 'equipe'));

DROP POLICY IF EXISTS tenant_members_plano_upd ON public.tenant_members;
CREATE POLICY tenant_members_plano_upd ON public.tenant_members
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (public.page_liberada(tenant_id, 'equipe'))
  WITH CHECK (public.page_liberada(tenant_id, 'equipe'));

DROP POLICY IF EXISTS tenant_members_plano_del ON public.tenant_members;
CREATE POLICY tenant_members_plano_del ON public.tenant_members
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (public.page_liberada(tenant_id, 'equipe'));
