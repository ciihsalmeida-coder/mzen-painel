-- Contábil: boleto de cada cobrança (data de envio e PDF)
alter table public.lancamentos add column if not exists boleto_em date;
alter table public.lancamentos add column if not exists boleto_anexo text;
