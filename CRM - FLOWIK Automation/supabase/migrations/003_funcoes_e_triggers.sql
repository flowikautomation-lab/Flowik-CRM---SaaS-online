create function public.is_super_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select coalesce((select is_super_admin from public.profiles where id = auth.uid()), false)
$$;

create function public.is_member(t uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select public.is_super_admin() or exists (
    select 1 from public.tenant_members where tenant_id = t and user_id = auth.uid())
$$;

create function public.has_role(t uuid, roles public.member_role[]) returns boolean
language sql security definer stable set search_path = public as $$
  select public.is_super_admin() or exists (
    select 1 from public.tenant_members
    where tenant_id = t and user_id = auth.uid() and role = any(roles))
$$;

create function public.set_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin new.atualizado_em = now(); return new; end $$;

do $$ declare t text; begin
  foreach t in array array['tenants','whatsapp_sessions','contacts','appointments','products'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t||'_updated_at', t);
  end loop;
end $$;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, nome)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome', split_part(new.email,'@',1)))
  on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.seed_tenant_defaults() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.pipeline_stages(tenant_id, nome, ordem, cor, is_inicial, tipo) values
    (new.id,'Novo lead',1,'#6366f1',true,'aberto'),
    (new.id,'Em atendimento',2,'#0ea5e9',false,'aberto'),
    (new.id,'Qualificado',3,'#f59e0b',false,'aberto'),
    (new.id,'Agendado',4,'#8b5cf6',false,'aberto'),
    (new.id,'Ganho',5,'#10b981',false,'ganho'),
    (new.id,'Perdido',6,'#ef4444',false,'perdido');
  return new;
end $$;
create trigger tenants_seed after insert on public.tenants
  for each row execute function public.seed_tenant_defaults();

create function public.contact_default_stage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.stage_id is null then
    select id into new.stage_id from public.pipeline_stages
    where tenant_id = new.tenant_id and is_inicial limit 1;
  end if;
  return new;
end $$;
create trigger contacts_default_stage before insert on public.contacts
  for each row execute function public.contact_default_stage();

create function public.session_create_secret() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.whatsapp_session_secrets(session_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger sessions_secret after insert on public.whatsapp_sessions
  for each row execute function public.session_create_secret();

create function public.messages_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.contacts set
    ultima_msg_em = coalesce(new.enviada_em, new.criado_em),
    ultima_msg_preview = left(coalesce(new.conteudo, '['||new.tipo::text||']'), 120),
    nao_lidas = nao_lidas + case when new.direcao = 'in' then 1 else 0 end
  where id = new.contact_id and tenant_id = new.tenant_id;
  return new;
end $$;
create trigger messages_ai after insert on public.messages
  for each row execute function public.messages_after_insert();
