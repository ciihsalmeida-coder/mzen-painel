-- Mzen · banco do app (rode uma vez no Supabase: SQL Editor → New query → colar → Run)

-- Quem da equipe pode entrar no app
create table if not exists equipe (
  email text primary key,
  nome  text not null,
  papel text
);

-- Clientes da agência (e-mails para onde vai o relatório)
create table if not exists clientes (
  nome      text primary key,          -- igual ao nome usado nos cards do Trello (ex.: OCANA)
  nome_exibicao text,                  -- como aparece no relatório (ex.: Ocana Contabilidade)
  emails    text,                      -- separados por vírgula
  whatsapp  text,                      -- número com DDI e DDD, só dígitos (ex.: 5511999998888)
  contato   text,                      -- nome de quem recebe (para a saudação)
  instagram text,                      -- nome da conta no Instagram, como aparece no Windsor.ai
  ativo     boolean not null default true
);
alter table clientes add column if not exists whatsapp text;
alter table clientes add column if not exists contato text;
alter table clientes add column if not exists instagram text;

-- Cards dos quadros Editor e Débora Designer (atualizado pela sincronização)
create table if not exists cards (
  id            text primary key,      -- id do card no Trello
  area          text not null,         -- 'Edição de vídeo' | 'Design'
  cliente       text not null,
  card          text not null,
  etapa         text not null,         -- Na fila, Em produção, Ajustes, Aprovação interna, Aguardando cliente, Aprovado falta postar, Postado
  aberto        boolean not null,
  data_post     date,
  desde         date,                  -- dia em que entrou na etapa atual
  dias_na_etapa int not null default 0,
  tipo          text,                  -- etiquetas de formato (Reels, Estático, Carrossel...)
  link          text,
  atualizado_em timestamptz not null default now()
);

-- Histórico de movimentos (quem moveu, criou ou comentou cada card)
create table if not exists acoes (
  id         text primary key,
  quadro     text not null,
  pessoa     text not null,
  tipo       text not null,            -- mover | criar | comentar
  card_id    text,
  card_nome  text,
  de_lista   text,
  para_lista text,
  data       timestamptz not null
);

-- Itens do checklist diário do quadro MZEN
create table if not exists checklist_itens (
  id      text primary key,
  data    date not null,
  cliente text not null,
  tarefa  text not null,
  feito   boolean not null
);

-- Resultados das redes por cliente e mês (preenchido à mão ou por integração)
create table if not exists social_metricas (
  cliente      text not null,
  rede         text not null,          -- Instagram, LinkedIn, Facebook, TikTok
  mes          date not null,          -- primeiro dia do mês
  seguidores   int,
  novos_seguidores int,
  alcance      int,
  impressoes   int,
  engajamento  int,
  posts        int,
  primary key (cliente, rede, mes)
);

-- Texto da agência no relatório (destaques e próximos passos)
create table if not exists relatorio_notas (
  cliente   text not null,
  periodo   text not null,             -- ex.: 2026-12 ou 2026-W49
  destaques text,
  proximos  text,
  atualizado_por text,
  atualizado_em  timestamptz default now(),
  primary key (cliente, periodo)
);

-- Relatórios enviados por e-mail
create table if not exists envios (
  id          bigint generated always as identity primary key,
  canal       text not null default 'email',   -- email | whatsapp
  tipo        text not null default 'relatorio', -- relatorio | aprovacao
  cliente     text not null,
  para        text not null,
  periodo     text not null,
  enviado_por text not null,
  enviado_em  timestamptz not null default now()
);

-- Registro de cada sincronização
create table if not exists sincronizacoes (
  id      bigint generated always as identity primary key,
  em      timestamptz not null default now(),
  ok      boolean not null,
  detalhe text
);


-- Calendário de conteúdo (importado das planilhas) e aprovação do cliente
create table if not exists calendario (
  id          text primary key,
  cliente     text not null,
  data        date not null,
  semana      text,
  formato     text,
  publico     text,
  pilar       text,
  tema        text,
  texto       text,              -- texto da arte / cards / roteiro
  legenda     text,
  hashtags    text,
  observacoes text,
  status      text not null default 'rascunho',   -- rascunho | enviado | aprovado | ajuste
  comentario_cliente text,
  decidido_em timestamptz,
  decidido_por text,
  importado_em timestamptz not null default now()
);
create index if not exists calendario_cliente_data on calendario (cliente, data);

-- Link de aprovação por cliente (o cliente não precisa de login)
create table if not exists links_aprovacao (
  token     text primary key,
  cliente   text not null,
  periodo   text,
  criado_por text,
  criado_em timestamptz not null default now(),
  ativo     boolean not null default true
);

-- Segurança: só quem está na tabela equipe lê e escreve. A sincronização usa a chave de serviço.
create or replace function public.eh_equipe() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from equipe where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

do $$
declare t text;
begin
  foreach t in array array['equipe','clientes','cards','acoes','checklist_itens','social_metricas','relatorio_notas','envios','sincronizacoes','calendario','links_aprovacao'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists equipe_le on %I', t);
    execute format('create policy equipe_le on %I for select to authenticated using (public.eh_equipe())', t);
  end loop;
  foreach t in array array['equipe','clientes','social_metricas','relatorio_notas','calendario','links_aprovacao'] loop
    execute format('drop policy if exists equipe_escreve on %I', t);
    execute format('create policy equipe_escreve on %I for all to authenticated using (public.eh_equipe()) with check (public.eh_equipe())', t);
  end loop;
end $$;

-- Primeiro acesso: a Cilene. O resto da equipe ela libera depois em Configurações → Equipe.
insert into equipe (email, nome, papel) values
  ('cilene@mzen.com.br', 'Cilene Almeida', 'Gestão')
on conflict (email) do nothing;

insert into clientes (nome, nome_exibicao) values
  ('BRACHMANN','Brachmann'),('FIRST','First S.A'),('FEADUANEIROS','Feaduaneiros'),('OCANA','Ocana Contabilidade'),
  ('TAURI','Tauri Cargo'),('LEVIDICA','Levidica'),('HCX','HCX'),('MOC','Mulheres do Comex'),('MONNIKE','Monnike Garcia'),
  ('OAB','OAB'),('ASCENSUS','Ascensus'),('LABCOMEX','LabComex')
on conflict (nome) do nothing;
-- Recados da Cilene para a equipe (aparecem na tela da Luana)
create table if not exists public.recados (
  id bigint generated always as identity primary key,
  para text not null,              -- e-mail de quem recebe (ou 'todos')
  de text,
  texto text not null,
  criado_em timestamptz not null default now(),
  lido_em timestamptz
);
alter table public.recados enable row level security;
drop policy if exists equipe_le on public.recados;
create policy equipe_le on public.recados for select to authenticated using (public.eh_equipe());
drop policy if exists equipe_escreve on public.recados;
create policy equipe_escreve on public.recados for all to authenticated using (public.eh_equipe()) with check (public.eh_equipe());
