-- Fornecedores: nota e boleto/Pix recebidos; quem não manda nota
alter table public.lancamentos add column if not exists boleto_tipo text;
alter table public.fornecedores add column if not exists sem_nota boolean not null default false;
alter table public.despesas_fixas add column if not exists sem_nota boolean not null default false;
