# Mzen · Painel da agência

App da equipe Mzen: gestão do fluxo e da equipe, relatório de cada cliente com a identidade da Mzen, calendário com aprovação do cliente e avisos por e-mail.

- **Front-end:** HTML + JavaScript puros (sem build). Hospedado na Vercel.
- **Banco e login:** Supabase (login da equipe por link no e-mail).
- **Dados:** o Trello é lido toda manhã de dia útil (7h30) e com o botão "Atualizar do Trello".
- **WhatsApp:** API oficial do WhatsApp Business (relatório e aprovação para o cliente, avisos urgentes para você).
- **E-mails:** Brevo (avisos diários para você, relatórios para os clientes e aviso quando o cliente aprova o calendário).

## Telas
| Tela | O que tem |
|---|---|
| Visão geral | Pontualidade, atrasos, "O que fazer hoje", saúde dos clientes, fluxo com prazos e cards fora do prazo |
| Equipe | Performance da Luana, da Débora e dos editores, com entregas por semana e por mês |
| Clientes → relatório | Relatório com a identidade da Mzen, destaques e próximos passos editáveis, PDF e envio por e-mail com prévia |
| Calendários | Importa a planilha do mês (aba "Calendário"), mostra por semana e gera o link de aprovação |
| Relatórios e envios | Lista dos clientes para revisar e enviar o relatório por e-mail e WhatsApp |
| Configurações | E-mails dos clientes e números das redes do mês |
| `aprovar.html?t=…` | Página do cliente (sem login) para aprovar ou pedir ajuste em cada peça |
| `api/relatorio?t=…` | Relatório do cliente aberto pelo link do WhatsApp (sem login) |

## Para ver antes de publicar
Abra `index.html?demo` e `aprovar.html?demo` num servidor local (por exemplo `npx serve .`). São os dados reais do Trello de 02/12/2026; nada é salvo nem enviado. A pasta `demo/` não sobe para a Vercel nem para o GitHub.

## Como publicar (uns 30 minutos, uma vez só)

### 1. Supabase
1. Crie um projeto em supabase.com (ou use o que já existe).
2. **SQL Editor → New query**: cole o conteúdo de `supabase/schema.sql` e clique em **Run**. O primeiro acesso é do e-mail `cilene@mzen.com.br` (troque no fim do arquivo se for outro). O resto da equipe você libera depois em **Configurações → Equipe**.
3. **Authentication → URL Configuration**: em *Site URL* coloque o endereço do app (ex.: `https://painel.mzen.com.br`).
4. **Project Settings → API**: copie a *Project URL*, a chave *anon* e a chave *service_role*. Elas vão nas variáveis da Vercel (não é preciso editar nenhum arquivo).

### 2. Trello
1. Entre em https://trello.com/power-ups/admin, crie um Power-Up (pode ser "Mzen Painel") e gere a **API key**.
2. Na mesma página, clique em **Token** e autorize. Guarde a key e o token.

### 3. Brevo
1. **SMTP & API → API Keys**: crie uma chave.
2. **Senders**: verifique o remetente (ex.: `relatorios@mzen.com.br`).

### 4. Vercel
1. Suba esta pasta para um repositório no GitHub e importe na Vercel (**Add New → Project**). Não precisa de configuração de build.
2. Em **Settings → Environment Variables**, preencha as variáveis de `.env.example`.
3. Deploy. O agendamento diário já vem configurado em `vercel.json` (`/api/sync`, 7h30 de Brasília).
4. Opcional: ligue o domínio `painel.mzen.com.br` em **Settings → Domains**.

### 5. WhatsApp (opcional, com o seu número secundário)
O app usa a **API oficial do WhatsApp Business** (Meta). O número secundário **não pode continuar no aplicativo WhatsApp Business do celular**: ao ligar a API, ele passa a funcionar só pela API.

