-- Nova versão de uma peça depois do ajuste pedido pelo cliente
alter table public.calendario add column if not exists versao int not null default 1;
alter table public.calendario add column if not exists ajuste_anterior text;
