-- Migration: Multi-tenant Meta Ads catalog, audience enrichment, creative metadata,
-- landing-page meta tags, and Realtime publication for /crm/ofertas neural funnel.

CREATE TABLE IF NOT EXISTS public.meta_ads_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  ad_account_id text NOT NULL,
  campaign_id text NOT NULL,
  campaign_name text NOT NULL,
  campaign_objective text,
  campaign_status text,
  adset_id text NOT NULL,
  adset_name text NOT NULL,
  adset_status text,
  ad_id text NOT NULL,
  ad_name text NOT NULL,
  ad_status text NOT NULL DEFAULT 'ACTIVE',
  creative_id text,
  creative_title text,
  creative_body text,
  creative_description text,
  creative_cta text,
  creative_thumbnail_url text,
  destination_url text,
  url_tags text,
  utm_params jsonb NOT NULL DEFAULT '{}'::jsonb,
  page_meta_tags jsonb NOT NULL DEFAULT '{}'::jsonb,
  targeting jsonb NOT NULL DEFAULT '{}'::jsonb,
  insights jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_synced_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, ad_id)
);

CREATE INDEX IF NOT EXISTS idx_meta_ads_catalog_tenant_status
  ON public.meta_ads_catalog(tenant_id, ad_status);
CREATE INDEX IF NOT EXISTS idx_meta_ads_catalog_tenant_campaign
  ON public.meta_ads_catalog(tenant_id, campaign_id);
CREATE INDEX IF NOT EXISTS idx_meta_ads_catalog_tenant_account
  ON public.meta_ads_catalog(tenant_id, ad_account_id);

ALTER TABLE public.meta_ads_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meta_ads_catalog FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS meta_ads_catalog_select ON public.meta_ads_catalog;
CREATE POLICY meta_ads_catalog_select ON public.meta_ads_catalog
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS meta_ads_catalog_insert ON public.meta_ads_catalog;
CREATE POLICY meta_ads_catalog_insert ON public.meta_ads_catalog
  FOR INSERT TO authenticated
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS meta_ads_catalog_update ON public.meta_ads_catalog;
CREATE POLICY meta_ads_catalog_update ON public.meta_ads_catalog
  FOR UPDATE TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin())
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS meta_ads_catalog_delete ON public.meta_ads_catalog;
CREATE POLICY meta_ads_catalog_delete ON public.meta_ads_catalog
  FOR DELETE TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.meta_ads_catalog;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;
