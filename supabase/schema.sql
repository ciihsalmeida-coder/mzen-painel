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
-- Área de gestão da Cilene: contratos, custos, rentabilidade, retenção e produtora (eventos).
-- Só quem tem papel 'Gestão' na tabela equipe lê ou escreve. A Luana e o resto da equipe não veem.

create or replace function public.eh_gestao() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from equipe where lower(email) = lower(auth.jwt() ->> 'email') and papel = 'Gestão');
$$;

-- Só a gestão pode mudar quem tem acesso (antes qualquer pessoa da equipe podia)
drop policy if exists equipe_escreve on public.equipe;
drop policy if exists gestao_escreve on public.equipe;
create policy gestao_escreve on public.equipe for all to authenticated using (public.eh_gestao()) with check (public.eh_gestao());

create table if not exists public.contratos (
  cliente        text primary key,            -- código do cliente (igual ao Trello)
  valor_mes      numeric not null default 0,
  dia_recebe     int,
  dia_nota       int,
  inicio         date,
  renovacao      date,                        -- fim/renovação do contrato
  status         text not null default 'ativo', -- ativo | aviso | cancelando | encerrado
  risco_manual   text,                        -- baixo | medio | alto (a sua percepção)
  escopo         text,
  custo_extra    numeric not null default 0,  -- ferramentas usadas só por esse cliente
  observacoes    text,
  atualizado_em  timestamptz not null default now()
);

create table if not exists public.fornecedores (
  nome       text primary key,
  funcao     text,
  valor_mes  numeric not null default 0,
  ativo      boolean not null default true
);

-- Quanto do tempo de cada pessoa vai para cada cliente: % do mês (equipe) ou horas (Cilene)
create table if not exists public.alocacao (
  cliente     text not null,
  fornecedor  text not null,
  pct         numeric,                       -- % do tempo do fornecedor nesse cliente
  horas       numeric,                       -- horas/mês (usado para a Cilene)
  primary key (cliente, fornecedor)
);

create table if not exists public.despesas_fixas (
  nome   text primary key,
  valor  numeric not null default 0
);

create table if not exists public.parametros (
  chave text primary key,
  valor numeric
);

create table if not exists public.reunioes (
  id        bigint generated always as identity primary key,
  cliente   text not null,
  data      date not null default current_date,
  tipo      text not null default 'reunião',  -- reunião | ligação | relatório | proposta | reclamação | elogio
  nota      text,
  criado_em timestamptz not null default now()
);

