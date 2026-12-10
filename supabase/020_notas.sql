-- Contábil: número e data da nota fiscal ligados ao recebimento
alter table public.lancamentos add column if not exists nota_numero text;
alter table public.lancamentos add column if not exists nota_em date;
