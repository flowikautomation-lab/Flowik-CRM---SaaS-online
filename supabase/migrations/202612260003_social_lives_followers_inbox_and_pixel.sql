-- Migration: Social lives/followers/inbox AI rules, multi-channel named Inbox,
-- birthday reminders in Lembretes, and automatic Meta Pixel metadata on Offers.
-- Strict multi-tenant isolation preserved (existing FORCE RLS policies apply).

-- 1) Expand public.social_automation_rules tipo check constraint & add link/split/AI columns
ALTER TABLE public.social_automation_rules
  DROP CONSTRAINT IF EXISTS social_automation_rules_tipo_check;

ALTER TABLE public.social_automation_rules
  ADD CONSTRAINT social_automation_rules_tipo_check CHECK (
    tipo IN (
      'comment_to_dm',
      'comment_auto_reply',
      'live_keyword_dm',
      'new_follower_dm',
      'social_inbox_ai',
      'birthday_reminder'
    )
  );

ALTER TABLE public.social_automation_rules
  ADD COLUMN IF NOT EXISTS link_url text,
  ADD COLUMN IF NOT EXISTS link_label text,
  ADD COLUMN IF NOT EXISTS mensagens_picadas boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS usar_ia boolean NOT NULL DEFAULT true;

-- 2) Multi-channel named messages in public.messages
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS canal text,
  ADD COLUMN IF NOT EXISTS origem_evento text;

CREATE INDEX IF NOT EXISTS idx_messages_tenant_canal
  ON public.messages(tenant_id, canal)
  WHERE canal IS NOT NULL;

-- 3) Expand public.reminders tipo check constraint to include 'aniversario'
ALTER TABLE public.reminders
  DROP CONSTRAINT IF EXISTS reminders_tipo_check;

ALTER TABLE public.reminders
  ADD CONSTRAINT reminders_tipo_check CHECK (
    tipo IN (
      'reuniao',
      'remarcacao',
      'cancelamento',
      'followup',
      'aniversario',
      'geral'
    )
  );

-- 4) Meta Pixel auto-configuration metadata on public.offers
ALTER TABLE public.offers
  ADD COLUMN IF NOT EXISTS meta_pixel_id text,
  ADD COLUMN IF NOT EXISTS meta_pixel_name text;
