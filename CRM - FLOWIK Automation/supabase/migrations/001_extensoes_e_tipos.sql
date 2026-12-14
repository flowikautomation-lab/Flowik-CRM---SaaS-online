create extension if not exists pgcrypto;

create type public.member_role as enum ('owner','admin','agente');
create type public.msg_direcao as enum ('in','out');
create type public.msg_remetente as enum ('lead','ia','humano');
create type public.msg_tipo as enum ('texto','audio','imagem','pdf','outro');
create type public.sessao_status as enum ('STOPPED','STARTING','SCAN_QR_CODE','WORKING','FAILED');
create type public.agenda_status as enum ('agendado','confirmado','cancelado','concluido','faltou');
