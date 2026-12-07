-- Links sem login ligados a cards do Trello: artigo para um presidente aprovar e a fila da Débora/editor.
create table if not exists public.links_card (
  token      text primary key,
  tipo       text not null,          -- artigo | fila
  card_id    text,                   -- artigo: card do Trello
  pessoa     text,                   -- nome do presidente, ou Débora/editor
  cliente    text,
  quadro     text,                   -- fila: quadro do Trello
  criado_por text,
  criado_em  timestamptz not null default now(),
  ativo      boolean not null default true
);
alter table public.links_card enable row level security;
drop policy if exists equipe_le on public.links_card;
create policy equipe_le on public.links_card for select to authenticated using (public.eh_equipe());
