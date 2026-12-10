-- Conciliação bancária: linhas dos extratos (Inter, BTG...). Só a Gestão vê.
create table if not exists public.extrato_linhas (
  id               bigint generated always as identity primary key,
  hash             text unique not null,        -- conta|data|valor|descrição|saldo: subir o mesmo extrato não duplica
  conta            text not null,               -- Inter | BTG | ...
  data             date not null,
  historico        text,
  descricao        text,
  valor            numeric not null,            -- + entrou, − saiu
  saldo            numeric,
  arquivo          text,                        -- extrato no bucket comprovantes
  status           text not null default 'pendente', -- pendente | conciliado | ignorado
  lancamento_id    bigint,
  lancamento_chave text,
  motivo           text,
  criado_em        timestamptz not null default now()
);
alter table public.extrato_linhas enable row level security;
drop policy if exists gestao_tudo on public.extrato_linhas;
create policy gestao_tudo on public.extrato_linhas for all to authenticated using (public.eh_gestao()) with check (public.eh_gestao());
create index if not exists extrato_linhas_data on public.extrato_linhas (data);
