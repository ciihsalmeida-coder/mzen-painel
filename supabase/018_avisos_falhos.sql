-- Avisos (e-mail / celular) que não chegaram: aparecem em Configurações para a gestão
create table if not exists public.avisos_falhos (
  id      bigint generated always as identity primary key,
  em      timestamptz default now(),
  canal   text,
  destino text,
  assunto text,
  erro    text
);
alter table public.avisos_falhos enable row level security;
drop policy if exists gestao_le on public.avisos_falhos;
create policy gestao_le on public.avisos_falhos for select to authenticated using (public.eh_gestao());
