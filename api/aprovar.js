// Página pública de aprovação: o cliente abre /aprovar.html?t=TOKEN, sem login.
// GET  ?t=TOKEN            → peças do calendário enviadas para aprovação
// POST {t, decisoes:[{id, decisao:'aprovado'|'ajuste', comentario}], nome}
import {db, enviarEmail, esc, json, corpo, linkValido, anexosDoCard, baixarAnexo, trelloTokenEscrita, trelloW, moverCard, comentarCard, trelloKey, trelloToken, QUADROS_TRELLO} from './_util.js';
import {avisar} from './_push.js';

// Arte de cada peça vinda do Trello: as imagens/vídeos anexados no card, servidos por /api/peca
async function comMidias(posts, token) {
  await Promise.all(posts.filter((p) => p.id.startsWith('tr-')).map(async (p) => {
    const card = p.id.slice(3);
    const anexos = await anexosDoCard(card).catch(() => []);
    p.midias = anexos.map((a) => ({tipo: a.mimeType.startsWith('image/') ? 'imagem' : a.mimeType.startsWith('video/') ? 'video' : 'pdf',
      nome: a.name, grande: a.bytes > 4.3e6 && !a.mimeType.startsWith('image/'),
      src: `/api/peca?t=${encodeURIComponent(token)}&c=${card}&a=${a.id}`}));
  }));
  return posts;
}

export default async function handler(req, res) {
  try {
    const kq = new URL(req.url, 'http://x').searchParams.get('k');
    if (kq || (req.method === 'POST' && req.headers['x-link-card'])) return linkCard(req, res, kq);
    if (req.method === 'GET') {
      const t = new URL(req.url, 'http://x').searchParams.get('t');
      const link = await linkValido(t);
      if (!link) return json(res, 404, {erro: 'Link inválido ou desativado.'});
      const [cli] = await db(`clientes?nome=eq.${encodeURIComponent(link.cliente)}&select=nome,nome_exibicao`);
      const parte = new URL(req.url, 'http://x').searchParams.get('parte');
      if (parte === 'portal') return json(res, 200, await portal(link.cliente));
      // abertas + as respondidas nos últimos 14 dias (o histórico antigo não volta para o cliente)
      const corte = new Date(Date.now() - 14 * 864e5).toISOString();
      const posts = await db(`calendario?cliente=eq.${encodeURIComponent(link.cliente)}&status=in.(enviado,aprovado,ajuste)` +
        `&or=(status.in.(enviado,ajuste),decidido_em.gte.${corte})` +
        `&select=id,data,semana,formato,publico,pilar,tema,texto,legenda,hashtags,link_peca,status,comentario_cliente&order=data.asc`);
      await comMidias(posts, t);
      return json(res, 200, {cliente: cli?.nome_exibicao || link.cliente, periodo: link.periodo, posts, horas: +(process.env.APROVACAO_TACITA_HORAS ?? 48) || null});
    }
    if (req.method === 'POST') {
      const b = await corpo(req);
      const link = await linkValido(b.t);
      if (!link) return json(res, 404, {erro: 'Link inválido ou desativado.'});
      const nome = String(b.nome || 'Cliente').slice(0, 80);
      const feitas = [];
      for (const d of (b.decisoes || []).slice(0, 200)) {
        if (!['aprovado', 'ajuste'].includes(d.decisao) || !/^[\w-]{1,80}$/.test(d.id)) continue;
        await db(`calendario?id=eq.${d.id}&cliente=eq.${encodeURIComponent(link.cliente)}&status=in.(enviado,aprovado,ajuste)`, {method: 'PATCH',
          body: {status: d.decisao, comentario_cliente: d.decisao === 'ajuste' ? String(d.comentario || '').slice(0, 2000) : null,
            decidido_em: new Date().toISOString(), decidido_por: nome}, headers: {Prefer: 'return=minimal'}});
        feitas.push(d);
      }
      if (feitas.length) await avisarEquipe(link, nome, feitas);
      return json(res, 200, {ok: true, salvas: feitas.length});
    }
    json(res, 405, {erro: 'Método não permitido'});
  } catch (e) { json(res, 500, {erro: e.message}); }
}

