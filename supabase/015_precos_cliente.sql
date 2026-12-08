-- Preço por vídeo de cada cliente: dado de gestão. Sai da tabela clientes (que toda a equipe lê)
-- e vai para uma tabela que só quem é Gestão lê e escreve.
create table if not exists public.precos_cliente (
  cliente       text primary key,
  precos_video  jsonb not null default '{}',
  atualizado_em timestamptz default now()
);
alter table public.precos_cliente enable row level security;
drop policy if exists gestao_tudo on public.precos_cliente;
create policy gestao_tudo on public.precos_cliente for all to authenticated using (public.eh_gestao()) with check (public.eh_gestao());

insert into public.precos_cliente (cliente, precos_video)
  select nome, precos_video from public.clientes
  where precos_video is not null and precos_video::text not in ('{}', 'null')
on conflict (cliente) do update set precos_video = excluded.precos_video;

update public.clientes set precos_video = null where precos_video is not null;
