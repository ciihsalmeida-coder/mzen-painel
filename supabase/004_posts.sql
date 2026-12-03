-- Posts que realmente foram ao ar (lidos do Instagram pelo Windsor)
create table if not exists public.posts_redes (
  id          text primary key,
  cliente     text not null,
  rede        text not null default 'Instagram',
  conta       text,
  data        timestamptz not null,
  tipo        text,
  link        text,
  legenda     text,
  curtidas    int,
  comentarios int,
  lido_em     timestamptz not null default now()
);
alter table public.posts_redes enable row level security;
drop policy if exists equipe_le on public.posts_redes;
create policy equipe_le on public.posts_redes for select to authenticated using (public.eh_equipe());