// Quem faz cada peça: Design → Débora, Edição de vídeo → editor (Tom). Ajuste vai direto para quem faz a peça;
// a gestão só fica sabendo das aprovações.
const FAZ = {Design: /d[ée]bora/i, 'Edição de vídeo': /\btom\b|editor/i};
async function avisarEquipe(link, nome, feitas) {
  const ajustes = feitas.filter((d) => d.decisao === 'ajuste'), oks = feitas.filter((d) => d.decisao === 'aprovado');
  const ids = feitas.map((d) => d.id).join(',');
  const [posts, cards, equipe] = await Promise.all([
    db(`calendario?id=in.(${ids})&select=id,data,tema,formato,link_peca`).catch(() => []),
    db(`cards?id=in.(${feitas.filter((d) => d.id.startsWith('tr-')).map((d) => d.id.slice(3)).join(',') || 'x'})&select=id,area`).catch(() => []),
    db('equipe?select=email,nome,papel').catch(() => [])]);
  const peca = Object.fromEntries(posts.map((p) => [p.id, p]));
  const area = (d) => cards.find((c) => 'tr-' + c.id === d.id)?.area || (/reels|v[íi]deo/i.test(peca[d.id]?.formato || '') ? 'Edição de vídeo' : 'Design');
  const rotulo = (d) => `${(peca[d.id]?.data || '').slice(8, 10)}/${(peca[d.id]?.data || '').slice(5, 7)} · ${peca[d.id]?.tema || 'Peça'}`;
  const barra = '<div style="height:5px;background:linear-gradient(90deg,#7B2BE9,#4A78E2,#2DB7E0)"></div>';
  const verApp = process.env.APP_URL ? `<p><a href="${process.env.APP_URL}#/calendario/${encodeURIComponent(link.cliente)}">Ver no app</a></p>` : '';

  // Trello: o ajuste vai escrito no próprio card da peça (o que veio do quadro, ou o card colado no link da peça),
  // marcando quem está no card para o Trello avisar. Aprovado → "Aprovado pelo cliente".
  const cardDe = (d) => d.id.startsWith('tr-') ? d.id.slice(3) : ((peca[d.id]?.link_peca || '').match(/trello\.com\/c\/([\w-]+)/) || [])[1];
  const noTrello = {};
  if (trelloTokenEscrita()) {
    await Promise.all(feitas.map(async (d) => {
      const card = cardDe(d);
      if (!card) return;
      try {
        if (d.decisao === 'aprovado') await moverCard(card, ['Aprovado pelo cliente', 'Aprovados']);
        else {
          await moverCard(card, ['Ajustes e Alteração', 'Ajustes']);
          const membros = await trelloW(`cards/${card}/members`, {params: {fields: 'username'}}).catch(() => []);
          // Sempre marca quem faz a peça (Débora no design), mesmo se ela não estiver no card
          const fixo = area(d) === 'Design' ? (process.env.TRELLO_USUARIO_DESIGN || 'deborasamiarodriguessantana') : process.env.TRELLO_USUARIO_EDITOR;
          const marca = [...new Set([fixo, ...membros.map((m) => m.username)].filter(Boolean))].map((u) => '@' + u).join(' ');
          await comentarCard(card, `${marca ? marca + ' ' : ''}Pedido de ajuste do cliente (${nome}, pelo link de aprovação):\n\n${String(d.comentario || '').slice(0, 2000)}`);
          noTrello[d.id] = true;
        }
        const [e] = await db(`espelhos?card_origem=eq.${card}&select=card_cliente`).catch(() => []);
        if (e) {
          await moverCard(e.card_cliente, d.decisao === 'aprovado' ? ['Aprovados', 'Aprovado'] : ['Em alteração', 'Alterar', 'Ajustes']).catch(() => null);
          await db(`espelhos?card_origem=eq.${card}`, {method: 'PATCH', body: {situacao: d.decisao === 'aprovado' ? 'aprovado' : 'ajuste', atualizado_em: new Date().toISOString()}, headers: {Prefer: 'return=minimal'}}).catch(() => null);
        }
      } catch (e) { console.error('Trello', card, e.message); }
    }));
  }

  // Ajustes: um aviso para cada pessoa que faz as peças (Débora no design, editor no vídeo)
  const porArea = {};
  for (const d of ajustes) (porArea[area(d)] ||= []).push(d);
  for (const [a, lista] of Object.entries(porArea)) {
    const re = FAZ[a] || FAZ.Design;
    const pessoas = equipe.filter((p) => re.test(p.nome || '') || re.test(p.email || ''));
    const emails = pessoas.map((p) => p.email).filter(Boolean);
    const para = emails.length ? emails : (process.env.EMAIL_AVISOS || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (para.length) {
      const html = `<div style="font-family:Arial,sans-serif;max-width:600px">${barra}
        <h2>${esc(link.cliente)} pediu ajuste em ${lista.length} ${lista.length === 1 ? 'peça' : 'peças'}</h2>
        <p>Pedido feito por ${esc(nome)} pelo link de aprovação.</p>
        ${lista.map((d) => `<p style="border-left:3px solid #F5A524;padding-left:10px"><b>${esc(rotulo(d))}</b><br>${esc(d.comentario)}<br>
          <small style="color:#666">${noTrello[d.id] ? `No Trello: card movido para "Ajustes", com este comentário. <a href="https://trello.com/c/${esc(cardDe(d))}">Abrir o card</a>` : 'Esta peça não tem card do Trello ligado: abra o card e cole o ajuste.'}</small></p>`).join('')}${verApp}</div>`;
      await enviarEmail({para, assunto: `Ajuste · ${link.cliente} · ${lista.length} ${lista.length === 1 ? 'peça' : 'peças'}`, html}).catch(() => {});
    }
    await avisar({nomes: [re.source]}, {titulo: `Ajuste: ${link.cliente}`, tag: 'ajuste-' + link.cliente,
      texto: lista.map((d) => `${rotulo(d)}: ${String(d.comentario || '').slice(0, 80)}`).join(' | '), url: `/#/calendario/${encodeURIComponent(link.cliente)}`});
  }

  // Aprovações: vão para a gestão, como antes
  if (oks.length) {
    if (process.env.EMAIL_AVISOS) {
      const html = `<div style="font-family:Arial,sans-serif;max-width:600px">${barra}
        <h2>${esc(link.cliente)} aprovou ${oks.length} ${oks.length === 1 ? 'peça' : 'peças'}</h2>
        <p>${esc(nome)} aprovou: ${oks.map((d) => esc(rotulo(d))).join('; ')}.</p>${verApp}</div>`;
      await enviarEmail({para: process.env.EMAIL_AVISOS.split(',').map((s) => s.trim()),
        assunto: `Aprovado · ${link.cliente} · ${oks.length} ${oks.length === 1 ? 'peça' : 'peças'}`, html}).catch(() => {});
    }
    await avisar({gestao: true, nomes: ['luana']}, {titulo: `${link.cliente} aprovou`, tag: 'aprovacao-' + link.cliente,
      texto: `${oks.length} ${oks.length === 1 ? 'peça aprovada' : 'peças aprovadas'}`, url: `/#/calendario/${encodeURIComponent(link.cliente)}`});
  }
}

// Portal do cliente: calendário do mês, resultados do Instagram e posts recentes (só leitura)
async function portal(cliente) {
  const c = encodeURIComponent(cliente);
  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const ini = hoje.slice(0, 8) + '01';
  const fimProx = new Date(Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) + 1, 0)).toISOString().slice(0, 10);
  const seisMeses = new Date(Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) - 7, 1)).toISOString().slice(0, 10);
  const trinta = new Date(Date.now() - 31 * 864e5).toISOString();
  const [cal, met, posts, env] = await Promise.all([
    db(`calendario?cliente=eq.${c}&data=gte.${ini}&data=lte.${fimProx}&select=id,data,formato,tema,status&order=data.asc`).catch(() => []),
    db(`social_metricas?cliente=eq.${c}&mes=gte.${seisMeses}&select=rede,mes,seguidores,novos_seguidores,alcance,impressoes,engajamento,posts&order=mes.asc`).catch(() => []),
    db(`posts_redes?cliente=eq.${c}&data=gte.${encodeURIComponent(trinta)}&select=data,tipo,link,legenda,curtidas,comentarios&order=data.desc&limit=30`).catch(() => []),
    db(`envios?cliente=eq.${c}&tipo=eq.relatorio&select=enviado_em,periodo&order=enviado_em.desc&limit=6`).catch(() => [])]);
  return {calendario: cal, metricas: met, posts: posts.map((p) => ({...p, legenda: String(p.legenda || '').slice(0, 160)})), relatorios: env, hoje};
}