create table if not exists public.eventos (
  id           bigint generated always as identity primary key,
  nome         text not null,
  cliente      text,
  data         date,
  local        text,
  produto      text,                         -- Pontual Essencial | Pro | Premium | Anual | Avulso
  valor        numeric not null default 0,
  status       text not null default 'proposta', -- proposta | fechado | realizado | pago | perdido
  sinal_pago   boolean not null default false,
  custos       jsonb not null default '[]',  -- [{item, qtd, valor}]
  observacoes  text,
  criado_em    timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['contratos','fornecedores','alocacao','despesas_fixas','parametros','reunioes','eventos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists gestao_tudo on public.%I', t);
    execute format('create policy gestao_tudo on public.%I for all to authenticated using (public.eh_gestao()) with check (public.eh_gestao())', t);
  end loop;
end $$;

-- Números de partida (planilha Financeiro Mzen, dez/2026). Confira e ajuste na tela.
insert into public.contratos (cliente, valor_mes, dia_recebe, dia_nota, status, risco_manual, escopo, custo_extra, observacoes) values
 ('FEADUANEIROS', 6500, 10, 5, 'ativo', 'alto', 'Redes, assessoria de imprensa, site, materiais de evento. 2 reuniões/mês', 1108, 'Diretoria cotando outras agências (nov/2026). Ciclo de 90 dias de melhoria. Comunique-se rateado aqui.'),
 ('HCX', 6750, null, null, 'ativo', null, 'Vídeo', 0, 'Hospital. Cai na conta MEI. Confirmar valor recorrente (era R$ 1.600).'),
 ('TAURI', 5200, 30, 25, 'ativo', null, 'News por e-mail (EN+PT), 1 reels/semana, disparos segmentados', 0, 'Invoice em dólar, varia com o câmbio (nov: R$ 5.500).'),
 ('FIRST', 4900, 25, 20, 'ativo', null, 'Instagram e LinkedIn seg–sex, blog, e-mail, site/SEO, 1 diária de gravação + 8 vídeos', 0, 'Modelo novo de trabalho. Prioridade.'),
 ('OCANA', 2500, 10, 5, 'ativo', null, 'Calendário de conteúdo, artes, propostas', 0, 'Nov: R$ 3.000.'),
 ('BRACHMANN', 2500, 25, 20, 'ativo', null, 'Conteúdo e material gráfico', 0, null),
 ('MONNIKE', 950, 25, 20, 'cancelando', 'alto', 'Só conteúdo (LabComex)', 0, 'Cancelou. Dezembro é o último pagamento.'),
 ('LEVIDICA', 833, 5, 30, 'ativo', null, null, 0, 'Letícia Vidica.')
on conflict (cliente) do nothing;

insert into public.fornecedores (nome, funcao, valor_mes) values
 ('Luana', 'Social media', 2500),
 ('Débora', 'Designer', 2400),
 ('Tom', 'Editor de vídeo', 2500),
 ('Rafael', 'Sócio · Films (retirada)', 3500),
 ('Ket', '—', 200)
on conflict (nome) do nothing;

insert into public.despesas_fixas (nome, valor) values
 ('Contador (Eduardo)', 980), ('Google Workspace', 490), ('Sistema', 663), ('Coworking', 700)
on conflict (nome) do nothing;

insert into public.parametros (chave, valor) values
 ('aliquota_simples', 4.65),     -- % efetiva (R$ 1.400 ÷ R$ 30.133). Confirmar com o Eduardo.
 ('valor_hora_cilene', 150),     -- referência: mesmo valor da hora extra cobrada do cliente
 ('parcela_tributaria', 0)
on conflict (chave) do nothing;
-- Posts que realmente foram ao ar (lidos do Instagram pelo Windsor)
create table if not exists public.posts_redes (
  id          text primary key,
  cliente     text not null,
  rede        text not null default 'Instagram',
  conta       text,
  data        timestamptz not null,
  tipo        text,
  link        text,
  legenda     text,
  curtidas    int,
  comentarios int,
  lido_em     timestamptz not null default now()
);
alter table public.posts_redes enable row level security;
drop policy if exists equipe_le on public.posts_redes;
create policy equipe_le on public.posts_redes for select to authenticated using (public.eh_equipe());

-- Início do acompanhamento (antes disso não pesa nas notas)
alter table public.clientes add column if not exists inicio date;
-- Fechamento do dia da equipe (Luana) e conferência de cada post previsto
create table if not exists public.fechamentos (
  data       date not null,
  pessoa     text not null,
  feito      text,
  bloqueios  text,
  amanha     text,
  enviado_em timestamptz not null default now(),
  primary key (data, pessoa)
);
create table if not exists public.checkins (
  data      date not null,
  pessoa    text not null,
  ref       text not null,          -- id do card ou da linha do calendário
  cliente   text,
  descricao text,
  status    text not null,          -- postado | reagendado | nao_saiu
  link      text,
  nota      text,
  criado_em timestamptz not null default now(),
  primary key (data, pessoa, ref)
);
do $$
declare t text;
begin
  foreach t in array array['fechamentos','checkins'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists equipe_le on public.%I', t);
    execute format('create policy equipe_le on public.%I for select to authenticated using (public.eh_equipe())', t);
    execute format('drop policy if exists equipe_escreve on public.%I', t);
    execute format('create policy equipe_escreve on public.%I for all to authenticated using (public.eh_equipe()) with check (public.eh_equipe())', t);
  end loop;
end $$;

alter table public.calendario add column if not exists enviado_em timestamptz;
alter table public.cards add column if not exists titulo text;
alter table public.cards add column if not exists briefing_ok boolean;
-- Link da peça (Drive, Canva, Figma, vídeo) para o cliente ver no link de aprovação
alter table public.cards add column if not exists link_peca text;
alter table public.calendario add column if not exists link_peca text;
alter table public.calendario add column if not exists enviado_em timestamptz;
-- Financeiro num só lugar: jobs avulsos (fora do contrato) e bônus da equipe. Só a gestão vê.
create table if not exists public.jobs (
  id            bigint generated always as identity primary key,
  descricao     text not null,
  cliente       text,
  fechado_por   text,                         -- quem trouxe/fechou o job (ex.: Luana)
  data          date not null default current_date,   -- mês em que conta (competência)
  valor         numeric not null default 0,   -- quanto o cliente paga
  custo         numeric not null default 0,   -- custo direto: freela, impressão, mídia...
  status        text not null default 'fechado', -- proposta | fechado | entregue | recebido | perdido
  recebe_em     date,
  observacoes   text,
  criado_em     timestamptz not null default now()
);
create table if not exists public.bonus (
  id          bigint generated always as identity primary key,
  pessoa      text not null,
  mes         text not null,                  -- AAAA-MM em que o bônus sai do resultado
  valor       numeric not null default 0,
  motivo      text,
  job_id      bigint references public.jobs(id) on delete set null,
  status      text not null default 'aprovado', -- sugerido | aprovado | pago
  criado_em   timestamptz not null default now()
);
do $$
declare t text;
begin
  foreach t in array array['jobs','bonus'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists gestao_tudo on public.%I', t);
    execute format('create policy gestao_tudo on public.%I for all to authenticated using (public.eh_gestao()) with check (public.eh_gestao())', t);
  end loop;
end $$;
-- Regras de bônus (sugestões iniciais; mude na tela Financeiro → Regras)
insert into public.parametros (chave, valor) values
 ('comissao_job_pct', 10),      -- % do lucro de um job avulso para quem fechou
 ('lucro_minimo_pct', 20),      -- % da receita do mês que fica na empresa antes de qualquer bônus
 ('fundo_bonus_pct', 30)        -- % do que passar do lucro mínimo que pode virar bônus
on conflict (chave) do nothing;
-- 1) Histórico de alterações: toda mudança no financeiro e na gestão fica registrada (quem, quando, antes e depois)
create table if not exists public.historico (
  id         bigint generated always as identity primary key,
  tabela     text not null,
  acao       text not null,              -- criou | alterou | apagou
  registro   text,
  antes      jsonb,
  depois     jsonb,
  quem       text,
  quando     timestamptz not null default now()
);
create index if not exists historico_quando on public.historico (quando desc);
alter table public.historico enable row level security;
drop policy if exists gestao_le on public.historico;
create policy gestao_le on public.historico for select to authenticated using (public.eh_gestao());
-- ninguém escreve direto: só o gatilho abaixo

create or replace function public.registrar_historico() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  quem text := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email', 'sistema');
  reg text;
begin
  if tg_op = 'DELETE' then reg := coalesce(to_jsonb(old) ->> 'id', to_jsonb(old) ->> 'chave', to_jsonb(old) ->> 'cliente');
  else reg := coalesce(to_jsonb(new) ->> 'id', to_jsonb(new) ->> 'chave', to_jsonb(new) ->> 'cliente'); end if;
  if tg_op = 'UPDATE' and to_jsonb(old) = to_jsonb(new) then return new; end if;
  insert into public.historico (tabela, acao, registro, antes, depois, quem)
  values (tg_table_name, case tg_op when 'INSERT' then 'criou' when 'UPDATE' then 'alterou' else 'apagou' end, reg,
          case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end, quem);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['contratos','fornecedores','alocacao','despesas_fixas','parametros','eventos','jobs','bonus','clientes','equipe'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists historico_%1$s on public.%1$I', t);
      execute format('create trigger historico_%1$s after insert or update or delete on public.%1$I for each row execute function public.registrar_historico()', t);
    end if;
  end loop;
end $$;

-- 2) Avisos no celular: cada aparelho que ativou os avisos
create table if not exists public.push_inscricoes (
  endpoint   text primary key,
  email      text not null,
  p256dh     text not null,
  auth       text not null,
  aparelho   text,
  criado_em  timestamptz not null default now()
);
alter table public.push_inscricoes enable row level security;   -- sem políticas: só o servidor mexe

-- 3) Cofre interno do servidor (chave dos avisos). Sem políticas: ninguém lê pelo navegador.
create table if not exists public.segredos (
  chave text primary key,
  valor text not null
);
alter table public.segredos enable row level security;
-- Observações da Luana para a Cilene no fechamento do dia
alter table public.fechamentos add column if not exists obs text;
-- Quadro do Trello de cada cliente (para espelhar as peças) e o vínculo card da Mzen ↔ card no quadro do cliente
alter table public.clientes add column if not exists trello_quadro text;
update public.clientes set trello_quadro = 'ex4e2iM2' where nome = 'FIRST' and trello_quadro is null;
update public.clientes set trello_quadro = 'Jp4jYSSe' where nome = 'OCANA' and trello_quadro is null;
update public.clientes set trello_quadro = 'M1156BlG' where nome = 'TAURI' and trello_quadro is null;
update public.clientes set trello_quadro = 'ZdoKF0z0' where nome = 'MONNIKE' and trello_quadro is null;

create table if not exists public.espelhos (
  card_origem  text primary key,          -- card no quadro da Débora/editor
  card_cliente text not null,             -- cópia no quadro do cliente
  cliente      text not null,
  quadro       text not null,
  situacao     text not null default 'para aprovação',  -- para aprovação | aprovado | ajuste
  url          text,
  criado_em    timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.espelhos enable row level security;
drop policy if exists equipe_le on public.espelhos;
create policy equipe_le on public.espelhos for select to authenticated using (public.eh_equipe());
