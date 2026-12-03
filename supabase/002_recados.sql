-- Recados da Cilene para a equipe (aparecem na tela da Luana)
create table if not exists public.recados (
  id bigint generated always as identity primary key,
  para text not null,              -- e-mail de quem recebe (ou 'todos')
  de text,
  texto text not null,
  criado_em timestamptz not null default now(),
  lido_em timestamptz
);
alter table public.recados enable row level security;
drop policy if exists equipe_le on public.recados;
create policy equipe_le on public.recados for select to authenticated using (public.eh_equipe());
drop policy if exists equipe_escreve on public.recados;
create policy equipe_escreve on public.recados for all to authenticated using (public.eh_equipe()) with check (public.eh_equipe());
