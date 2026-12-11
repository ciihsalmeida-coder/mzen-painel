-- Contábil: recebimento sem nota (só boleto / invoice) com descrição; cliente que nunca recebe nota
alter table public.lancamentos add column if not exists nota_obs text;
alter table public.contratos add column if not exists sem_nota boolean not null default false;
alter table public.contratos add column if not exists sem_nota_motivo text;
