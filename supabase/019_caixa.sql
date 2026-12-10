-- Caixa da MZen: contas a pagar e a receber, com comprovante. Só quem é Gestão vê.
create table if not exists public.lancamentos (
  id           bigint generated always as identity primary key,
  chave        text unique,                    -- liga às contas que nascem sozinhas (ex.: cliente:TAURI:2026-12)
  mes          text not null,                  -- AAAA-MM
  tipo         text not null,                  -- entra | sai
  categoria    text not null default 'outro',  -- cliente | avulso | equipe | fixa | imposto | parcelamento | retirada | reembolso | outro
  descricao    text not null,
  pessoa       text,                           -- cliente, fornecedor ou sócio
  conta        text not null default 'mzen',   -- mzen | mei (cai no MEI e é transferido)
  vence        date,
  valor        numeric not null default 0,     -- previsto
  valor_pago   numeric,
  pago_em      date,
  comprovante  text,                           -- caminho no bucket comprovantes
  status       text not null default 'previsto', -- previsto | pago | cancelado
  observacoes  text,
  criado_em    timestamptz not null default now()
);
alter table public.lancamentos enable row level security;
drop policy if exists gestao_tudo on public.lancamentos;
create policy gestao_tudo on public.lancamentos for all to authenticated using (public.eh_gestao()) with check (public.eh_gestao());

-- Dia de pagamento de cada conta fixa
alter table public.fornecedores add column if not exists dia_paga int;
alter table public.despesas_fixas add column if not exists dia_vence int;
alter table public.contratos add column if not exists conta text not null default 'mzen';
alter table public.contratos add column if not exists custo_extra_nome text;
alter table public.contratos add column if not exists dia_custo_extra int;

update public.fornecedores set dia_paga = 10 where nome = 'Tom' and dia_paga is null;
update public.fornecedores set dia_paga = 15 where nome = 'Luana' and dia_paga is null;
update public.fornecedores set dia_paga = 25 where nome = 'Débora' and dia_paga is null;
update public.contratos set conta = 'mei' where cliente = 'HCX';
update public.contratos set custo_extra_nome = 'Comunique-se', dia_custo_extra = 10 where cliente = 'FEADUANEIROS' and custo_extra_nome is null;

insert into public.parametros (chave, valor) values
  ('parcela_tributaria', 336.31), ('saldo_inicial', 7600), ('saldo_data', 20261210),
  ('retirada_cilene', 1500), ('divida_cilene', 3186), ('das_dia', 20)
on conflict (chave) do update set valor = excluded.valor
  where public.parametros.chave in ('parcela_tributaria', 'saldo_inicial', 'saldo_data') or public.parametros.valor is null;

-- Comprovantes: arquivos privados, só a Gestão abre
insert into storage.buckets (id, name, public) values ('comprovantes', 'comprovantes', false) on conflict (id) do nothing;
drop policy if exists comprovantes_gestao on storage.objects;
create policy comprovantes_gestao on storage.objects for all to authenticated
  using (bucket_id = 'comprovantes' and public.eh_gestao()) with check (bucket_id = 'comprovantes' and public.eh_gestao());
