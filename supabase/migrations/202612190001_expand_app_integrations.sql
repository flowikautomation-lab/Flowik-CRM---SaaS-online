-- Additive migration: expand allowed app keys on public.channel_integrations
-- Preserves all existing rows and tables; adds support for Google Calendar,
-- Google Sheets, Notion, Webhooks, and Telegram alongside WhatsApp, Instagram,
-- Facebook Messenger, OLX, and Webmotors.

ALTER TABLE public.channel_integrations
  DROP CONSTRAINT IF EXISTS channel_integrations_channel_check;

ALTER TABLE public.channel_integrations
  ADD CONSTRAINT channel_integrations_channel_check CHECK (
    channel IN (
      'whatsapp_waha',
      'whatsapp_meta',
      'instagram_direct',
      'facebook_messenger',
      'google_calendar',
      'google_sheets',
      'notion',
      'webhooks',
      'telegram',
      'olx',
      'webmotors'
    )
  );
