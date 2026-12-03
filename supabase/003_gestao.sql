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
