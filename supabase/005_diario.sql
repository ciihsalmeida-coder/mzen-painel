-- Fechamento do dia da equipe (Luana) e conferência de cada post previsto
create table if not exists public.fechamentos (
  data       date not null,
  pessoa     text not null,
  feito      text,
  bloqueios  text,
  amanha     text,
  enviado_em timestamptz not null default now(),
  primary key (data, pessoa)
);
create table if not exists public.checkins (
  data      date not null,
  pessoa    text not null,
  ref       text not null,          -- id do card ou da linha do calendário
  cliente   text,
  descricao text,
  status    text not null,          -- postado | reagendado | nao_saiu
  link      text,
  nota      text,
  criado_em timestamptz not null default now(),
  primary key (data, pessoa, ref)
);
do $$
declare t text;
begin
  foreach t in array array['fechamentos','checkins'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists equipe_le on public.%I', t);
    execute format('create policy equipe_le on public.%I for select to authenticated using (public.eh_equipe())', t);
    execute format('drop policy if exists equipe_escreve on public.%I', t);
    execute format('create policy equipe_escreve on public.%I for all to authenticated using (public.eh_equipe()) with check (public.eh_equipe())', t);
  end loop;
end $$;
