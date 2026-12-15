// Ajudantes das funções do servidor (Vercel). Sem dependências: só fetch.
const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

export function precisa(...nomes) {
  const faltando = nomes.filter((n) => !process.env[n]);
  if (faltando.length) throw new Error('Configuração faltando na Vercel: ' + faltando.join(', '));
}

// Chamada à API REST do Supabase com a chave de serviço (ignora RLS; só no servidor)
export async function db(caminho, {method = 'GET', body, headers = {}} = {}) {
  precisa('SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY');
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${caminho}`, {
    method, body: body == null ? undefined : JSON.stringify(body),
    headers: {apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json', ...headers}
  });
  if (!r.ok) throw new Error(`Supabase ${method} ${caminho.split('?')[0]}: ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

export async function upsert(tabela, linhas, chave = 'id') {
  for (let i = 0; i < linhas.length; i += 500) {
    await db(`${tabela}?on_conflict=${chave}`, {method: 'POST', body: linhas.slice(i, i + 500),
      headers: {Prefer: 'resolution=merge-duplicates,return=minimal'}});
  }
}

// Confere se quem chamou está logado e faz parte da equipe
export async function usuarioDaEquipe(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {headers: {apikey: SERVICE_KEY, Authorization: `Bearer ${token}`}});
  if (!r.ok) return null;
  const u = await r.json();
  const eq = await db(`equipe?email=ilike.${encodeURIComponent(u.email)}&select=email,nome,papel`);
  return eq && eq[0] ? eq[0] : null;
}

// E-mail: pelo Gmail da Mzen (Apps Script, se GMAIL_URL existir) ou pelo Brevo
// Aviso que não chegou fica registrado (Configurações mostra), em vez de sumir em silêncio
export async function registrarFalha(canal, destino, assunto, erro) {
  await db('avisos_falhos', {method: 'POST', body: {canal, destino: String([].concat(destino || []).join(', ')).slice(0, 300),
    assunto: String(assunto || '').slice(0, 200), erro: String(erro || '').slice(0, 500)}, headers: {Prefer: 'return=minimal'}}).catch(() => null);
}
export async function enviarEmail(args) {
  try { return await enviarEmailBruto(args); }
  catch (e) { await registrarFalha('email', args.para, args.assunto, e.message); throw e; }
}
async function enviarEmailBruto({para, assunto, html, responderPara}) {
  if (process.env.GMAIL_URL) {
    const r = await fetch(process.env.GMAIL_URL.trim(), {method: 'POST', headers: {'Content-Type': 'text/plain'}, redirect: 'follow',
      body: JSON.stringify({segredo: (process.env.GMAIL_SEGREDO || '').trim(), para, assunto, html, responderPara, nome: process.env.EMAIL_NOME || 'Mzen Marketing'})});
    const j = await r.json().catch(async () => ({ok: false, erro: `resposta ${r.status}`}));
    if (!j.ok) throw new Error('Gmail: ' + (j.erro || r.status));
    return j;
  }
  precisa('BREVO_API_KEY', 'EMAIL_REMETENTE');
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', accept: 'application/json'},
    body: JSON.stringify({sender: {email: process.env.EMAIL_REMETENTE, name: process.env.EMAIL_NOME || 'Mzen Marketing'},
      to: [].concat(para).map((email) => ({email})), subject: assunto, htmlContent: html,
      ...(responderPara ? {replyTo: {email: responderPara}} : {})})
  });
  if (!r.ok) throw new Error(`Brevo: ${r.status} ${await r.text()}`);
  return r.json();
}

export const hojeSP = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
export function json(res, status, obj) { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(obj)); }
export async function corpo(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let s = ''; for await (const ch of req) s += ch; return s ? JSON.parse(s) : {};
}

