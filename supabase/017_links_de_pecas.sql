-- Link só de algumas peças (ex.: um artigo por presidente) e aprovação automática opcional
alter table public.links_aprovacao add column if not exists ids text[];
alter table public.links_aprovacao add column if not exists titulo text;
alter table public.calendario add column if not exists grupo text;            -- peças de um link separado: fora do link geral e do portal
alter table public.calendario add column if not exists aprovacao_auto boolean default true;  -- false = não vira aprovado sozinho em 48h
