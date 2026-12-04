-- Financeiro num só lugar: jobs avulsos (fora do contrato) e bônus da equipe. Só a gestão vê.
create table if not exists public.jobs (
  id            bigint generated always as identity primary key,
  descricao     text not null,
  cliente       text,
  fechado_por   text,                         -- quem trouxe/fechou o job (ex.: Luana)
  data          date not null default current_date,   -- mês em que conta (competência)
  valor         numeric not null default 0,   -- quanto o cliente paga
  custo         numeric not null default 0,   -- custo direto: freela, impressão, mídia...
  status        text not null default 'fechado', -- proposta | fechado | entregue | recebido | perdido
  recebe_em     date,
  observacoes   text,
  criado_em     timestamptz not null default now()
);
create table if not exists public.bonus (
  id          bigint generated always as identity primary key,
  pessoa      text not null,
  mes         text not null,                  -- AAAA-MM em que o bônus sai do resultado
  valor       numeric not null default 0,
  motivo      text,
  job_id      bigint references public.jobs(id) on delete set null,
  status      text not null default 'aprovado', -- sugerido | aprovado | pago
  criado_em   timestamptz not null default now()
);
do $$
declare t text;
begin
  foreach t in array array['jobs','bonus'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists gestao_tudo on public.%I', t);
    execute format('create policy gestao_tudo on public.%I for all to authenticated using (public.eh_gestao()) with check (public.eh_gestao())', t);
  end loop;
end $$;
-- Regras de bônus (sugestões iniciais; mude na tela Financeiro → Regras)
insert into public.parametros (chave, valor) values
 ('comissao_job_pct', 10),      -- % do lucro de um job avulso para quem fechou
 ('lucro_minimo_pct', 20),      -- % da receita do mês que fica na empresa antes de qualquer bônus
 ('fundo_bonus_pct', 30)        -- % do que passar do lucro mínimo que pode virar bônus
on conflict (chave) do nothing;