1. Em business.facebook.com → **WhatsApp Manager**, adicione o número secundário e verifique por SMS.
2. Em **Configurações do negócio → Usuários do sistema**, crie um usuário com acesso ao WhatsApp e gere um **token permanente** (permissões `whatsapp_business_messaging` e `whatsapp_business_management`).
3. Copie o **ID do número** (Phone number ID) que aparece no WhatsApp Manager.
4. Em **Modelos de mensagem**, crie estes 3 modelos, categoria **Utilidade**, idioma **Português (BR)**, com o texto exatamente assim:

| Nome | Texto |
|---|---|
| `mzen_relatorio` | Olá, {{1}}! O relatório de trabalho da Mzen de {{2}} está pronto: foram {{3}} peças entregues. Veja aqui: {{4}} |
| `mzen_aprovacao` | Olá, {{1}}! Há {{2}} peças do seu calendário de conteúdo esperando aprovação. É só abrir e aprovar: {{3}} |
| `mzen_avisos` | Avisos da Mzen de {{1}}: {{2}} itens urgentes no fluxo (postagens ou prazos). Abra o painel: {{3}} |

5. Preencha as variáveis `WHATSAPP_*` na Vercel e o número de cada cliente em **Configurações** (só dígitos, com 55 e DDD).

A Meta cobra por conversa iniciada pela empresa (valores na página de preços do WhatsApp Business).

### 6. Resultados do Instagram (opcional)
1. No Windsor.ai, conecte as contas de Instagram dos clientes com a **sua** conta do Facebook (a que administra as páginas).
2. Copie a API key do Windsor e coloque em `WINDSOR_API_KEY` na Vercel.
3. Em **Configurações**, preencha o Instagram de cada cliente com o nome da conta como aparece no Windsor.
Os números do mês entram sozinhos no relatório a cada atualização. Os nomes dos campos do Windsor podem ser ajustados em `WINDSOR_CAMPOS`.

### 7. Primeiro uso
1. Entre com o seu e-mail e clique no link que chegar.
2. Clique em **Atualizar do Trello** na Visão geral.
3. Em **Configurações**, preencha os e-mails de cada cliente.
4. Em **Calendários**, importe as planilhas do mês.

No celular, abra o endereço e use "Adicionar à tela de início" para ele virar um app.

## Regras de prazo (ficam em `assets/logic.js`)
| Etapa | Responsável | Prazo |
|---|---|---|
| Na fila | Débora (design) · Edição (vídeo) | 1 dia design · 3 dias vídeo |
| Em produção | Edição | 3 dias |
| Ajustes | Débora · Edição | 1 dia |
| Aprovação interna | Cilene | 1 dia |
| Aguardando cliente | Luana cobra | cobrar após 3 dias |
| Aprovado, falta postar | Luana | 1 dia |

## Segurança
- As descrições dos cards do Trello (onde hoje há senhas) **nunca são lidas** pelo app.
- Só e-mails da tabela `equipe` entram no painel. O cliente só vê o próprio calendário, pelo link de aprovação. Para desativar um link, marque `ativo = false` na tabela `links_aprovacao`.
- A chave *service_role* e as chaves do Trello e do Brevo ficam só na Vercel.

## Novidades (dez/2026)

- **Jornada da Luana** (`#/luana`): missões do dia com o que está atrasado primeiro, XP e níveis calculados pelo histórico do Trello, sequência de dias, conquistas e recados da Cilene. Quem entra com e-mail da Luana cai direto nessa tela.
- **Recados**: rode `supabase/002_recados.sql` uma vez no SQL Editor.
- **Insights e Radar Comex** na Visão geral (`/api/noticias`, Google Notícias, cache de 1h).
- **Programação da semana** (`#/semana`): mensagem pronta por cliente com botão "Abrir no WhatsApp".
- **E-mail pelo Gmail**: publique `gmail/Mailer.gs` no Apps Script (instruções no arquivo) e crie `GMAIL_URL`, `GMAIL_SEGREDO` e `EMAIL_AVISOS` na Vercel. Teste em `/api/diag?teste=email` logado.
