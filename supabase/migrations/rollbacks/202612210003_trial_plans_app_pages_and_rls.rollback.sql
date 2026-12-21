-- Rollback for 202612210003_trial_plans_app_pages_and_rls.sql

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('contacts'), ('messages'), ('pipeline_stages'), ('appointments'),
    ('products'), ('routing_rules'), ('ai_agents'), ('agent_knowledge'),
    ('agent_skills'), ('human_takeover_config'), ('whatsapp_api_configs'),
    ('leads'), ('deals'), ('pipelines'), ('activities')
  ) AS v(tabela) LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.tabela || '_plano_ins', r.tabela);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.tabela || '_plano_upd', r.tabela);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.tabela || '_plano_del', r.tabela);
  END LOOP;
END $$;

DROP TRIGGER IF EXISTS tenants_trial ON public.tenants;
DROP FUNCTION IF EXISTS public.tenant_start_trial();
DROP TRIGGER IF EXISTS trg_sync_subscription_tenant_link ON public.subscriptions;
DROP FUNCTION IF EXISTS public.sync_subscription_tenant_link();

DROP FUNCTION IF EXISTS public.get_access_state(uuid);
DROP FUNCTION IF EXISTS public.org_page_liberada(uuid, text);
DROP FUNCTION IF EXISTS public.page_liberada(uuid, text);
DROP FUNCTION IF EXISTS public.tenant_access(uuid);

DROP TABLE IF EXISTS public.billing_events;
DROP TABLE IF EXISTS public.app_pages;

GRANT INSERT, UPDATE, DELETE ON TABLE public.subscriptions TO authenticated;
ALTER TABLE public.subscriptions NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions
  DROP COLUMN IF EXISTS tenant_id,
  DROP COLUMN IF EXISTS trial_inicio,
  DROP COLUMN IF EXISTS provider,
  DROP COLUMN IF EXISTS provider_customer_id,
  DROP COLUMN IF EXISTS provider_subscription_id;

ALTER TABLE public.plans
  DROP COLUMN IF EXISTS ordem,
  DROP COLUMN IF EXISTS provider_ids;
