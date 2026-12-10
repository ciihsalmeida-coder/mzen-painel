-- Contábil: anexo (guia do DAS, PDF da nota) e valor confirmado pela guia
alter table public.lancamentos add column if not exists anexo text;
alter table public.lancamentos add column if not exists valor_confirmado boolean;
