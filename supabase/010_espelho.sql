-- Quadro do Trello de cada cliente (para espelhar as peças) e o vínculo card da Mzen ↔ card no quadro do cliente
alter table public.clientes add column if not exists trello_quadro text;
update public.clientes set trello_quadro = 'ex4e2iM2' where nome = 'FIRST' and trello_quadro is null;
update public.clientes set trello_quadro = 'Jp4jYSSe' where nome = 'OCANA' and trello_quadro is null;
update public.clientes set trello_quadro = 'M1156BlG' where nome = 'TAURI' and trello_quadro is null;
update public.clientes set trello_quadro = 'ZdoKF0z0' where nome = 'MONNIKE' and trello_quadro is null;

create table if not exists public.espelhos (
  card_origem  text primary key,          -- card no quadro da Débora/editor
  card_cliente text not null,             -- cópia no quadro do cliente
  cliente      text not null,
  quadro       text not null,
  situacao     text not null default 'para aprovação',  -- para aprovação | aprovado | ajuste
  url          text,
  criado_em    timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.espelhos enable row level security;
drop policy if exists equipe_le on public.espelhos;
create policy equipe_le on public.espelhos for select to authenticated using (public.eh_equipe());
