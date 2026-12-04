-- Link da peça (Drive, Canva, Figma, vídeo) para o cliente ver no link de aprovação
alter table public.cards add column if not exists link_peca text;
alter table public.calendario add column if not exists link_peca text;
alter table public.calendario add column if not exists enviado_em timestamptz;
