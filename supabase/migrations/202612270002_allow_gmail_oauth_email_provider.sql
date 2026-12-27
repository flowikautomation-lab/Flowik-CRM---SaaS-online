-- Allow 1-click Google OAuth Gmail connection inside email_domains
ALTER TABLE public.email_domains
  DROP CONSTRAINT IF EXISTS email_domains_provider_check;
ALTER TABLE public.email_domains
  ADD CONSTRAINT email_domains_provider_check
  CHECK (provider = ANY (ARRAY['resend'::text, 'smtp'::text, 'custom_http'::text, 'gmail_oauth'::text]));
