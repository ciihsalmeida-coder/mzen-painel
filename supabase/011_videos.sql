-- Vídeos cobrados por peça (HCX): o que cada vídeo vale e em qual nota entrou.
-- Rode uma vez no Supabase: SQL Editor → New query → colar → Run.
create table if not exists public.videos_nota (
  id         text primary key,               -- id do card no Trello, ou 'm-...' para item avulso (ex.: captação)
  cliente    text not null,
  descricao  text,                           -- só para item avulso (sem card)
  data       date,                           -- só para item avulso
  itens      jsonb not null default '[]',    -- [{tipo: video|anuncio|corte|captacao|outro, qtd, valor}]
  nota       text,                           -- 'AAAA-MM' da nota em que foi cobrado; vazio = ainda não cobrado
  obs        text,
  atualizado_em timestamptz not null default now()
);
alter table public.videos_nota enable row level security;
drop policy if exists gestao_tudo on public.videos_nota;
create policy gestao_tudo on public.videos_nota for all to authenticated using (public.eh_gestao()) with check (public.eh_gestao());

-- Preços da HCX e o corte: vídeos com data até 17/11/2026 já foram cobrados na nota de novembro.
insert into public.parametros (chave, valor) values
  ('preco_video', 200), ('preco_anuncio', 135), ('preco_corte', 50), ('preco_captacao', 1700), ('videos_corte', 20261117)
on conflict (chave) do nothing;

-- Dezembro, conforme a planilha de faturamento: cards com mais de uma entrega e itens que não têm card no Trello.
insert into public.videos_nota (id, cliente, itens, obs) values
  ('6aff6cf393f460561a091b68', 'HCX', '[{"tipo":"anuncio","qtd":3,"valor":135},{"tipo":"video","qtd":2,"valor":200}]', 'MBA Saúde Digital: 3 anúncios + orgânico + depoimento Ricardo'),
  ('6b05c56654a8dc1287953f79', 'HCX', '[{"tipo":"video","qtd":1,"valor":200},{"tipo":"anuncio","qtd":2,"valor":135}]', 'Isabelle: Reels + anúncios 1:1 e 16:9')
on conflict (id) do nothing;
insert into public.videos_nota (id, cliente, descricao, data, itens) values
  ('m-hcx-manoela-2026-12', 'HCX', 'Experiência HCFMUSP – Caixinha de Perguntas (Manoela, 4 vídeos feed)', '2026-12-01', '[{"tipo":"video","qtd":4,"valor":200}]'),
  ('m-hcx-circulacao-2026-12', 'HCX', 'Circulação Extracorpórea – 3 anúncios + Reels 9:16', '2026-12-01', '[{"tipo":"anuncio","qtd":3,"valor":135},{"tipo":"video","qtd":1,"valor":200}]'),
  ('m-hcx-captacao-2026-12', 'HCX', 'Captação in loco (gravação presencial)', '2026-12-01', '[{"tipo":"captacao","qtd":1,"valor":1700}]')
on conflict (id) do nothing;
