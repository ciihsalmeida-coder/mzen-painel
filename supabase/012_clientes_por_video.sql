-- Clientes avulsos/freela que pagam por vídeo entregue (antes era só a HCX, fixo no código).
-- Rode uma vez no Supabase: SQL Editor → New query → colar → Run.
alter table public.clientes add column if not exists por_video boolean not null default false;
alter table public.clientes add column if not exists por_video_desde date;   -- vídeos antes desta data já foram cobrados por fora
alter table public.clientes add column if not exists precos_video jsonb;     -- {video, anuncio, corte, captacao}; vazio = preços padrão

update public.clientes
   set por_video = true, por_video_desde = coalesce(por_video_desde, '2026-11-18'),
       precos_video = coalesce(precos_video, '{"video":200,"anuncio":135,"corte":50,"captacao":1700}')
 where nome = 'HCX';