// ---------- Links de card: artigo para o presidente aprovar, e a fila da Débora/editor ----------
// Tabela links_card: token, tipo ('artigo' | 'fila'), card_id, pessoa, cliente, quadro
async function linkDoToken(t) {
  if (!t || !/^[A-Za-z0-9_-]{20,80}$/.test(t)) return null;
  const [l] = await db(`links_card?token=eq.${t}&ativo=eq.true&select=*`).catch(() => []);
  return l || null;
}
const lerTrello = async (caminho) => {
  const sep = caminho.includes('?') ? '&' : '?';
  const r = await fetch(`https://api.trello.com/1/${caminho}${sep}key=${trelloKey()}&token=${trelloToken()}`);
  if (!r.ok) throw new Error('Trello ' + r.status);
  return r.json();
};
const quem = (l) => l.pessoa || 'Presidente';
const LUANA = () => process.env.TRELLO_USUARIO_LUANA || 'luana88138451';

async function linkCard(req, res, kq) {
  const b = req.method === 'POST' ? await corpo(req) : {};
  const l = await linkDoToken(kq || b.k);
  if (!l) return json(res, 404, {erro: 'Link inválido ou desativado.'});
  const q = new URL(req.url, 'http://x').searchParams;

  // arquivo anexado ao card (imagem da arte/foto), só do card deste link
  if (req.method === 'GET' && q.get('a')) {
    const card = q.get('c') || l.card_id;
    if (l.tipo === 'artigo' && card !== l.card_id) return json(res, 403, {erro: 'Sem acesso'});
    if (!/^[0-9a-f]{24}$/i.test(card) || !/^[0-9a-f]{24}$/i.test(q.get('a'))) return json(res, 400, {erro: 'Pedido inválido'});
    const r = await baixarAnexo(card, q.get('a'));
    if (!r || r.grande) return json(res, 404, {erro: 'Arquivo indisponível'});
    res.statusCode = 200; res.setHeader('Content-Type', r.tipo); res.setHeader('Cache-Control', 'private, max-age=3600'); return res.end(r.buf);
  }

  if (l.tipo === 'artigo') {
    if (req.method === 'GET') {
      const c = await lerTrello(`cards/${l.card_id}?fields=name,desc,shortUrl,idList&list=true`);
      const anexos = (await anexosDoCard(l.card_id)).map((a) => ({id: a.id, nome: a.name, tipo: a.mimeType.startsWith('image/') ? 'imagem' : 'arquivo'}));
      const com = await lerTrello(`cards/${l.card_id}/actions?filter=commentCard&limit=30`).catch(() => []);
      const minhas = com.filter((a) => String(a.data?.text || '').startsWith(`[${quem(l)}]`)).map((a) => ({data: a.date, texto: String(a.data.text).replace(/^\[[^\]]+\]\s*/, '')}));
      return json(res, 200, {tipo: 'artigo', pessoa: quem(l), cliente: l.cliente, titulo: c.name.replace(/^\s*\d{1,2}\/\d{1,2}\s*/, ''), texto: c.desc, lista: c.list?.name || '', anexos, historico: minhas});
    }
    if (!trelloTokenEscrita()) return json(res, 500, {erro: 'O envio está desligado no momento. Avise a Mzen.'});
    const p = quem(l);
    if (b.acao === 'foto') {   // {nome, tipo, base64}
      const buf = Buffer.from(String(b.base64 || ''), 'base64');
      if (!buf.length || buf.length > 4.2e6) return json(res, 400, {erro: 'Foto grande demais (máximo 4 MB).'});
      const fd = new FormData();
      fd.append('file', new Blob([buf], {type: b.tipo || 'image/jpeg'}), `${p.split(' ')[0]} - ${String(b.nome || 'foto.jpg').slice(0, 80)}`);
      const r = await fetch(`https://api.trello.com/1/cards/${l.card_id}/attachments?key=${trelloKey()}&token=${trelloTokenEscrita()}`, {method: 'POST', body: fd});
      if (!r.ok) return json(res, 502, {erro: 'Não foi possível enviar a foto.'});
      return json(res, 200, {ok: true});
    }
    const texto = String(b.texto || '').slice(0, 4000).trim();
    if (b.acao === 'referencias') {
      if (!texto) return json(res, 400, {erro: 'Escreva as referências.'});
      await comentarCard(l.card_id, `[${p}] Referências enviadas pelo link de aprovação:\n\n${texto}`);
      return json(res, 200, {ok: true});
    }
    if (b.acao === 'ajuste' || b.acao === 'aprovado') {
      if (b.acao === 'ajuste' && !texto) return json(res, 400, {erro: 'Escreva o que gostaria de ajustar.'});
      await comentarCard(l.card_id, b.acao === 'aprovado' ? `[${p}] APROVOU o artigo pelo link.${texto ? '\n\n' + texto : ''}` : `[${p}] Pediu ajuste pelo link:\n\n${texto}`);
      await moverCard(l.card_id, b.acao === 'aprovado' ? ['Aprovados', 'Aprovado', 'APROVADOS', 'Aprovado pelo cliente'] : ['Em alteração', 'EM ALTERAÇÃO', 'Ajustes', 'Ajustes e Alteração', 'Alterar']).catch(() => null);
      const card = await lerTrello(`cards/${l.card_id}?fields=name,shortUrl`).catch(() => ({}));
      await avisar({gestao: true, nomes: ['luana']}, {titulo: `${p} ${b.acao === 'aprovado' ? 'aprovou' : 'pediu ajuste'}`, tag: 'artigo-' + l.card_id,
        texto: `${String(card.name || 'Artigo').slice(0, 80)}${texto ? ' · ' + texto.slice(0, 80) : ''}`, url: card.shortUrl || '/'}).catch(() => 0);
      if (process.env.EMAIL_AVISOS) await enviarEmail({para: process.env.EMAIL_AVISOS.split(',').map((x) => x.trim()),
        assunto: `${b.acao === 'aprovado' ? 'Aprovado' : 'Ajuste'} · ${p} · ${String(card.name || 'artigo').slice(0, 60)}`,
        html: `<div style="font-family:Arial,sans-serif;max-width:600px"><h2>${esc(p)} ${b.acao === 'aprovado' ? 'aprovou' : 'pediu ajuste em'} ${esc(card.name || 'um artigo')}</h2>${texto ? `<p style="border-left:3px solid #F5A524;padding-left:10px;white-space:pre-wrap">${esc(texto)}</p>` : ''}${card.shortUrl ? `<p><a href="${card.shortUrl}">Abrir no Trello</a></p>` : ''}</div>`}).catch(() => {});
      return json(res, 200, {ok: true});
    }
    return json(res, 400, {erro: 'Ação inválida'});
  }

  if (l.tipo === 'fila') {   // a fila de quem faz as peças (Débora no design, editor no vídeo)
    const quadro = l.quadro || QUADROS_TRELLO.Design;
    if (req.method === 'GET') {
      const [listas, cards] = await Promise.all([lerTrello(`boards/${quadro}/lists?fields=name&filter=open`), lerTrello(`boards/${quadro}/cards?filter=open&fields=name,idList,shortUrl,dateLastActivity`)]);
      const nome = Object.fromEntries(listas.map((x) => [x.id, x.name]));
      const ALVO = /^(demandas|ajustes|edi[çc][ãa]o em andamento)/i;
      const meus = cards.filter((c) => ALVO.test(nome[c.idList] || '') && /^\s*\d{1,2}\/\d{1,2}/.test(c.name));
      const ids = meus.map((c) => c.id);
      const [esp, cal] = await Promise.all([
        ids.length ? db(`espelhos?card_origem=in.(${ids.join(',')})&select=card_origem,situacao`).catch(() => []) : [],
        ids.length ? db(`calendario?id=in.(${ids.map((x) => 'tr-' + x).join(',')})&select=id,status,comentario_cliente`).catch(() => []) : []]);
      const ultimoAjuste = await Promise.all(meus.filter((c) => /^ajustes/i.test(nome[c.idList])).map(async (c) => {
        const a = await lerTrello(`cards/${c.id}/actions?filter=commentCard&limit=1`).catch(() => []);
        return [c.id, a[0] ? String(a[0].data?.text || '').slice(0, 600) : null];
      }));
      const aj = Object.fromEntries(ultimoAjuste);
      return json(res, 200, {tipo: 'fila', pessoa: l.pessoa, itens: meus.map((c) => {
        const clienteAprovou = esp.some((e) => e.card_origem === c.id && e.situacao === 'aprovado') || cal.some((x) => x.id === 'tr-' + c.id && x.status === 'aprovado');
        return {id: c.id, nome: c.name, lista: nome[c.idList], link: c.shortUrl, clienteAprovou, ultimoComentario: aj[c.id] || null};
      })});
    }
    if (!trelloTokenEscrita()) return json(res, 500, {erro: 'O envio está desligado no momento. Avise a Cilene.'});
    if (!/^[0-9a-f]{24}$/i.test(b.card || '')) return json(res, 400, {erro: 'Card inválido'});
    const card = await lerTrello(`cards/${b.card}?fields=name,idBoard,shortUrl`);
    const qd = await lerTrello(`boards/${quadro}?fields=id`);
    if (card.idBoard !== qd.id) return json(res, 403, {erro: 'Este card não é da sua fila.'});
    const p = (l.pessoa || 'Débora').split(' ')[0];
    const obs = String(b.texto || '').slice(0, 2000).trim();
    if (b.acao === 'revisao') {   // terminou: vai para a revisão da Cilene
      await moverCard(b.card, ['Aprovação Interna']);
      if (obs) await comentarCard(b.card, `${p}: ${obs}`);
      await avisar({gestao: true}, {titulo: `${p} terminou uma peça`, tag: 'revisao-' + b.card, texto: `${card.name.slice(0, 90)} · está na sua revisão`, url: '/#/producao'}).catch(() => 0);
      return json(res, 200, {ok: true, para: 'Aprovação interna'});
    }
    if (b.acao === 'aprovado') {   // ajuste pedido depois que o cliente já aprovou: volta direto para Aprovados e avisa a Luana
      await moverCard(b.card, ['Aprovados', 'Aprovado pelo cliente']);
      await comentarCard(b.card, `@${LUANA()} ${p} terminou o ajuste (o cliente já tinha aprovado). Pode seguir.${obs ? '\n\n' + obs : ''}`);
      await avisar({nomes: ['luana']}, {titulo: `${p} terminou o ajuste`, tag: 'aprovado-' + b.card, texto: `${card.name.slice(0, 90)} · está em Aprovados`, url: '/#/producao'}).catch(() => 0);
      return json(res, 200, {ok: true, para: 'Aprovados'});
    }
    return json(res, 400, {erro: 'Ação inválida'});
  }
  return json(res, 400, {erro: 'Link inválido'});
}
