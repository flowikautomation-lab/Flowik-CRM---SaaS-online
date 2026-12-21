-- Rollback for 202612210002_onboarding_profiles_and_ensure_workspace.sql

DROP FUNCTION IF EXISTS public.ensure_workspace(text);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text;
BEGIN
  v_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    new.raw_user_meta_data ->> 'nome',
    split_part(coalesce(new.email, ''), '@', 1)
  );

  INSERT INTO public.profiles (id, full_name, nome, email, avatar_url)
  VALUES (
    new.id,
    v_name,
    v_name,
    coalesce(new.email, ''),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  ON CONFLICT (id) DO UPDATE
    SET full_name = coalesce(excluded.full_name, public.profiles.full_name),
        nome = coalesce(excluded.nome, public.profiles.nome),
        email = coalesce(excluded.email, public.profiles.email),
        avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
        updated_at = timezone('utc', now());
  RETURN new;
END;
$$;

ALTER TABLE public.profiles
  DROP COLUMN IF EXISTS onboarding_passo,
  DROP COLUMN IF EXISTS onboarding_concluido_em;
