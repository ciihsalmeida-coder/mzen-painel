-- Pasta do Google Drive de cada cliente (aparece como botão "Drive do cliente" ao revisar as peças).
alter table public.clientes add column if not exists drive_pasta text;
