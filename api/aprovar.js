// Página pública de aprovação: o cliente abre /aprovar.html?t=TOKEN, sem login.
// GET  ?t=TOKEN            → peças do calendário enviadas para aprovação
// POST {t, decisoes:[{id, decisao:'aprovado'|'ajuste', comentario}], nome}
import {db, enviarEmail, esc, json, corpo, linkValido, anexosDoCard, trelloTokenEscrita, trelloW, moverCard, comentarCard} from './_util.js';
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
    if (req.method === 'GET') {
      const t0 = new URL(req.url, 'http://x').searchParams.get('t') || '';
      const t = (t0.match(/[A-Za-z0-9_-]{20,}/) || [t0])[0];
      const link = await linkValido(t);
      if (!link) return json(res, 404, {erro: 'Link inválido ou desativado.'});
      const [cli] = await db(`clientes?nome=eq.${encodeURIComponent(link.cliente)}&select=nome,nome_exibicao,estrategia`);
      const parte = new URL(req.url, 'http://x').searchParams.get('parte');
      if (parte === 'portal') return link.ids ? json(res, 200, {calendario: [], metricas: [], posts: [], relatorios: [], semPortal: true}) : json(res, 200, await portal(link.cliente));
      // abertas + as respondidas nos últimos 14 dias (o histórico antigo não volta para o cliente)
      const corte = new Date(Date.now() - 14 * 864e5).toISOString();
      const filtro = link.ids ? `id=in.(${link.ids.map(encodeURIComponent).join(',')})` : 'grupo=is.null';
      const posts = await db(`calendario?cliente=eq.${encodeURIComponent(link.cliente)}&${filtro}&status=in.(enviado,aprovado,ajuste)` +
        `&or=(status.in.(enviado,ajuste),decidido_em.gte.${corte})` +
        `&select=id,data,semana,formato,publico,pilar,tema,texto,legenda,hashtags,observacoes,link_peca,status,comentario_cliente,aprovacao_auto,versao,ajuste_anterior&order=data.asc`);
      await comMidias(posts, t);
      // estratégia vai junto (sem o HTML das news, que vem só no portal)
      const est = cli?.estrategia ? {...cli.estrategia, email: cli.estrategia.email ? {...cli.estrategia.email, news: undefined, temNews: Object.keys(cli.estrategia.email.news || {})} : undefined} : null;
      if (link.ids) return json(res, 200, {cliente: link.titulo || cli?.nome_exibicao || link.cliente, periodo: link.periodo, posts, avulso: true,
        horas: posts.some((p) => p.aprovacao_auto !== false) ? +(process.env.APROVACAO_TACITA_HORAS ?? 48) || null : null});
      return json(res, 200, {cliente: cli?.nome_exibicao || link.cliente, periodo: link.periodo, posts, estrategia: est, horas: +(process.env.APROVACAO_TACITA_HORAS ?? 48) || null});
    }
    if (req.method === 'POST') {
      const b = await corpo(req);
      const link = await linkValido(b.t);
      if (!link) return json(res, 404, {erro: 'Link inválido ou desativado.'});
      const nome = String(b.nome || 'Cliente').slice(0, 80);
      const feitas = [];
      for (const d of (b.decisoes || []).slice(0, 200)) {
        if (!['aprovado', 'ajuste'].includes(d.decisao) || !/^[\w-]{1,80}$/.test(d.id)) continue;
        if (link.ids && !link.ids.includes(d.id)) continue;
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

  // Aprovações: vão para a gestão e para o atendimento (quem posta precisa saber que pode agendar)
  if (oks.length) {
    const paraOk = [...new Set([...(process.env.EMAIL_AVISOS || '').split(','), ...equipe.filter((p) => /atendimento/i.test(p.papel || '')).map((p) => p.email)]
      .map((s) => String(s || '').trim().toLowerCase()).filter(Boolean))];
    if (paraOk.length) {
      const html = `<div style="font-family:Arial,sans-serif;max-width:600px">${barra}
        <h2>${esc(link.cliente)} aprovou ${oks.length} ${oks.length === 1 ? 'peça' : 'peças'}</h2>
        <p>${esc(nome)} aprovou: ${oks.map((d) => esc(rotulo(d))).join('; ')}.</p><p><b>Próximo passo:</b> agendar a publicação na data combinada.</p>${verApp}</div>`;
      await enviarEmail({para: paraOk,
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
  const [cal, met, posts, env, cli, cards] = await Promise.all([
    db(`calendario?cliente=eq.${c}&grupo=is.null&data=gte.${ini}&data=lte.${fimProx}&select=id,data,semana,formato,publico,pilar,tema,texto,legenda,hashtags,observacoes,status&order=data.asc`).catch(() => []),
    db(`social_metricas?cliente=eq.${c}&mes=gte.${seisMeses}&select=rede,mes,seguidores,novos_seguidores,alcance,impressoes,engajamento,posts&order=mes.asc`).catch(() => []),
    db(`posts_redes?cliente=eq.${c}&rede=eq.Instagram&data=gte.${encodeURIComponent(trinta)}&select=data,tipo,link,legenda,curtidas,comentarios&order=data.desc&limit=30`).catch(() => []),
    db(`envios?cliente=eq.${c}&tipo=eq.relatorio&select=enviado_em,periodo&order=enviado_em.desc&limit=6`).catch(() => []),
    db(`clientes?nome=eq.${c}&select=estrategia,inicio`).catch(() => []),
    db(`cards?cliente=eq.${c}&select=etapa,data_post,desde`).catch(() => [])]);
  // Jornada: quantas peças estão em cada etapa agora (só contagens, sem títulos internos)
  const etapas = {};
  for (const k of cards) etapas[k.etapa] = (etapas[k.etapa] || 0) + 1;
  const postados = cards.filter((k) => k.etapa === 'Postado');
  const corte30 = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const datas = cards.map((k) => k.data_post || k.desde).filter(Boolean).sort();
  const jornada = {etapas, postados: postados.length, postados30: postados.filter((k) => (k.data_post || k.desde || '') >= corte30).length,
    desde: cli[0]?.inicio || datas[0] || null};
  return {calendario: cal, metricas: met, posts: posts.map((p) => ({...p, legenda: String(p.legenda || '').slice(0, 160)})), relatorios: env, hoje,
    jornada, estrategia: cli[0]?.estrategia || null};
}