// WhatsApp Business (API oficial da Meta). Mensagens que a empresa inicia precisam de modelo aprovado.
export async function enviarWhatsapp({para, modelo, parametros = [], idioma = 'pt_BR'}) {
  precisa('WHATSAPP_TOKEN', 'WHATSAPP_PHONE_ID');
  const numero = String(para || '').replace(/\D/g, '');
  if (numero.length < 12) throw new Error('Número de WhatsApp inválido: use DDI + DDD + número (ex.: 5511999998888)');
  const r = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_ID}/messages`, {
    method: 'POST', headers: {Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json'},
    body: JSON.stringify({messaging_product: 'whatsapp', to: numero, type: 'template',
      template: {name: modelo, language: {code: idioma}, components: [{type: 'body', parameters: parametros.map((t) => ({type: 'text', text: String(t).slice(0, 900)}))}]}})
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('WhatsApp: ' + (j.error?.message || r.status));
  return j;
}

// Link público do cliente (o mesmo token serve para aprovar o calendário e ver o relatório)
export async function tokenDoCliente(cliente, criadoPor = 'sistema') {
  const c = encodeURIComponent(cliente);
  let [link] = await db(`links_aprovacao?cliente=eq.${c}&ativo=eq.true&ids=is.null&select=token&order=criado_em.desc&limit=1`);
  if (!link) {
    const {randomBytes} = await import('node:crypto');
    link = {token: randomBytes(24).toString('base64url')};
    await db('links_aprovacao', {method: 'POST', body: {token: link.token, cliente, criado_por: criadoPor}, headers: {Prefer: 'return=minimal'}});
  }
  return link.token;
}
// Link só de algumas peças (ex.: um artigo para um presidente): não aparece no link geral do cliente nem tem portal
export async function linkDePecas(cliente, ids, titulo, criadoPor = 'sistema') {
  const {randomBytes} = await import('node:crypto');
  const token = randomBytes(24).toString('base64url');
  await db('links_aprovacao', {method: 'POST', body: {token, cliente, criado_por: criadoPor, ids, titulo}, headers: {Prefer: 'return=minimal'}});
  return token;
}
export const baseUrl = (req) => (process.env.APP_URL || `https://${req.headers.host}`).replace(/\/$/, '');

// Aceita a chave/token mesmo se vier texto a mais colado junto
export const trelloKey = () => ((process.env.TRELLO_KEY || '').match(/[0-9a-f]{32}/i) || [''])[0];
export const trelloToken = () => ((process.env.TRELLO_TOKEN || '').match(/ATTA[0-9a-f]{40,}/i) || [''])[0];

// Link de aprovação válido → {cliente, periodo}
export async function linkValido(token) {
  if (!token || !/^[A-Za-z0-9_-]{20,80}$/.test(token)) return null;
  const r = await db(`links_aprovacao?token=eq.${token}&ativo=eq.true&select=cliente,periodo,ids,titulo`);
  return r && r[0] ? r[0] : null;
}

// Anexos (arquivos enviados) de um card do Trello: imagens, vídeos e PDFs, na ordem do card
export async function anexosDoCard(cardId) {
  if (!/^[0-9a-f]{24}$/i.test(cardId)) return [];
  const r = await fetch(`https://api.trello.com/1/cards/${cardId}/attachments?fields=id,name,mimeType,bytes,isUpload,previews,date` +
    `&key=${trelloKey()}&token=${trelloToken()}`);
  if (!r.ok) return [];
  const lista = await r.json();
  return lista.filter((a) => a.isUpload && /^(image|video)\/|application\/pdf/.test(a.mimeType || ''))
    .sort((a, b) => String(a.name).localeCompare(String(b.name), 'pt-BR', {numeric: true}));
}
export const trelloAuth = () => ({Authorization: `OAuth oauth_consumer_key="${trelloKey()}", oauth_token="${trelloToken()}"`});

// ---------- Trello com permissão de escrita (chave separada: TRELLO_TOKEN_ESCRITA) ----------
export const trelloTokenEscrita = () => ((process.env.TRELLO_TOKEN_ESCRITA || '').match(/ATTA[0-9a-f]{40,}/i) || [''])[0];
export const QUADROS_TRELLO = {Design: process.env.TRELLO_QUADRO_DESIGN || 'UDMjk2MJ', 'Edição de vídeo': process.env.TRELLO_QUADRO_EDITOR || '0p3cFTU9'};
export async function trelloW(caminho, {method = 'GET', params = {}} = {}) {
  const tk = trelloTokenEscrita();
  if (!tk) throw new Error('Falta a chave de escrita do Trello (TRELLO_TOKEN_ESCRITA na Vercel).');
  const q = new URLSearchParams({...params, key: trelloKey(), token: tk});
  const r = await fetch(`https://api.trello.com/1/${caminho}?${q}`, {method});
  if (!r.ok) throw new Error(`Trello ${r.status}: ${(await r.text()).slice(0, 120)}`);
  return r.json();
}
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export async function listaDoQuadro(quadro, nomes) {
  const listas = await trelloW(`boards/${quadro}/lists`, {params: {fields: 'name', filter: 'open'}});
  for (const n of nomes) { const l = listas.find((x) => semAcento(x.name) === semAcento(n)); if (l) return l; }
  for (const n of nomes) { const l = listas.find((x) => semAcento(x.name).startsWith(semAcento(n))); if (l) return l; }
  return null;
}
// Move o card para a primeira lista que existir com um desses nomes, no quadro do próprio card
export async function moverCard(cardId, nomes) {
  const card = await trelloW(`cards/${cardId}`, {params: {fields: 'idBoard,idList'}});
  const lista = await listaDoQuadro(card.idBoard, nomes);
  if (!lista || lista.id === card.idList) return lista ? 'já estava' : 'lista não encontrada';
  await trelloW(`cards/${cardId}`, {method: 'PUT', params: {idList: lista.id, pos: 'top'}});
  return lista.name;
}
export const comentarCard = (cardId, texto) => trelloW(`cards/${cardId}/actions/comments`, {method: 'POST', params: {text: texto.slice(0, 15000)}});

