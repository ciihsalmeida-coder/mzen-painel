-- Tarefas passadas no painel (Jornada do Rafael). Só a Gestão vê.
create table if not exists public.tarefas (id bigint generated always as identity primary key, pessoa text not null, titulo text not null, cliente text, area text not null default 'outro', prazo date, status text not null default 'aberta', criada_por text, criada_em timestamptz not null default now(), feita_em timestamptz, obs text);
alter table public.tarefas enable row level security;
create policy gestao_tudo on public.tarefas for all to authenticated using (public.eh_gestao()) with check (public.eh_gestao());
insert into public.parametros (chave, valor) values ('rafael_desde', 20261211) on conflict (chave) do nothing;
