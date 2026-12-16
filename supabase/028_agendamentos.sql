-- Postagens: peça aprovada ganha dia, hora, rede, legenda final e arquivo final
create table if not exists public.agendamentos (
  id         uuid primary key default gen_random_uuid(),
  ref        text not null,            -- id do card do Trello ou do item do calendário
  cliente    text not null,
  titulo     text,
  rede       text not null default 'Instagram',
  quando     timestamptz not null,
  legenda    text,
  arquivo    text,
  status     text not null default 'agendado',   -- agendado | postado | cancelado
  avisado    boolean not null default false,
  criado_por text,
  criado_em  timestamptz not null default now()
);
create index if not exists agendamentos_quando on public.agendamentos (quando);
alter table public.agendamentos enable row level security;
drop policy if exists equipe_escreve on public.agendamentos;
create policy equipe_escreve on public.agendamentos for all to authenticated using (public.eh_equipe()) with check (public.eh_equipe());
