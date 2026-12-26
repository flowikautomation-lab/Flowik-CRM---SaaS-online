-- Migration: Add 'meta_ads' channel to public.channel_integrations CHECK constraint
-- Supports 1-click Meta Ads OAuth connection and real-time Marketing API insights on /crm/ofertas.

ALTER TABLE public.channel_integrations
  DROP CONSTRAINT IF EXISTS channel_integrations_channel_check;

ALTER TABLE public.channel_integrations
  ADD CONSTRAINT channel_integrations_channel_check CHECK (
    channel = ANY (
      ARRAY[
        'whatsapp_waha'::text,
        'whatsapp_meta'::text,
        'instagram_direct'::text,
        'facebook_messenger'::text,
        'meta_ads'::text,
        'google_calendar'::text,
        'google_sheets'::text,
        'google_business'::text,
        'custom_email'::text,
        'notion'::text,
        'webhooks'::text,
        'telegram'::text,
        'olx'::text,
        'webmotors'::text
      ]
    )
  );
