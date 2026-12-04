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
