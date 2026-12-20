-- Rollback for 202612200001_email_verification_codes.sql
DROP FUNCTION IF EXISTS public.find_unconfirmed_auth_user_by_email(text);
DROP TABLE IF EXISTS public.email_verification_codes;
