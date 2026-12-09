-- Mês em que a nota de vídeos é recebida, quando não é o mês seguinte ao trabalho (ex.: cliente paga no mesmo mês)
alter table public.videos_nota add column if not exists recebe_em text;