// Baixa a arte anexada no card (usa a prévia do Trello quando a imagem é pesada). largura = tamanho máximo da prévia
export async function baixarAnexo(cardId, anexoId, largura = 1600) {
  const LIM = 4.3e6;
  const anexo = (await anexosDoCard(cardId)).find((x) => x.id === anexoId);
  if (!anexo) return null;
  let url = `https://api.trello.com/1/cards/${cardId}/attachments/${anexoId}/download/${encodeURIComponent(anexo.name)}`, tipo = anexo.mimeType;
  if (tipo.startsWith('image/')) {
    const pv = (anexo.previews || []).filter((p) => p.width <= largura && p.bytes && p.bytes < LIM).sort((x, y) => y.width - x.width)[0];
    if (pv && (anexo.bytes > 1.5e6 || largura < 1600 || !anexo.bytes)) { url = pv.url; tipo = /\.png/i.test(pv.url) ? 'image/png' : 'image/jpeg'; }
  }
  const r = await fetch(url, {headers: trelloAuth(), redirect: 'follow'});
  if (!r.ok) return null;
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > LIM) return {grande: true};
  return {buf, tipo: r.headers.get('content-type') || tipo};
}

// ---------- Espelho no quadro do cliente ----------
const chaveNome = (n) => semAcento(n).replace(/^\d{1,2}\/\d{1,2}\s*/, '').replace(/[^a-z0-9]+/g, ' ').trim();
const LISTA_CLIENTE_APROVAR = ['Para aprovação', 'Para aprovacao', 'Aprovar'];
// Copia os cards (com as artes) para "Para aprovação" no quadro do cliente. Não duplica: guarda o vínculo em espelhos.
export async function espelharCards(cliente, ids) {
  const [cli] = await db(`clientes?nome=eq.${encodeURIComponent(cliente)}&select=trello_quadro`);
  if (!cli?.trello_quadro) return {erro: 'Este cliente não tem quadro no Trello cadastrado.'};
  const lista = await listaDoQuadro(cli.trello_quadro, LISTA_CLIENTE_APROVAR);
  if (!lista) return {erro: 'Não achei a lista "Para aprovação" no quadro do cliente.'};
  const jaLig = await db(`espelhos?card_origem=in.(${ids.map((i) => `"${i}"`).join(',') || '""'})&select=card_origem,card_cliente`);
  const ja = new Set(jaLig.map((e) => e.card_origem));
  // card criado junto com a demanda (fica em "Em andamento" no quadro do cliente): agora sobe para aprovação
  for (const e of jaLig) {
    try {
      const cc = await trelloW(`cards/${e.card_cliente}`, {params: {fields: 'idList,closed'}});
      if (cc.closed || cc.idList === lista.id) continue;
      await trelloW(`cards/${e.card_cliente}`, {method: 'PUT', params: {idList: lista.id, pos: 'top'}});
    } catch {}
  }
  // card com o mesmo nome já no quadro do cliente (colocado à mão): só liga os dois, não duplica
  const doQuadro = await trelloW(`boards/${cli.trello_quadro}/cards`, {params: {fields: 'name,shortUrl', filter: 'open'}});
  const porNome = new Map(doQuadro.map((c) => [chaveNome(c.name), c]));
  const feitos = [];
  for (const id of ids.filter((i) => /^[0-9a-f]{24}$/i.test(i) && !ja.has(i))) {
    const orig = await trelloW(`cards/${id}`, {params: {fields: 'name,desc'}});
    const existe = porNome.get(chaveNome(orig.name));
    if (existe) { await db('espelhos', {method: 'POST', body: {card_origem: id, card_cliente: existe.id, cliente, quadro: cli.trello_quadro, url: existe.shortUrl}, headers: {Prefer: 'return=minimal'}}); ja.add(id); continue; }
    const copia = await trelloW('cards', {method: 'POST', params: {idList: lista.id, idCardSource: id, keepFromSource: 'attachments,checklists', name: orig.name, pos: 'top'}});
    await db('espelhos', {method: 'POST', body: {card_origem: id, card_cliente: copia.id, cliente, quadro: cli.trello_quadro, url: copia.shortUrl}, headers: {Prefer: 'return=minimal'}});
    feitos.push(copia.shortUrl);
  }
  return {ok: true, copiados: feitos.length, ja: ja.size, lista: lista.name};
}
// Prévia: quais peças esperando o cliente já estão no quadro dele
export async function previaEspelho(cliente) {
  const [cli] = await db(`clientes?nome=eq.${encodeURIComponent(cliente)}&select=trello_quadro`);
  if (!cli?.trello_quadro) return {erro: 'Este cliente não tem quadro no Trello cadastrado.'};
  const cards = await db(`cards?cliente=eq.${encodeURIComponent(cliente)}&etapa=eq.${encodeURIComponent('Aguardando cliente')}&select=id,card,titulo,desde&order=desde.desc`);
  const esp = new Set((await db(`espelhos?cliente=eq.${encodeURIComponent(cliente)}&select=card_origem`)).map((e) => e.card_origem));
  const doQuadro = new Set((await trelloW(`boards/${cli.trello_quadro}/cards`, {params: {fields: 'name', filter: 'open'}})).map((c) => chaveNome(c.name)));
  return {quadro: cli.trello_quadro, cards: cards.map((c) => ({id: c.id, nome: c.card, titulo: c.titulo, desde: c.desde, noQuadro: esp.has(c.id) || doQuadro.has(chaveNome(c.card))}))};
}
// Volta: o que o cliente fez no quadro dele anda no card da Mzen
export async function sincronizarEspelhos() {
  const abertos = await db('espelhos?situacao=eq.para%20aprova%C3%A7%C3%A3o&select=*').catch(() => []);
  let movidos = 0;
  for (const e of abertos) {
    try {
      const c = await trelloW(`cards/${e.card_cliente}`, {params: {fields: 'idList,closed', list: 'true'}});
      const nomeLista = semAcento(c.list?.name || '');
      let situacao = null;
      if (/^para aprova|^aprovar/.test(nomeLista)) continue;
      if (/aprovad/.test(nomeLista) || /^programa|^postad|^finaliz/.test(nomeLista)) situacao = 'aprovado';
      else if (/altera|ajuste|alterar/.test(nomeLista)) situacao = 'ajuste';
      if (!situacao) continue;
      if (situacao === 'aprovado') await moverCard(e.card_origem, ['Aprovado pelo cliente', 'Aprovados']);
      else {
        await moverCard(e.card_origem, ['Ajustes e Alteração', 'Ajustes']);
        const coms = await trelloW(`cards/${e.card_cliente}/actions`, {params: {filter: 'commentCard', limit: '5'}}).catch(() => []);
        const txt = coms.map((a) => `${a.memberCreator?.fullName || 'Cliente'}: ${a.data?.text || ''}`).join('\n\n');
        await comentarCard(e.card_origem, `Cliente pediu alteração no quadro dele (${e.url}).${txt ? '\n\n' + txt : ''}`);
      }
      await db(`espelhos?card_origem=eq.${e.card_origem}`, {method: 'PATCH', body: {situacao, atualizado_em: new Date().toISOString()}, headers: {Prefer: 'return=minimal'}});
      await db(`calendario?id=eq.tr-${e.card_origem}&status=eq.enviado`, {method: 'PATCH', body: {status: situacao === 'aprovado' ? 'aprovado' : 'ajuste', decidido_em: new Date().toISOString(), decidido_por: 'Cliente (no Trello)'}, headers: {Prefer: 'return=minimal'}}).catch(() => null);
      movidos++;
    } catch {}
  }
  return movidos;
}

// E-mails de assuntos financeiros: quem está em EMAIL_AVISOS + a Gestão com e-mail da MZen (Cilene e Rafael).
// EMAIL_FINANCEIRO, se existir, substitui tudo.
export async function emailsFinanceiro() {
  if (process.env.EMAIL_FINANCEIRO) return process.env.EMAIL_FINANCEIRO.split(',').map((x) => x.trim()).filter(Boolean);
  const eq = await db('equipe?select=email,papel').catch(() => []);
  const gestao = eq.filter((p) => /gest/i.test(p.papel || '') && /@mzen\.com\.br$/i.test(p.email || '')).map((p) => p.email.toLowerCase());
  return [...new Set([...(process.env.EMAIL_AVISOS || '').split(',').map((x) => x.trim().toLowerCase()), ...gestao].filter(Boolean))];
}
