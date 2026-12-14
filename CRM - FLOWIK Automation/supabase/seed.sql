-- Seed de Demonstração (Tenant Demo com dados realistas)
-- Para limpar: DELETE FROM public.tenants WHERE slug = 'demo-workspace';

DO $$
DECLARE
  v_tenant_id uuid := 'a0000000-0000-0000-0000-000000000001'::uuid;
  v_stage_novo uuid;
  v_stage_atendimento uuid;
  v_stage_qualificado uuid;
  v_stage_agendado uuid;
  v_stage_ganho uuid;
  v_stage_perdido uuid;
  v_session_id uuid := 'b0000000-0000-0000-0000-000000000001'::uuid;
  
  -- Contatos
  c_lucas uuid;
  c_juliana uuid;
  c_rodrigo uuid;
  c_mariana uuid;
  c_felipe uuid;
  c_camila uuid;
  c_bruno uuid;
  c_amanda uuid;
  c_gabriel uuid;
  c_beatriz uuid;
  c_thiago uuid;
  c_larissa uuid;
  c_marcelo uuid;
  c_fernanda uuid;
  c_andre uuid;
BEGIN
  -- 1. Cria Tenant Demo se não existir
  INSERT INTO public.tenants (id, nome, slug, plano, timezone, ia_ativa, ia_prompt)
  VALUES (
    v_tenant_id,
    'Clínica & Estética Bella Vita',
    'demo-workspace',
    'pro',
    'America/Sao_Paulo',
    true,
    'Você é a Sofia, consultora virtual da Clínica Bella Vita. Seja calorosa, profissional e ágil. Ofereça nossos procedimentos estéticos e tire dúvidas sobre valores e horários disponíveis.'
  )
  ON CONFLICT (id) DO UPDATE SET nome = EXCLUDED.nome;

  -- 2. Recupera estágios criados pelo trigger
  SELECT id INTO v_stage_novo FROM public.pipeline_stages WHERE tenant_id = v_tenant_id AND nome = 'Novo lead';
  SELECT id INTO v_stage_atendimento FROM public.pipeline_stages WHERE tenant_id = v_tenant_id AND nome = 'Em atendimento';
  SELECT id INTO v_stage_qualificado FROM public.pipeline_stages WHERE tenant_id = v_tenant_id AND nome = 'Qualificado';
  SELECT id INTO v_stage_agendado FROM public.pipeline_stages WHERE tenant_id = v_tenant_id AND nome = 'Agendado';
  SELECT id INTO v_stage_ganho FROM public.pipeline_stages WHERE tenant_id = v_tenant_id AND nome = 'Ganho';
  SELECT id INTO v_stage_perdido FROM public.pipeline_stages WHERE tenant_id = v_tenant_id AND nome = 'Perdido';

  -- 3. Sessão do WhatsApp
  INSERT INTO public.whatsapp_sessions (id, tenant_id, session_name, status, numero, nome_perfil)
  VALUES (v_session_id, v_tenant_id, 't_demo_waha', 'WORKING', '5511987654321', 'Bella Vita Atendimento')
  ON CONFLICT (id) DO NOTHING;

  -- 4. Catálogo de Produtos / Procedimentos
  INSERT INTO public.products (tenant_id, nome, descricao, sku, categoria, preco, estoque, ativo)
  VALUES
    (v_tenant_id, 'Limpeza de Pele Profunda', 'Limpeza facial completa com extração, hidratação e fototerapia LED.', 'EST-001', 'Estética Facial', 180.00, 99, true),
    (v_tenant_id, 'Harmonização Facial (1ml)', 'Aplicação de ácido hialurônico para contorno e preenchimento.', 'EST-002', 'Procedimentos Médicos', 1200.00, 20, true),
    (v_tenant_id, 'Botox Área dos Olhos e Testa', 'Aplicação preventiva e corretiva de toxina botulínica de alta durabilidade.', 'EST-003', 'Procedimentos Médicos', 950.00, 15, true),
    (v_tenant_id, 'Drenagem Linfática (Pacote 5x)', 'Sessões de massagem corporal pós-operatória e desintoxicante.', 'EST-004', 'Corporal', 450.00, 50, true),
    (v_tenant_id, 'Peeling Químico Renovador', 'Renovação celular intensa para rejuvenescimento e clareamento de manchas.', 'EST-005', 'Estética Facial', 250.00, 30, true),
    (v_tenant_id, 'Depilação a Laser - Corpo Inteiro', 'Sessão completa de laser diodo indolor para áreas selecionadas.', 'EST-006', 'Depilação', 600.00, 40, true),
    (v_tenant_id, 'Massagem Relaxante com Pedras Quentes', 'Massagem de 60 minutos com óleos essenciais e pedras vulcânicas.', 'EST-007', 'Bem-Estar', 220.00, 80, true),
    (v_tenant_id, 'Bioestimulador de Colágeno', 'Tratamento injetável para firmeza corporal ou facial (Radiesse/Sculptra).', 'EST-008', 'Procedimentos Médicos', 2100.00, 12, true),
    (v_tenant_id, 'Sérum Facial Vitamina C 30ml', 'Home care antioxidante concentrado com efeito iluminador.', 'HC-001', 'Home Care', 140.00, 25, true),
    (v_tenant_id, 'Protetor Solar Toque Seco FPS 70', 'Protetor dermatológico anti-oleosidade para uso diário.', 'HC-002', 'Home Care', 98.00, 60, true),
    (v_tenant_id, 'Consulta de Avaliação Estética', 'Avaliação detalhada com dermatologista e mapeamento facial 3D.', 'CON-001', 'Consultas', 100.00, 100, true),
    (v_tenant_id, 'Lipo Enzimática de Papada', 'Redução de gordura localizada sob o queixo sem cirurgia.', 'EST-009', 'Procedimentos Médicos', 750.00, 18, true)
  ON CONFLICT (tenant_id, sku) DO NOTHING;

  -- 5. Contatos principais
  INSERT INTO public.contacts (tenant_id, session_id, chat_id, telefone, nome, stage_id, tags, valor_estimado, ia_pausada, nao_lidas)
  VALUES (v_tenant_id, v_session_id, '5511991112233@c.us', '5511991112233', 'Juliana Paes', v_stage_agendado, ARRAY['vip', 'botox'], 950.00, false, 0)
  ON CONFLICT (tenant_id, chat_id) DO UPDATE SET nome = EXCLUDED.nome RETURNING id INTO c_juliana;

  INSERT INTO public.contacts (tenant_id, session_id, chat_id, telefone, nome, stage_id, tags, valor_estimado, ia_pausada, nao_lidas)
  VALUES (v_tenant_id, v_session_id, '5511992223344@c.us', '5511992223344', 'Lucas Mendes', v_stage_atendimento, ARRAY['duvida-preco'], 180.00, false, 2)
  ON CONFLICT (tenant_id, chat_id) DO UPDATE SET nome = EXCLUDED.nome RETURNING id INTO c_lucas;

  INSERT INTO public.contacts (tenant_id, session_id, chat_id, telefone, nome, stage_id, tags, valor_estimado, ia_pausada, nao_lidas)
  VALUES (v_tenant_id, v_session_id, '5511993334455@c.us', '5511993334455', 'Mariana Rocha', v_stage_qualificado, ARRAY['harmonizacao', 'alta-intencao'], 1200.00, false, 1)
  ON CONFLICT (tenant_id, chat_id) DO UPDATE SET nome = EXCLUDED.nome RETURNING id INTO c_mariana;

  INSERT INTO public.contacts (tenant_id, session_id, chat_id, telefone, nome, stage_id, tags, valor_estimado, ia_pausada, nao_lidas)
  VALUES (v_tenant_id, v_session_id, '5511994445566@c.us', '5511994445566', 'Rodrigo Silva', v_stage_ganho, ARRAY['cliente-recorrente'], 2100.00, true, 0)
  ON CONFLICT (tenant_id, chat_id) DO UPDATE SET nome = EXCLUDED.nome RETURNING id INTO c_rodrigo;

  INSERT INTO public.contacts (tenant_id, session_id, chat_id, telefone, nome, stage_id, tags, valor_estimado, ia_pausada, nao_lidas)
  VALUES (v_tenant_id, v_session_id, '5511995556677@c.us', '5511995556677', 'Camila Nogueira', v_stage_novo, ARRAY['anuncio-instagram'], 250.00, false, 1)
  ON CONFLICT (tenant_id, chat_id) DO UPDATE SET nome = EXCLUDED.nome RETURNING id INTO c_camila;

  INSERT INTO public.contacts (tenant_id, session_id, chat_id, telefone, nome, stage_id, tags, valor_estimado, ia_pausada, nao_lidas)
  VALUES (v_tenant_id, v_session_id, '5511996667788@c.us', '5511996667788', 'Felipe Santos', v_stage_perdido, ARRAY['achou-caro'], 600.00, true, 0)
  ON CONFLICT (tenant_id, chat_id) DO UPDATE SET nome = EXCLUDED.nome RETURNING id INTO c_felipe;

  -- 6. Mensagens históricas para demonstrar conversas ativas
  -- Conversa Juliana (Agendada via IA)
  INSERT INTO public.messages (tenant_id, contact_id, direcao, remetente, tipo, conteudo, enviada_em, criado_em)
  VALUES
    (v_tenant_id, c_juliana, 'in', 'lead', 'Olá, boa tarde! Gostaria de saber quanto custa a aplicação de Botox.', now() - interval '2 days', now() - interval '2 days'),
    (v_tenant_id, c_juliana, 'out', 'ia', 'Olá Juliana! Seja muito bem-vinda à Bella Vita ✨ Nossa aplicação de toxina botulínica completa está R$ 950,00 com retoque incluso em 15 dias. Deseja agendar sua avaliação?', now() - interval '2 days' + interval '2 minutes', now() - interval '2 days' + interval '2 minutes'),
    (v_tenant_id, c_juliana, 'in', 'lead', 'Perfeito! Tem horário para essa sexta-feira às 15h?', now() - interval '1 day', now() - interval '1 day'),
    (v_tenant_id, c_juliana, 'out', 'ia', 'Temos sim! Já deixei pré-agendado para sexta-feira às 15:00 com a Dra. Paula. Te aguardamos com muito carinho! 💕', now() - interval '1 day' + interval '1 minute', now() - interval '1 day' + interval '1 minute');

  -- Conversa Lucas (Em atendimento pela IA com dúvida)
  INSERT INTO public.messages (tenant_id, contact_id, direcao, remetente, tipo, conteudo, enviada_em, criado_em)
  VALUES
    (v_tenant_id, c_lucas, 'in', 'lead', 'Boa tarde! Vocês fazem limpeza de pele para homem também?', now() - interval '4 hours', now() - interval '4 hours'),
    (v_tenant_id, c_lucas, 'out', 'ia', 'Olá Lucas! Com certeza! Atendemos muitos pacientes homens para limpeza de pele profunda e controle de oleosidade.', now() - interval '4 hours' + interval '1 minute', now() - interval '4 hours' + interval '1 minute'),
    (v_tenant_id, c_lucas, 'in', 'lead', 'Demora quanto tempo a sessão?', now() - interval '10 minutes', now() - interval '10 minutes');

  -- Conversa Rodrigo (Atendimento Humano com IA pausada)
  INSERT INTO public.messages (tenant_id, contact_id, direcao, remetente, tipo, conteudo, enviada_em, criado_em)
  VALUES
    (v_tenant_id, c_rodrigo, 'in', 'lead', 'Oi equipe, o procedimento de bioestimulador ficou excelente! Já posso retomar meus treinos na academia?', now() - interval '1 day', now() - interval '1 day'),
    (v_tenant_id, c_rodrigo, 'out', 'humano', 'Olá Rodrigo! Ficamos felizes que gostou! O recomendado são 48h de repouso para atividades de alto impacto. Amanhã já pode treinar normalmente!', now() - interval '20 hours', now() - interval '20 hours');

  -- 7. Agendamentos
  INSERT INTO public.appointments (tenant_id, contact_id, titulo, descricao, inicio, fim, status, origem)
  VALUES
    (v_tenant_id, c_juliana, 'Aplicação Botox - Juliana Paes', 'Procedimento completo testa e olhos', now() + interval '1 day', now() + interval '1 day 1 hour', 'confirmado', 'ia'),
    (v_tenant_id, c_mariana, 'Avaliação Harmonização - Mariana Rocha', 'Primeira consulta de planejamento', now() + interval '2 days', now() + interval '2 days 45 minutes', 'agendado', 'ia'),
    (v_tenant_id, c_rodrigo, 'Retorno Bioestimulador - Rodrigo Silva', 'Revisão pós 30 dias', now() + interval '5 days', now() + interval '5 days 30 minutes', 'agendado', 'humano')
  ON CONFLICT DO NOTHING;

END $$;
