-- Migration: Fix trial RLS writes, add Reminders, FollowUp, Business Hours,
-- AI self-identification, Meeting Reminders, and Smart Routing profiles.
-- Never edit previously applied migrations.

-- 1) ROOT CAUSE FIX: Allow trialing tenants in tenant_has_active_subscription.
--    Restrictive *_plano_* policies using page_liberada(tenant_id, slug) still
--    enforce locked pages for trial accounts.
CREATE OR REPLACE FUNCTION public.tenant_has_active_subscription(t uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT public.is_super_admin()
    OR public.tenant_access(t) IN ('pago', 'trial');
$$;

-- 2) Extend public.ai_agents with 24/7 toggle, company hours, AI identity toggle,
--    reminders management toggle, and smart routing attributes.
ALTER TABLE public.ai_agents
  ADD COLUMN IF NOT EXISTS identificar_como_ia boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS atendimento_24h boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS horario_empresa jsonb NOT NULL DEFAULT '[
    {"dia":"Seg","ativo":true,"inicio":"08:00","fim":"18:00"},
    {"dia":"Ter","ativo":true,"inicio":"08:00","fim":"18:00"},
    {"dia":"Qua","ativo":true,"inicio":"08:00","fim":"18:00"},
    {"dia":"Qui","ativo":true,"inicio":"08:00","fim":"18:00"},
    {"dia":"Sex","ativo":true,"inicio":"08:00","fim":"18:00"},
    {"dia":"Sab","ativo":false,"inicio":"09:00","fim":"13:00"},
    {"dia":"Dom","ativo":false,"inicio":"09:00","fim":"13:00"}
  ]'::jsonb,
  ADD COLUMN IF NOT EXISTS gerenciar_lembretes boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS especialidade text,
  ADD COLUMN IF NOT EXISTS palavras_chave_roteamento text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS aceita_relotacao boolean NOT NULL DEFAULT true;

-- 3) Extend public.tenant_members with smart dynamic routing metadata.
ALTER TABLE public.tenant_members
  ADD COLUMN IF NOT EXISTS cargo text,
  ADD COLUMN IF NOT EXISTS especialidade text,
  ADD COLUMN IF NOT EXISTS descricao_atendimento text,
  ADD COLUMN IF NOT EXISTS palavras_chave text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS aceita_relotacao boolean NOT NULL DEFAULT true;

