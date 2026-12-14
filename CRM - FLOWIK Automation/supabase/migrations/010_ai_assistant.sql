-- ============================================================================
-- Migration 010: OS Intelligence (Assistente Comercial IA Multi-Tenant)
-- + Cota semanal de 1.000 caracteres por usuário + Rate-Limit + Blindagem APIs
-- ============================================================================

-- Garantir função de updated_at compatível com colunas `atualizado_em`
CREATE OR REPLACE FUNCTION public.set_crm_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.atualizado_em = timezone('utc', now());
  RETURN NEW;
END;
$$;

-- 1. Configurações globais da LLM (gerenciadas exclusivamente pelo Super ADM via Edge Function)
CREATE TABLE IF NOT EXISTS public.platform_ai_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
  provider text NOT NULL DEFAULT 'openai' CHECK (provider IN ('openai', 'gemini', 'anthropic', 'openai_compatible')),
  model text NOT NULL DEFAULT 'gpt-4o-mini',
  base_url text,
  api_key_encrypted text NOT NULL,
  api_key_masked text NOT NULL,
  ativo boolean NOT NULL DEFAULT false,
  max_output_tokens int NOT NULL DEFAULT 1500 CHECK (max_output_tokens BETWEEN 256 AND 4096),
  atualizado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  atualizado_em timestamptz NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS platform_ai_settings_updated_at ON public.platform_ai_settings;
CREATE TRIGGER platform_ai_settings_updated_at
  BEFORE UPDATE ON public.platform_ai_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_updated_at();

ALTER TABLE public.platform_ai_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_ai_settings FROM PUBLIC, anon, authenticated;

-- 2. Threads de conversa da OS Intelligence (isoladas por tenant + user_id)
CREATE TABLE IF NOT EXISTS public.ai_chat_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  titulo text NOT NULL DEFAULT 'Nova conversa',
  criado_em timestamptz NOT NULL DEFAULT timezone('utc', now()),
  atualizado_em timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_ai_chat_threads_tenant_user
  ON public.ai_chat_threads(tenant_id, user_id, atualizado_em DESC);

DROP TRIGGER IF EXISTS ai_chat_threads_updated_at ON public.ai_chat_threads;
CREATE TRIGGER ai_chat_threads_updated_at
  BEFORE UPDATE ON public.ai_chat_threads
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_updated_at();

ALTER TABLE public.ai_chat_threads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ai_chat_threads_owner_member" ON public.ai_chat_threads;
CREATE POLICY "ai_chat_threads_owner_member" ON public.ai_chat_threads
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.is_member(tenant_id))
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_member(tenant_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_chat_threads TO authenticated;

-- 3. Mensagens da OS Intelligence
CREATE TABLE IF NOT EXISTS public.ai_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES public.ai_chat_threads(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant', 'tool')),
  conteudo text NOT NULL,
  char_count int NOT NULL DEFAULT 0,
  actions_taken jsonb NOT NULL DEFAULT '[]'::jsonb,
  criado_em timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_ai_chat_messages_thread
  ON public.ai_chat_messages(thread_id, criado_em ASC);

ALTER TABLE public.ai_chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ai_chat_messages_owner_member" ON public.ai_chat_messages;
CREATE POLICY "ai_chat_messages_owner_member" ON public.ai_chat_messages
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.is_member(tenant_id))
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_member(tenant_id));

GRANT SELECT, INSERT, DELETE ON public.ai_chat_messages TO authenticated;

-- 4. Cota semanal de 1.000 caracteres por usuário
CREATE TABLE IF NOT EXISTS public.ai_usage_weekly (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  chars_used int NOT NULL DEFAULT 0 CHECK (chars_used >= 0 AND chars_used <= 1000),
  requests_count int NOT NULL DEFAULT 0 CHECK (requests_count >= 0),
  atualizado_em timestamptz NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (user_id, week_start)
);

ALTER TABLE public.ai_usage_weekly ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ai_usage_weekly_select_own" ON public.ai_usage_weekly;
CREATE POLICY "ai_usage_weekly_select_own" ON public.ai_usage_weekly
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON public.ai_usage_weekly FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.ai_usage_weekly TO authenticated;

