create function public.create_tenant(p_nome text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'nao_autenticado'; end if;
  if not public.is_super_admin()
     and exists (select 1 from public.tenant_members where user_id = auth.uid()) then
    raise exception 'sem_permissao';
  end if;
  insert into public.tenants(nome, slug)
  values (p_nome, lower(regexp_replace(p_nome,'[^a-zA-Z0-9]+','-','g'))||'-'||substr(gen_random_uuid()::text,1,6))
  returning id into v;
  insert into public.tenant_members(tenant_id, user_id, role) values (v, auth.uid(), 'owner');
  return v;
end $$;

create function public.dashboard_metrics(p_tenant uuid, p_dias int default 7)
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'conversas_hoje', (select count(distinct contact_id) from messages
        where tenant_id = p_tenant and criado_em >= date_trunc('day', now())),
    'leads_novos', (select count(*) from contacts
        where tenant_id = p_tenant and criado_em >= now() - make_interval(days => p_dias)),
    'nao_lidas', (select coalesce(sum(nao_lidas),0) from contacts where tenant_id = p_tenant),
    'ia_pausada', (select count(*) from contacts where tenant_id = p_tenant and ia_pausada),
    'agendamentos_proximos', (select count(*) from appointments
        where tenant_id = p_tenant and inicio >= now() and status in ('agendado','confirmado')),
    'msgs_ia', (select count(*) from messages
        where tenant_id = p_tenant and remetente = 'ia'
          and criado_em >= now() - make_interval(days => p_dias)),
    'funil', (select coalesce(jsonb_agg(jsonb_build_object(
        'stage_id', s.id, 'nome', s.nome, 'cor', s.cor,
        'total', (select count(*) from contacts c where c.stage_id = s.id)) order by s.ordem), '[]'::jsonb)
        from pipeline_stages s where s.tenant_id = p_tenant),
    'mensagens_por_dia', (select coalesce(jsonb_agg(to_jsonb(x) order by x.dia), '[]'::jsonb) from (
        select date_trunc('day', criado_em)::date as dia,
               count(*) filter (where direcao = 'in') as recebidas,
               count(*) filter (where direcao = 'out') as enviadas
        from messages
        where tenant_id = p_tenant and criado_em >= now() - make_interval(days => p_dias)
        group by 1) x)
  )
$$;

create function public.ingest_message(
  p_session_name text, p_chat_id text, p_telefone text, p_nome text,
  p_direcao public.msg_direcao, p_remetente public.msg_remetente,
  p_tipo public.msg_tipo, p_conteudo text, p_external_id text,
  p_enviada_em timestamptz default now(), p_media_url text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.whatsapp_sessions; c public.contacts; m public.messages;
begin
  select * into s from public.whatsapp_sessions where session_name = p_session_name;
  if not found then raise exception 'sessao_nao_encontrada'; end if;

  insert into public.contacts(tenant_id, session_id, chat_id, telefone, nome)
  values (s.tenant_id, s.id, p_chat_id, p_telefone, p_nome)
  on conflict (tenant_id, chat_id)
  do update set nome = coalesce(public.contacts.nome, excluded.nome)
  returning * into c;

  insert into public.messages(tenant_id, contact_id, direcao, remetente, tipo, conteudo, media_url, external_id, enviada_em)
  values (s.tenant_id, c.id, p_direcao, p_remetente, p_tipo, p_conteudo, p_media_url, p_external_id, p_enviada_em)
  on conflict (tenant_id, external_id) where external_id is not null do nothing
  returning * into m;

  return jsonb_build_object('tenant_id', s.tenant_id, 'contact_id', c.id,
    'message_id', m.id, 'duplicada', m.id is null,
    'ia_pausada', c.ia_pausada);
end $$;

revoke execute on function public.ingest_message from public, anon, authenticated;
grant execute on function public.ingest_message to service_role;
revoke execute on function public.handle_new_user, public.seed_tenant_defaults,
  public.contact_default_stage, public.session_create_secret, public.messages_after_insert
  from public, anon, authenticated;
revoke execute on function public.is_super_admin() from anon;
revoke execute on function public.is_member(uuid) from anon;
revoke execute on function public.has_role(uuid, public.member_role[]) from anon;
revoke execute on function public.create_tenant(text) from anon;