-- Recreate list_tenant_members to expose routing attributes to workspace members.
DROP FUNCTION IF EXISTS public.list_tenant_members(uuid);
CREATE FUNCTION public.list_tenant_members(p_tenant uuid)
RETURNS TABLE (
  user_id uuid,
  role member_role,
  criado_em timestamptz,
  nome text,
  email text,
  avatar_url text,
  allowed_pages text[],
  recebe_leads boolean,
  ativo boolean,
  team_ids uuid[],
  cargo text,
  especialidade text,
  descricao_atendimento text,
  palavras_chave text[],
  aceita_relotacao boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_member(p_tenant) THEN
    RAISE EXCEPTION 'sem_permissao';
  END IF;

  RETURN QUERY
  SELECT
    m.user_id,
    m.role,
    m.criado_em,
    coalesce(nullif(p.nome, ''), nullif(p.full_name, ''), split_part(coalesce(p.email, ''), '@', 1)) AS nome,
    p.email,
    p.avatar_url,
    m.allowed_pages,
    coalesce(m.recebe_leads, true) AS recebe_leads,
    coalesce(m.ativo, true) AS ativo,
    coalesce((
      SELECT array_agg(tm.team_id ORDER BY tm.team_id)
      FROM public.team_members tm
      WHERE tm.tenant_id = p_tenant AND tm.user_id = m.user_id
    ), '{}'::uuid[]) AS team_ids,
    m.cargo,
    m.especialidade,
    m.descricao_atendimento,
    coalesce(m.palavras_chave, '{}'::text[]) AS palavras_chave,
    coalesce(m.aceita_relotacao, true) AS aceita_relotacao
  FROM public.tenant_members m
  LEFT JOIN public.profiles p ON p.id = m.user_id
  WHERE m.tenant_id = p_tenant
  ORDER BY
    CASE m.role
      WHEN 'owner'::member_role THEN 1
      WHEN 'admin'::member_role THEN 2
      ELSE 3
    END,
    m.criado_em ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.list_tenant_members(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.list_tenant_members(uuid) TO authenticated;

-- 4) Reminders (Post-it cards created manually or automatically from meetings/CRM)
CREATE TABLE IF NOT EXISTS public.reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  titulo text NOT NULL,
  conteudo text,
  cor text NOT NULL DEFAULT 'amarelo' CHECK (cor IN ('amarelo', 'azul', 'verde', 'rosa', 'roxo', 'laranja')),
  lembrar_em timestamptz,
  origem text NOT NULL DEFAULT 'manual' CHECK (origem IN ('manual', 'ia', 'sistema')),
  tipo text NOT NULL DEFAULT 'geral' CHECK (tipo IN ('reuniao', 'remarcacao', 'cancelamento', 'followup', 'geral')),
  concluido boolean NOT NULL DEFAULT false,
  criado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reminders_tenant_status ON public.reminders(tenant_id, concluido, lembrar_em);
CREATE INDEX IF NOT EXISTS idx_reminders_appointment ON public.reminders(tenant_id, appointment_id);

ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminders FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS reminders_select ON public.reminders;
CREATE POLICY reminders_select ON public.reminders
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS reminders_insert ON public.reminders;
CREATE POLICY reminders_insert ON public.reminders
  FOR INSERT TO authenticated
  WITH CHECK (
    (public.is_member(tenant_id) AND public.tenant_has_active_subscription(tenant_id))
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS reminders_update ON public.reminders;
CREATE POLICY reminders_update ON public.reminders
  FOR UPDATE TO authenticated
  USING (
    (public.is_member(tenant_id) AND public.tenant_has_active_subscription(tenant_id))
    OR public.is_super_admin()
  )
  WITH CHECK (
    (public.is_member(tenant_id) AND public.tenant_has_active_subscription(tenant_id))
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS reminders_delete ON public.reminders;
CREATE POLICY reminders_delete ON public.reminders
  FOR DELETE TO authenticated
  USING (
    (public.is_member(tenant_id) AND public.tenant_has_active_subscription(tenant_id))
    OR public.is_super_admin()
  );

DROP TRIGGER IF EXISTS reminders_updated_at ON public.reminders;
CREATE TRIGGER reminders_updated_at
  BEFORE UPDATE ON public.reminders
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_updated_at();

-- Automatic reminders when appointments are created, rescheduled, or canceled
CREATE OR REPLACE FUNCTION public.auto_create_appointment_reminder()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_contact_nome text;
  v_origem text;
  v_titulo text;
  v_conteudo text;
  v_cor text;
  v_tipo text;
  v_lembrar timestamptz;
BEGIN
  IF new.contact_id IS NOT NULL THEN
    SELECT nome INTO v_contact_nome
    FROM public.contacts
    WHERE id = new.contact_id AND tenant_id = new.tenant_id
    LIMIT 1;
  END IF;

  v_origem := CASE WHEN new.origem = 'ia' THEN 'ia' ELSE 'sistema' END;

  IF TG_OP = 'INSERT' THEN
    v_tipo := 'reuniao';
    v_cor := 'azul';
    v_titulo := 'Reunião agendada: ' || coalesce(nullif(new.titulo, ''), 'Compromisso');
    v_conteudo := concat_ws(
      E'\n',
      CASE WHEN v_contact_nome IS NOT NULL THEN 'Lead: ' || v_contact_nome ELSE NULL END,
      'Data: ' || to_char(new.inicio AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI'),
      CASE WHEN new.descricao IS NOT NULL AND new.descricao <> '' THEN new.descricao ELSE NULL END
    );
    v_lembrar := new.inicio - interval '1 hour';

    INSERT INTO public.reminders(tenant_id, contact_id, appointment_id, titulo, conteudo, cor, lembrar_em, origem, tipo)
    VALUES (new.tenant_id, new.contact_id, new.id, v_titulo, v_conteudo, v_cor, v_lembrar, v_origem, v_tipo);
    RETURN new;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF new.status = 'cancelado' AND old.status IS DISTINCT FROM 'cancelado' THEN
      v_tipo := 'cancelamento';
      v_cor := 'rosa';
      v_titulo := 'Reunião cancelada: ' || coalesce(nullif(new.titulo, ''), 'Compromisso');
      v_conteudo := concat_ws(
        E'\n',
        CASE WHEN v_contact_nome IS NOT NULL THEN 'Lead: ' || v_contact_nome ELSE NULL END,
        'Horário anterior: ' || to_char(old.inicio AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI'),
        'Sugestão: acione o FollowUp ou deixe a IA remarcar para outro horário.'
      );
      INSERT INTO public.reminders(tenant_id, contact_id, appointment_id, titulo, conteudo, cor, lembrar_em, origem, tipo)
      VALUES (new.tenant_id, new.contact_id, new.id, v_titulo, v_conteudo, v_cor, now(), v_origem, v_tipo);
    ELSIF new.inicio IS DISTINCT FROM old.inicio AND new.status IS DISTINCT FROM 'cancelado' THEN
      v_tipo := 'remarcacao';
      v_cor := 'laranja';
      v_titulo := 'Reunião remarcada: ' || coalesce(nullif(new.titulo, ''), 'Compromisso');
      v_conteudo := concat_ws(
        E'\n',
        CASE WHEN v_contact_nome IS NOT NULL THEN 'Lead: ' || v_contact_nome ELSE NULL END,
        'De: ' || to_char(old.inicio AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI'),
        'Para: ' || to_char(new.inicio AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI')
      );
      INSERT INTO public.reminders(tenant_id, contact_id, appointment_id, titulo, conteudo, cor, lembrar_em, origem, tipo)
      VALUES (new.tenant_id, new.contact_id, new.id, v_titulo, v_conteudo, v_cor, new.inicio - interval '1 hour', v_origem, v_tipo);
    END IF;
    RETURN new;
  END IF;

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS appointments_auto_reminder ON public.appointments;
CREATE TRIGGER appointments_auto_reminder
  AFTER INSERT OR UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.auto_create_appointment_reminder();

-- 5) FollowUp Rules & Queue (multi-tenant AI follow-up automation)
CREATE TABLE IF NOT EXISTS public.follow_up_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nome text NOT NULL,
  ativo boolean NOT NULL DEFAULT true,
  gatilho text NOT NULL DEFAULT 'sem_resposta'
    CHECK (gatilho IN ('sem_resposta', 'esfriou', 'reuniao_desmarcada', 'pos_atendimento')),
  atraso_horas int NOT NULL DEFAULT 24 CHECK (atraso_horas >= 1 AND atraso_horas <= 720),
  temperatura_alvo text NOT NULL DEFAULT 'todos'
    CHECK (temperatura_alvo IN ('frio', 'morno', 'quente', 'todos')),
  mensagem_template text NOT NULL,
  instrucao_ia text,
  usar_ia boolean NOT NULL DEFAULT true,
  horario_inicio text NOT NULL DEFAULT '09:00',
  horario_fim text NOT NULL DEFAULT '18:00',
  dias_semana int[] NOT NULL DEFAULT '{1,2,3,4,5}'::int[],
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_follow_up_rules_tenant ON public.follow_up_rules(tenant_id, ativo);

CREATE TABLE IF NOT EXISTS public.follow_up_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  rule_id uuid REFERENCES public.follow_up_rules(id) ON DELETE SET NULL,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente', 'enviado', 'cancelado', 'falha')),
  mensagem_final text,
  agendado_para timestamptz NOT NULL,
  enviado_em timestamptz,
  tentativas int NOT NULL DEFAULT 0,
  erro text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_follow_up_queue_due ON public.follow_up_queue(tenant_id, status, agendado_para);

ALTER TABLE public.follow_up_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_up_rules FORCE ROW LEVEL SECURITY;
ALTER TABLE public.follow_up_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_up_queue FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS follow_up_rules_select ON public.follow_up_rules;
CREATE POLICY follow_up_rules_select ON public.follow_up_rules
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS follow_up_rules_insert ON public.follow_up_rules;
CREATE POLICY follow_up_rules_insert ON public.follow_up_rules
  FOR INSERT TO authenticated
  WITH CHECK (
    (public.is_member(tenant_id) AND public.tenant_has_active_subscription(tenant_id))
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS follow_up_rules_update ON public.follow_up_rules;
CREATE POLICY follow_up_rules_update ON public.follow_up_rules
  FOR UPDATE TO authenticated
  USING (
    (public.is_member(tenant_id) AND public.tenant_has_active_subscription(tenant_id))
    OR public.is_super_admin()
  )
  WITH CHECK (
    (public.is_member(tenant_id) AND public.tenant_has_active_subscription(tenant_id))
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS follow_up_rules_delete ON public.follow_up_rules;
CREATE POLICY follow_up_rules_delete ON public.follow_up_rules
  FOR DELETE TO authenticated
  USING (
    (public.is_member(tenant_id) AND public.tenant_has_active_subscription(tenant_id))
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS follow_up_queue_select ON public.follow_up_queue;
CREATE POLICY follow_up_queue_select ON public.follow_up_queue
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS follow_up_queue_insert ON public.follow_up_queue;
CREATE POLICY follow_up_queue_insert ON public.follow_up_queue
  FOR INSERT TO authenticated
  WITH CHECK (
    (public.is_member(tenant_id) AND public.tenant_has_active_subscription(tenant_id))
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS follow_up_queue_update ON public.follow_up_queue;
CREATE POLICY follow_up_queue_update ON public.follow_up_queue
  FOR UPDATE TO authenticated
  USING (
    (public.is_member(tenant_id) AND public.tenant_has_active_subscription(tenant_id))
    OR public.is_super_admin()
  )
  WITH CHECK (
    (public.is_member(tenant_id) AND public.tenant_has_active_subscription(tenant_id))
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS follow_up_queue_delete ON public.follow_up_queue;
CREATE POLICY follow_up_queue_delete ON public.follow_up_queue
  FOR DELETE TO authenticated
  USING (
    (public.is_member(tenant_id) AND public.tenant_has_active_subscription(tenant_id))
    OR public.is_super_admin()
  );

DROP TRIGGER IF EXISTS follow_up_rules_updated_at ON public.follow_up_rules;
CREATE TRIGGER follow_up_rules_updated_at
  BEFORE UPDATE ON public.follow_up_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_updated_at();

DROP TRIGGER IF EXISTS follow_up_queue_updated_at ON public.follow_up_queue;
CREATE TRIGGER follow_up_queue_updated_at
  BEFORE UPDATE ON public.follow_up_queue
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_updated_at();

-- 6) Register new pages in public.app_pages
INSERT INTO public.app_pages (slug, nome, trial_liberado, ordem, titulo_bloqueio, descricao, beneficios)
VALUES
  (
    'lembretes',
    'Lembretes',
    true,
    6,
    NULL,
    'Organize lembretes em estilo post-it criados manualmente ou gerados automaticamente pela agenda e pelo agente de IA.',
    jsonb_build_array(
      'Cards post-it coloridos com criação e conclusão em 1 clique',
      'Alertas automáticos de reuniões agendadas, remarcadas ou canceladas',
      'Sincronização em tempo real para toda a equipe do workspace'
    )
  ),
  (
    'followup',
    'FollowUp',
    false,
    10,
    'Follow-up Automático com IA',
    'Recupere leads que esfriaram, pararam de responder ou desmarcaram reuniões com cadências inteligentes enviadas automaticamente no WhatsApp.',
    jsonb_build_array(
      'Regras por gatilho: sem resposta, lead frio, reunião desmarcada e pós-atendimento',
      'Personalização por IA respeitando horário comercial e temperatura do lead',
      'Fila ao vivo com histórico, cancelamento e reenvio manual em 1 clique'
    )
  )
ON CONFLICT (slug) DO UPDATE SET
  nome = EXCLUDED.nome,
  trial_liberado = EXCLUDED.trial_liberado,
  ordem = EXCLUDED.ordem,
  titulo_bloqueio = EXCLUDED.titulo_bloqueio,
  descricao = EXCLUDED.descricao,
  beneficios = EXCLUDED.beneficios;

-- 7) Enable Realtime on reminders and follow_up_queue (safe if already added)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.reminders;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.follow_up_queue;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