-- 5. Rate-limit e lock de concorrência (gerenciado apenas via service_role)
CREATE TABLE IF NOT EXISTS public.ai_rate_limits (
  scope_key text PRIMARY KEY,
  minute_window timestamptz NOT NULL DEFAULT timezone('utc', now()),
  minute_count int NOT NULL DEFAULT 0,
  hour_window timestamptz NOT NULL DEFAULT timezone('utc', now()),
  hour_count int NOT NULL DEFAULT 0,
  in_flight_until timestamptz,
  atualizado_em timestamptz NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.ai_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_rate_limits FROM PUBLIC, anon, authenticated;

-- 6. Blindagem de tokens em public.whatsapp_api_configs
ALTER TABLE public.whatsapp_api_configs
  ADD COLUMN IF NOT EXISTS token_masked text NOT NULL DEFAULT '••••',
  ADD COLUMN IF NOT EXISTS client_token_masked text NOT NULL DEFAULT '';

UPDATE public.whatsapp_api_configs
SET
  token_masked = CASE
    WHEN length(COALESCE(token, '')) >= 8 THEN '••••' || right(token, 4)
    ELSE '••••'
  END,
  client_token_masked = CASE
    WHEN COALESCE(client_token, '') = '' THEN ''
    WHEN length(client_token) >= 8 THEN '••••' || right(client_token, 4)
    ELSE '••••'
  END
WHERE token_masked = '••••';

REVOKE ALL ON public.whatsapp_api_configs FROM anon, authenticated;

-- 7. RPCs atômicas de cota semanal e rate-limit
CREATE OR REPLACE FUNCTION public.get_ai_weekly_usage()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_week_start date := date_trunc('week', now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_resets_at timestamptz := ((v_week_start + interval '7 days')::timestamp AT TIME ZONE 'America/Sao_Paulo');
  v_chars int := 0;
  v_reqs int := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Não autenticado';
  END IF;

  SELECT COALESCE(chars_used, 0), COALESCE(requests_count, 0)
  INTO v_chars, v_reqs
  FROM public.ai_usage_weekly
  WHERE user_id = v_uid AND week_start = v_week_start;

  v_chars := COALESCE(v_chars, 0);
  v_reqs := COALESCE(v_reqs, 0);

  RETURN jsonb_build_object(
    'chars_used', v_chars,
    'chars_limit', 1000,
    'chars_remaining', GREATEST(0, 1000 - v_chars),
    'requests_count', v_reqs,
    'week_start', v_week_start,
    'resets_at', v_resets_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_ai_weekly_usage() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_ai_weekly_usage() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.consume_ai_weekly_quota(p_user_id uuid, p_chars int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_week_start date := date_trunc('week', now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_resets_at timestamptz := ((v_week_start + interval '7 days')::timestamp AT TIME ZONE 'America/Sao_Paulo');
  v_current_chars int := 0;
  v_current_reqs int := 0;
BEGIN
  IF p_user_id IS NULL OR p_chars IS NULL OR p_chars <= 0 THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'error', 'Quantidade de caracteres inválida',
      'chars_used', 0,
      'chars_limit', 1000,
      'chars_remaining', 1000,
      'requests_count', 0,
      'week_start', v_week_start,
      'resets_at', v_resets_at
    );
  END IF;

  INSERT INTO public.ai_usage_weekly (user_id, week_start, chars_used, requests_count)
  VALUES (p_user_id, v_week_start, 0, 0)
  ON CONFLICT (user_id, week_start) DO NOTHING;

  SELECT chars_used, requests_count
  INTO v_current_chars, v_current_reqs
  FROM public.ai_usage_weekly
  WHERE user_id = p_user_id AND week_start = v_week_start
  FOR UPDATE;

  IF p_chars > 1000 OR (v_current_chars + p_chars) > 1000 THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'chars_used', v_current_chars,
      'chars_limit', 1000,
      'chars_remaining', GREATEST(0, 1000 - v_current_chars),
      'requests_count', v_current_reqs,
      'week_start', v_week_start,
      'resets_at', v_resets_at
    );
  END IF;

  UPDATE public.ai_usage_weekly
  SET
    chars_used = v_current_chars + p_chars,
    requests_count = v_current_reqs + 1,
    atualizado_em = timezone('utc', now())
  WHERE user_id = p_user_id AND week_start = v_week_start;

  RETURN jsonb_build_object(
    'allowed', true,
    'chars_used', v_current_chars + p_chars,
    'chars_limit', 1000,
    'chars_remaining', GREATEST(0, 1000 - (v_current_chars + p_chars)),
    'requests_count', v_current_reqs + 1,
    'week_start', v_week_start,
    'resets_at', v_resets_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.consume_ai_weekly_quota(uuid, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ai_weekly_quota(uuid, int) TO service_role;

CREATE OR REPLACE FUNCTION public.refund_ai_weekly_quota(p_user_id uuid, p_chars int)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_week_start date := date_trunc('week', now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF p_user_id IS NULL OR p_chars IS NULL OR p_chars <= 0 THEN
    RETURN;
  END IF;

  UPDATE public.ai_usage_weekly
  SET
    chars_used = GREATEST(0, chars_used - p_chars),
    requests_count = GREATEST(0, requests_count - 1),
    atualizado_em = timezone('utc', now())
  WHERE user_id = p_user_id AND week_start = v_week_start;
END;
$$;

REVOKE ALL ON FUNCTION public.refund_ai_weekly_quota(uuid, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_ai_weekly_quota(uuid, int) TO service_role;

CREATE OR REPLACE FUNCTION public.acquire_ai_rate_limit(p_user_id uuid, p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := timezone('utc', now());
  v_user_key text := 'user:' || p_user_id::text;
  v_tenant_key text := 'tenant:' || p_tenant_id::text;
  v_user public.ai_rate_limits%ROWTYPE;
  v_tenant public.ai_rate_limits%ROWTYPE;
  v_u_min_win timestamptz;
  v_u_min_cnt int;
  v_u_hr_win timestamptz;
  v_u_hr_cnt int;
  v_t_min_win timestamptz;
  v_t_min_cnt int;
BEGIN
  INSERT INTO public.ai_rate_limits (scope_key, minute_window, minute_count, hour_window, hour_count)
  VALUES
    (v_tenant_key, v_now, 0, v_now, 0),
    (v_user_key, v_now, 0, v_now, 0)
  ON CONFLICT (scope_key) DO NOTHING;

  -- Lock determinístico (ordem alfabética: 'tenant:...' antes de 'user:...')
  SELECT * INTO v_tenant FROM public.ai_rate_limits WHERE scope_key = v_tenant_key FOR UPDATE;
  SELECT * INTO v_user FROM public.ai_rate_limits WHERE scope_key = v_user_key FOR UPDATE;

  IF v_user.in_flight_until IS NOT NULL AND v_user.in_flight_until > v_now THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'concurrent',
      'retry_after_seconds', GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_user.in_flight_until - v_now)))::int)
    );
  END IF;

  IF (v_now - v_user.minute_window) >= interval '1 minute' THEN
    v_u_min_win := v_now;
    v_u_min_cnt := 0;
  ELSE
    v_u_min_win := v_user.minute_window;
    v_u_min_cnt := v_user.minute_count;
  END IF;

  IF v_u_min_cnt >= 6 THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'user_minute',
      'retry_after_seconds', GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((v_u_min_win + interval '1 minute') - v_now)))::int)
    );
  END IF;

  IF (v_now - v_user.hour_window) >= interval '1 hour' THEN
    v_u_hr_win := v_now;
    v_u_hr_cnt := 0;
  ELSE
    v_u_hr_win := v_user.hour_window;
    v_u_hr_cnt := v_user.hour_count;
  END IF;

  IF v_u_hr_cnt >= 20 THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'user_hour',
      'retry_after_seconds', GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((v_u_hr_win + interval '1 hour') - v_now)))::int)
    );
  END IF;

  IF (v_now - v_tenant.minute_window) >= interval '1 minute' THEN
    v_t_min_win := v_now;
    v_t_min_cnt := 0;
  ELSE
    v_t_min_win := v_tenant.minute_window;
    v_t_min_cnt := v_tenant.minute_count;
  END IF;

  IF v_t_min_cnt >= 25 THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'tenant_minute',
      'retry_after_seconds', GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((v_t_min_win + interval '1 minute') - v_now)))::int)
    );
  END IF;

  UPDATE public.ai_rate_limits
  SET
    minute_window = v_u_min_win,
    minute_count = v_u_min_cnt + 1,
    hour_window = v_u_hr_win,
    hour_count = v_u_hr_cnt + 1,
    in_flight_until = v_now + interval '30 seconds',
    atualizado_em = v_now
  WHERE scope_key = v_user_key;

  UPDATE public.ai_rate_limits
  SET
    minute_window = v_t_min_win,
    minute_count = v_t_min_cnt + 1,
    atualizado_em = v_now
  WHERE scope_key = v_tenant_key;

  RETURN jsonb_build_object('allowed', true);
END;
$$;

REVOKE ALL ON FUNCTION public.acquire_ai_rate_limit(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acquire_ai_rate_limit(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.release_ai_in_flight(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_user_id IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.ai_rate_limits
  SET
    in_flight_until = NULL,
    atualizado_em = timezone('utc', now())
  WHERE scope_key = 'user:' || p_user_id::text;
END;
$$;

REVOKE ALL ON FUNCTION public.release_ai_in_flight(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_ai_in_flight(uuid) TO service_role;
