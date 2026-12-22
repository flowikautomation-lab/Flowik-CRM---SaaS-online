-- 202612220006_expand_channel_integrations_check.sql
-- Libera todos os canais suportados pelo catálogo do CRM (Google Calendar, Google Sheets, Notion, Webhooks, Telegram, etc.)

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
        'google_calendar'::text,
        'google_sheets'::text,
        'notion'::text,
        'webhooks'::text,
        'telegram'::text,
        'olx'::text,
        'webmotors'::text
      ]
    )
  );
