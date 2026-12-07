-- Estratégia do cliente (aparece na aba "Nossa jornada" do portal dele)
alter table clientes add column if not exists estrategia jsonb;
