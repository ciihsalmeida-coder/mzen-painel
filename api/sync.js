import {trelloKey, trelloToken, trelloTokenEscrita, moverCard, sincronizarEspelhos} from './_util.js';
import {avisar} from './_push.js';
// Sincroniza Trello → Supabase e manda os avisos do dia por e-mail.
// Roda sozinho pela Vercel (vercel.json → crons) e pelo botão "Atualizar agora" do app.
import {montarDiario} from './_diario.js';
import {db, upsert, usuarioDaEquipe, enviarEmail, enviarWhatsapp, hojeSP, esc, json, precisa, emailsFinanceiro} from './_util.js';
import {transformarTrello, transformarChecklists, comPrazo, ajustarRealidade, mais, indicadores, alertas, pessoas, fmtData, tiraData, contasDoMes, lembretesCaixa, retiradasMes, faturamentoMzen, somaMesL} from '../assets/logic.js';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

async function trello(caminho) {
  precisa('TRELLO_KEY', 'TRELLO_TOKEN');
  const sep = caminho.includes('?') ? '&' : '?';
  const r = await fetch(`https://api.trello.com/1/${caminho}${sep}key=${trelloKey()}&token=${trelloToken()}`);
  if (!r.ok) throw new Error(`Trello ${caminho.split('?')[0]}: ${r.status} ${await r.text()}`);
  return r.json();
}

async function lerQuadro(quadro, area, desde) {
  const [listas, cards] = await Promise.all([
    trello(`boards/${quadro}/lists?fields=name&filter=open`),
    trello(`boards/${quadro}/cards?filter=open&fields=name,idList,labels,dateLastActivity,shortUrl,desc&attachments=true&attachment_fields=url,isUpload,name`)]);
  const acoes = []; let antes = '';
  for (let i = 0; i < 10; i++) {
    const pagina = await trello(`boards/${quadro}/actions?filter=updateCard:idList,createCard,commentCard&limit=1000&since=${desde}` +
      `&memberCreator=true&memberCreator_fields=fullName${antes ? '&before=' + antes : ''}`);
    acoes.push(...pagina.map((a) => ({id: a.id, type: a.type, date: a.date, memberCreator: a.memberCreator,
      data: {card: a.data?.card && {id: a.data.card.id, name: a.data.card.name}, list: a.data?.list, listBefore: a.data?.listBefore, listAfter: a.data?.listAfter}})));
    if (pagina.length < 1000) break;
    antes = pagina[pagina.length - 1].id;
  }
  return {area, listas, cards: cards.map((c) => ({...c, labels: (c.labels || []).map((l) => ({name: l.name}))})), acoes};
}

async function lerChecklistsMzen(quadro, hoje) {
  const listas = await trello(`boards/${quadro}/lists?fields=name&filter=open`);
  const m = +hoje.slice(5, 7) - 1;
  const nomes = [MESES[m], MESES[(m + 11) % 12]];
  const alvo = listas.filter((l) => nomes.includes(l.name.trim().toLowerCase()));
  const diarios = [];
  for (const l of alvo) {
    const cards = await trello(`lists/${l.id}/cards?fields=name`);
    for (const c of cards.filter((x) => /^\s*\d{1,2}\/\d{1,2}/.test(x.name))) {
      // só nomes e itens de checklist: as descrições dos cards (que guardam senhas) nunca são lidas
      const cls = await trello(`cards/${c.id}/checklists?fields=name&checkItem_fields=name,state`);
      diarios.push({name: c.name, checklists: cls});
    }
  }
  return transformarChecklists(diarios, hoje).filter((i) => i.data > new Date(Date.parse(hoje) - 35 * 864e5).toISOString().slice(0, 10) && i.data <= hoje);
}

// Resultados das redes pelo Windsor.ai: Instagram (Insights e/ou dados públicos) e LinkedIn.
// Liga cada conta ao cliente pelo @ cadastrado em Configurações ou pelo código do cliente no nome da conta.
const normaliza = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
async function windsor(conector, campos, de, ate) {
  const r = await fetch(`https://connectors.windsor.ai/${conector}?api_key=${encodeURIComponent(process.env.WINDSOR_API_KEY.trim())}&date_from=${de}&date_to=${ate}&fields=${campos}`);
  if (!r.ok) throw new Error(`${conector} ${r.status} ${(await r.text()).slice(0, 120)}`);
  const j = await r.json(); return j.data || [];
}
async function sincronizarRedes(hoje) {
  if (!process.env.WINDSOR_API_KEY) return 'Windsor não configurado';
  const clientes = await db('clientes?select=nome,nome_exibicao,instagram');
  const acha = (conta) => {
    const n = normaliza(conta); if (!n) return null;
    const porArroba = clientes.find((c) => c.instagram && normaliza(c.instagram) === n);
    if (porArroba) return porArroba.nome;
    const porNome = clientes.filter((c) => n.includes(normaliza(c.nome)) && normaliza(c.nome).length >= 3).sort((a, b) => b.nome.length - a.nome.length)[0];
    return porNome?.nome || null;
  };
  const mesAtual = hoje.slice(0, 7) + '-01';
  const d = new Date(mesAtual + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); const mesAnt = d.toISOString().slice(0, 10);
  const mesDe = (data) => String(data).slice(0, 7) + '-01';
  const linhas = {}; const log = [];
  const linha = (cli, rede, mes) => (linhas[`${cli}|${rede}|${mes}`] ||= {cliente: cli, rede, mes, seguidores: null, novos_seguidores: null, alcance: null, impressoes: null, engajamento: null, posts: null});
  const soma = (o, k, v) => { if (v == null || isNaN(+v)) return; o[k] = (o[k] || 0) + +v; };

  // Instagram público: seguidores (hoje) e posts/curtidas/comentários dos posts do mês
  try {
    const rows = await windsor('instagram_public', 'account_name,profile_followers_count,media_id,media_timestamp,media_like_count,media_comments_count,media_type,media_product_type,media_permalink,media_caption', mesAnt, hoje);
    const vistos = new Set(); const posts = [];
    for (const l of rows) {
      const cli = acha(l.account_name); if (!cli) continue;
      if (l.media_id && l.media_timestamp && !posts.some((p) => p.id === String(l.media_id))) posts.push({id: String(l.media_id), cliente: cli, rede: 'Instagram', conta: l.account_name,
        data: new Date(l.media_timestamp).toISOString(), tipo: l.media_product_type === 'REELS' || l.media_type === 'REEL' ? 'Reels' : l.media_type === 'CAROUSEL_ALBUM' ? 'Carrossel' : l.media_type === 'VIDEO' ? 'Vídeo' : 'Imagem',
        link: l.media_permalink || null, legenda: String(l.media_caption || '').slice(0, 160) || null, curtidas: +l.media_like_count || 0, comentarios: +l.media_comments_count || 0, lido_em: new Date().toISOString()});
      if (l.profile_followers_count) linha(cli, 'Instagram', mesAtual).seguidores = Math.max(linha(cli, 'Instagram', mesAtual).seguidores || 0, +l.profile_followers_count);
      if (!l.media_id || vistos.has(l.media_id) || !l.media_timestamp) continue; vistos.add(l.media_id);
      const m = mesDe(l.media_timestamp); if (m !== mesAtual && m !== mesAnt) continue;
      const o = linha(cli, 'Instagram', m); soma(o, 'posts', 1); soma(o, 'engajamento', (+l.media_like_count || 0) + (+l.media_comments_count || 0));
    }
    if (posts.length) await upsert('posts_redes', posts).catch((e) => log.push('posts: ' + e.message.slice(0, 60)));
    log.push(`IG público ${vistos.size} posts`);
  } catch (e) { log.push('IG público: ' + e.message); }

  // Instagram Insights (quando a conta foi conectada com o login do cliente): alcance e visualizações
  try {
    const rows = await windsor('instagram', 'account_name,date,reach,views,follower_count,followers_count', mesAnt, hoje);
    let n = 0;
    for (const l of rows) {
      const cli = acha(l.account_name); if (!cli || !l.date) continue; n++;
      const o = linha(cli, 'Instagram', mesDe(l.date));
      soma(o, 'alcance', l.reach); soma(o, 'impressoes', l.views); soma(o, 'novos_seguidores', l.follower_count);
      if (l.followers_count) o.seguidores = Math.max(o.seguidores || 0, +l.followers_count);
    }
    log.push(`IG insights ${n} linhas`);
  } catch (e) { log.push('IG insights: ' + e.message.slice(0, 60)); }

  // LinkedIn das páginas
  try {
    const rows = await windsor('linkedin_organic', 'account_name,date,account_analytics_impression_count,account_analytics_total_engagements,followers_gain_organic,organization_follower_count', mesAnt, hoje);
    for (const l of rows) {
      const cli = acha(l.account_name); if (!cli || !l.date) continue;
      const o = linha(cli, 'LinkedIn', mesDe(l.date));
      soma(o, 'impressoes', l.account_analytics_impression_count); soma(o, 'engajamento', l.account_analytics_total_engagements); soma(o, 'novos_seguidores', l.followers_gain_organic);
      if (l.organization_follower_count) o.seguidores = Math.max(o.seguidores || 0, +l.organization_follower_count);
    }
    log.push(`LinkedIn ok`);
    // posts da página: servem de prova de que a peça foi ao ar (artigos e posts do LinkedIn)
    const ps = await windsor('linkedin_organic', 'account_name,share_id,ugc_post_id,share_published_time,share_post_type,share_text,share_like_count,share_comment_count', mesAnt, hoje).catch(() => []);
    const vistosLi = new Set(); const postsLi = [];
    for (const l of ps) {
      const id = String(l.ugc_post_id || l.share_id || ''); const cli = acha(l.account_name);
      if (!id || !cli || !l.share_published_time || vistosLi.has(id)) continue; vistosLi.add(id);
      postsLi.push({id: 'li-' + id, cliente: cli, rede: 'LinkedIn', conta: l.account_name, data: new Date(l.share_published_time).toISOString(),
        tipo: l.share_post_type === 'reference' ? 'Artigo' : l.share_post_type || 'Post', link: `https://www.linkedin.com/feed/update/${id.startsWith('urn:') ? id : 'urn:li:share:' + id}`,
        legenda: String(l.share_text || '').replace(/\{hashtag\|\\?#\|([^}]*)\}/g, '#$1').replace(/@\[([^\]]*)\]\([^)]*\)/g, '$1').slice(0, 300) || null,
        curtidas: +l.share_like_count || 0, comentarios: +l.share_comment_count || 0, lido_em: new Date().toISOString()});
    }
    if (postsLi.length) await upsert('posts_redes', postsLi).catch((e) => log.push('posts LinkedIn: ' + e.message.slice(0, 60)));
    log.push(`LinkedIn ${postsLi.length} posts`);
  } catch (e) { log.push('LinkedIn: ' + e.message.slice(0, 60)); }

  // não apaga seguidores já gravados do mês anterior com null
  const ls = Object.values(linhas).map((o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v != null || ['cliente', 'rede', 'mes'].includes(k))));
  for (const l of ls) await upsert('social_metricas', [l], 'cliente,rede,mes');
  return `redes: ${ls.length} linhas (${log.join('; ')})`;
}

export async function sincronizar() {
  const hoje = hojeSP();
  const inicio = new Date().toISOString();
  const desde = new Date(Date.now() - 35 * 864e5).toISOString();
  const quadros = await Promise.all([
    lerQuadro(process.env.TRELLO_QUADRO_EDITOR || '0p3cFTU9', 'Edição de vídeo', desde),
    lerQuadro(process.env.TRELLO_QUADRO_DESIGN || 'UDMjk2MJ', 'Design', desde)]);
  const {cards, acoes} = transformarTrello(quadros, hoje);
  const itens = await lerChecklistsMzen(process.env.TRELLO_QUADRO_MZEN || 'ZQs3bcr8', hoje);
  await upsert('cards', cards.map((c) => ({...c, atualizado_em: inicio})));
  await db(`cards?atualizado_em=lt.${encodeURIComponent(inicio)}`, {method: 'DELETE'});
  await upsert('acoes', acoes);
  await upsert('checklist_itens', itens);
  const redes = await sincronizarRedes(hoje).catch((e) => 'redes: ' + e.message);
  return {hoje, cards, acoes, itens, redes};
}

function emailAvisos({hoje, cards, acoes, itens, posts = [], fechamentos = []}, appUrl) {
  const cp = ajustarRealidade(comPrazo(cards), {posts, fechamentos, hoje});
  const ind = indicadores(cp, itens, hoje);
  const av = alertas(cp, itens, hoje);
  const pe = pessoas(acoes, cp, itens, hoje);
  const cor = {alta: '#E5484D', media: '#F5A524', baixa: '#8B8D98'};
  const linha = (a) => `<tr><td style="padding:10px 0;border-bottom:1px solid #eee;vertical-align:top">
    <span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${cor[a.nivel]};margin-right:8px"></span>
    <b>${esc(a.cliente || a.quem)}</b> · ${esc(a.texto)}
    ${a.tipo === 'Postagem esquecida' ? `<div style="color:#666;font-size:13px;margin:4px 0 0 17px">${a.cards.slice(0, 4).map((c) => esc(tiraData(c.card))).join(' · ')}</div>` : ''}
    <div style="color:#7B2BE9;font-size:13px;margin:4px 0 0 17px">→ ${esc(a.acao)} · ${esc(a.quem)}</div></td></tr>`;
  const urgentes = av.filter((a) => a.nivel === 'alta');
  const kpi = (v, r, c) => `<td style="padding:12px;border:1px solid #eee;border-radius:8px;text-align:center"><div style="font-size:26px;font-weight:600;color:${c}">${v ?? '—'}</div><div style="font-size:12px;color:#666">${r}</div></td>`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;margin:auto;color:#1b1b1f">
    <div style="height:5px;background:linear-gradient(90deg,#7B2BE9,#4A78E2,#2DB7E0)"></div>
    <h2 style="margin:18px 0 4px">Avisos do dia · ${fmtData(hoje)}</h2>
    <p style="color:#666;margin:0 0 16px">Fluxo da Mzen lido do Trello agora de manhã.</p>
    <table style="width:100%;border-collapse:separate;border-spacing:6px"><tr>
      ${kpi(ind.pontualidade != null ? ind.pontualidade + '%' : '—', 'pontualidade 30 dias', '#7B2BE9')}
      ${kpi(ind.fora_mzen, 'fora do prazo (Mzen)', '#E5484D')}${kpi(ind.sem_postar, 'aprovados sem postar', '#E5484D')}${kpi(ind.esperando_cliente, 'esperando cliente', '#F5A524')}</tr></table>
    <h3 style="margin:22px 0 4px">Urgente</h3><table style="width:100%">${urgentes.length ? urgentes.slice(0, 10).map(linha).join('') : '<tr><td>Nada urgente hoje. 🎉</td></tr>'}</table>
    <h3 style="margin:22px 0 4px">Atenção</h3><table style="width:100%">${av.filter((a) => a.nivel !== 'alta').slice(0, 6).map(linha).join('') || '<tr><td>—</td></tr>'}</table>
    <h3 style="margin:22px 0 4px">Equipe nos últimos 30 dias</h3>
    <table style="width:100%">${pe.map((p) => `<tr><td style="padding:6px 0;border-bottom:1px solid #eee"><b>${esc(p.pessoa)}</b> · ${p.destaque.valor} ${p.destaque.rotulo} · ${p.metricas.slice(0, 2).map((m) => `${esc(m.nome)}: ${m.valor ?? '—'}${m.unidade === '%' ? '%' : ' ' + m.unidade}`).join(' · ')}</td></tr>`).join('')}</table>
    ${appUrl ? `<p style="margin:24px 0"><a href="${appUrl}" style="background:#7B2BE9;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Abrir o painel</a></p>` : ''}
  </div>`;
  return {html, urgentes: urgentes.length};
}

export default async function handler(req, res) {
  const cron = req.headers.authorization === `Bearer ${process.env.CRON_SECRET}` && process.env.CRON_SECRET;
  const usuario = cron ? null : await usuarioDaEquipe(req).catch(() => null);
  if (!cron && !usuario) return json(res, 401, {erro: 'Sem permissão'});
  try {
    const r = await sincronizar();
    // regra das 48h úteis no calendário: o que foi enviado e não teve resposta vira aprovado
    let tacitas = 0;
    if (trelloTokenEscrita()) await sincronizarEspelhos().catch(() => 0);   // o que o cliente decidiu no quadro dele vem antes da regra das 48h
    // Postagens agendadas para a próxima hora e meia: avisa no celular quem posta (uma vez por postagem)
    try {
      const ate = new Date(Date.now() + 90 * 60e3).toISOString();
      const prox = await db(`agendamentos?status=eq.agendado&avisado=eq.false&quando=lte.${ate}&select=id,cliente,titulo,rede,quando`);
      for (const a of prox) {
        const hora = new Date(a.quando).toLocaleTimeString('pt-BR', {timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit'});
        await avisar({nomes: ['luana'], gestao: true}, {titulo: `Postar às ${hora}: ${a.cliente}`, texto: `${String(a.titulo || 'Peça').slice(0, 90)} · ${a.rede}`, url: '/#/postagens', tag: 'post-' + a.id}).catch(() => 0);
        await db(`agendamentos?id=eq.${a.id}`, {method: 'PATCH', body: {avisado: true}, headers: {Prefer: 'return=minimal'}});
      }
    } catch {}
    const horas = +(process.env.APROVACAO_TACITA_HORAS ?? 48);
    if (horas) {
      let lim = new Date(); let uteis = 0; while (uteis < Math.ceil(horas / 24)) { lim = new Date(lim.getTime() - 864e5); const w = lim.getUTCDay(); if (w && w !== 6) uteis++; }
      const r2 = await db(`calendario?status=eq.enviado&aprovacao_auto=not.is.false&enviado_em=lt.${lim.toISOString()}&select=id`, {method: 'PATCH', headers: {Prefer: 'return=representation'},
        body: {status: 'aprovado', decidido_em: new Date().toISOString(), decidido_por: `Aprovação automática (${horas}h úteis sem resposta)`}}).catch(() => []);
      tacitas = Array.isArray(r2) ? r2.length : 0;
      if (tacitas && trelloTokenEscrita()) await Promise.all(r2.filter((x) => x.id.startsWith('tr-')).map(async (x) => {
        await moverCard(x.id.slice(3), ['Aprovado pelo cliente', 'Aprovados']).catch(() => null);
        const [e] = await db(`espelhos?card_origem=eq.${x.id.slice(3)}&situacao=eq.para%20aprova%C3%A7%C3%A3o&select=card_cliente`).catch(() => []);
        if (e) { await moverCard(e.card_cliente, ['Aprovados', 'Aprovado']).catch(() => null);
          await db(`espelhos?card_origem=eq.${x.id.slice(3)}`, {method: 'PATCH', body: {situacao: 'aprovado', atualizado_em: new Date().toISOString()}, headers: {Prefer: 'return=minimal'}}).catch(() => null); }
      }));
    }
    let email = 'não enviado';
    const noite = /tipo=noite/.test(req.url || '');
    if (cron && noite && process.env.EMAIL_AVISOS) {
      const d = await montarDiario(r.hoje, 'Luana', r.cards);
      await enviarEmail({para: process.env.EMAIL_AVISOS.split(',').map((s) => s.trim()),
        assunto: d.enviado ? `📋 Diário da Luana · ${fmtData(r.hoje)} · ${d.declarados}/${d.previstos} postados` : `⚠️ Luana não fechou o dia · ${fmtData(r.hoje)}`, html: d.html});
      email = 'diário enviado';
    } else if (cron && /tipo=hora/.test(req.url || '')) {
      email = 'leitura de hora em hora (sem e-mail)';
      // 9h e 15h (12h e 18h UTC): o que já foi aprovado e tem data de hoje ou já passou (últimos 30 dias) e ainda não saiu
      if ([12, 18].includes(new Date().getUTCHours())) email += await avisoFaltaPostar(r.hoje).catch((e) => ' · falta postar falhou: ' + e.message);
      // 9h: contas que vencem em 2 dias, recebimentos atrasados, notas a emitir e retirada acima do combinado
      if (new Date().getUTCHours() === 12) email += await avisoCaixa(r.hoje).catch((e) => ' · caixa falhou: ' + e.message);
      // 17h (20h UTC): lembrete no celular da Luana se o dia ainda não foi fechado
      if (new Date().getUTCHours() === 20) {
        const fech = await db(`fechamentos?data=eq.${r.hoje}&select=data`).catch(() => []);
        if (!fech.length) { const n = await avisar({nomes: ['luana']}, {titulo: 'Falta fechar o dia', texto: 'Até 17h30: marque o que foi ao ar, o que foi reagendado e o que não saiu.', url: '/#/luana', tag: 'fechamento'}); email += n ? ' · lembrete no celular' : ''; }
      }
    } else if (cron && process.env.EMAIL_AVISOS) {
      const d14 = mais(r.hoje, -14);
      const [posts, fechamentos] = await Promise.all([db(`posts_redes?data=gte.${d14}&select=id,cliente,rede,data,link,legenda`).catch(() => []), db(`fechamentos?data=gte.${d14}&select=data,pessoa,feito`).catch(() => [])]);
      const {html, urgentes} = emailAvisos({...r, posts, fechamentos}, process.env.APP_URL);
      await enviarEmail({para: process.env.EMAIL_AVISOS.split(',').map((s) => s.trim()),
        assunto: urgentes ? `⚠️ Mzen · ${urgentes} avisos urgentes · ${fmtData(r.hoje)}` : `Mzen · Tudo no prazo · ${fmtData(r.hoje)}`, html});
      email = 'enviado';
      if (process.env.WHATSAPP_AVISOS && urgentes) {
        await enviarWhatsapp({para: process.env.WHATSAPP_AVISOS, modelo: process.env.WHATSAPP_MODELO_AVISOS || 'mzen_avisos',
          parametros: [fmtData(r.hoje), String(urgentes), process.env.APP_URL || 'o painel']}).then(() => (email += ' + WhatsApp')).catch((e) => (email += ' (WhatsApp falhou: ' + e.message + ')'));
      }
    }
    await db('sincronizacoes', {method: 'POST', body: {ok: true, detalhe: `${r.cards.length} cards, ${r.acoes.length} ações, ${r.itens.length} itens; ${r.redes}; ${tacitas ? tacitas + ' aprovações automáticas; ' : ''}aviso ${email}`}});
    json(res, 200, {ok: true, cards: r.cards.length, acoes: r.acoes.length, itens: r.itens.length, email});
  } catch (e) {
    await db('sincronizacoes', {method: 'POST', body: {ok: false, detalhe: String(e.message).slice(0, 500)}}).catch(() => {});
    json(res, 500, {ok: false, erro: e.message});
  }
}
export {emailAvisos};

// "Falta postar": cards aprovados com data vencida (até 30 dias; o que é mais velho é card esquecido, vai para a limpeza)
// + peças aprovadas pelo link que não estão no Trello. Vai para o celular e o e-mail de quem é Atendimento.
export async function faltaPostar(hoje) {
  const desde = new Date(new Date(hoje + 'T12:00:00Z').getTime() - 30 * 864e5).toISOString().slice(0, 10);
  const [cards, cal] = await Promise.all([
    db(`cards?aberto=eq.true&etapa=eq.${encodeURIComponent('Aprovado, falta postar')}&data_post=lte.${hoje}&data_post=gte.${desde}&select=cliente,card,titulo,data_post,link`).catch(() => []),
    db(`calendario?status=eq.aprovado&data=lte.${hoje}&data=gte.${desde}&id=not.like.tr-*&select=cliente,tema,data,grupo`).catch(() => [])]);
  return [...cards.map((c) => ({cliente: c.cliente, nome: c.titulo || c.card, data: c.data_post, link: c.link})),
    ...cal.map((p) => ({cliente: p.cliente, nome: p.tema || 'Peça', data: p.data}))].sort((a, b) => (a.data < b.data ? -1 : 1));
}
async function avisoFaltaPostar(hoje) {
  const lista = await faltaPostar(hoje);
  if (!lista.length) return ' · nada falta postar';
  const equipe = await db('equipe?select=email,papel').catch(() => []);
  const para = equipe.filter((p) => /atendimento/i.test(p.papel || '')).map((p) => p.email).filter(Boolean);
  const vencidos = lista.filter((x) => x.data < hoje).length;
  const texto = `${lista.length} ${lista.length === 1 ? 'peça aprovada' : 'peças aprovadas'} para postar${vencidos ? ` (${vencidos} com a data já passada)` : ''}`;
  const n = await avisar({nomes: ['luana']}, {titulo: 'Falta postar', texto, url: '/#/luana', tag: 'falta-postar'}).catch(() => 0);
  if (para.length) {
    const html = `<div style="font-family:Arial,sans-serif;max-width:600px"><div style="height:5px;background:#7B2BE9"></div>
      <h2 style="margin:16px 0 4px">Falta postar: ${lista.length}</h2><p style="color:#555;margin:0 0 12px">Tudo aqui já foi aprovado pelo cliente. Agende ou publique e mova o card.</p>
      <table cellpadding="6" style="border-collapse:collapse;font-size:14px;width:100%">${lista.map((x) => `<tr style="border-top:1px solid #eee">
        <td style="white-space:nowrap;color:${x.data < hoje ? '#B42318' : '#333'}">${fmtData(x.data)}${x.data < hoje ? ' · atrasado' : ''}</td><td><b>${esc(x.cliente)}</b> · ${esc(x.nome)}</td>
        <td>${x.link ? `<a href="${esc(x.link)}">Trello</a>` : ''}</td></tr>`).join('')}</table>
      ${process.env.APP_URL ? `<p><a href="${process.env.APP_URL}#/luana">Abrir a minha tela</a></p>` : ''}</div>`;
    await enviarEmail({para, assunto: `Falta postar · ${texto}`, html}).catch(() => {});
  }
  return ` · falta postar: ${lista.length}${n ? ' (celular)' : ''}${para.length ? ' (e-mail)' : ''}`;
}

// ---------- Caixa: lembretes para a gestão (celular + e-mail) ----------
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL', maximumFractionDigits: 0});
async function avisoCaixa(hoje) {
  const t = (n) => db(n).catch(() => []);
  const [contratos, fornecedores, despesas, params, jobs, lancamentos] = await Promise.all([t('contratos?select=*'), t('fornecedores?select=*'), t('despesas_fixas?select=*'),
    t('parametros?select=chave,valor'), t('jobs?select=*'), t('lancamentos?select=*')]);
  const parametros = Object.fromEntries(params.map((p) => [p.chave, p.valor == null ? null : +p.valor]));
  const mes = hoje.slice(0, 7);
  const base = {hoje, contratos, fornecedores, despesas, parametros, jobs, lancamentos};
  const dasBase = faturamentoMzen(contasDoMes({...base, mes: somaMesL(mes, -1)}));
  const contas = contasDoMes({...base, mes, dasBase});
  const proximas = contasDoMes({...base, mes: somaMesL(mes, 1), dasBase: faturamentoMzen(contas)});
  // na sexta, olha o fim de semana e a segunda
  const dias = new Date(hoje + 'T12:00:00Z').getUTCDay() === 5 ? 4 : 2;
  const L = lembretesCaixa({contas, proximas, hoje, dias});
  const R = retiradasMes({mes, contas, fornecedores, parametros}).filter((s) => s.passou);
  const linhas = [
    ...L.cobrar.map((c) => ['#B42318', `Cobrar ${c.pessoa || c.descricao}: ${brl(c.valor)} era para ter entrado em ${fmtData(c.data)}`]),
    ...L.pagar.map((c) => ['#B42318', `Atrasado: ${c.descricao} · ${brl(c.valor)} (venceu ${fmtData(c.data)})`]),
    ...L.vencendo.map((c) => ['#333', `${c.data === hoje ? 'Hoje' : fmtData(c.data)}: ${c.tipo === 'entra' ? 'entra' : 'pagar'} ${c.descricao} · ${brl(c.valor)}`]),
    ...L.notas.filter((n) => !n.item.sem_nota && n.item.conta !== 'mei').map((n) => ['#9A5B05', `${n.atrasada ? 'Nota atrasada' : 'Emitir nota'}: ${n.cliente} até ${fmtData(n.dia)}`]),
    ...(L.boletos || []).map((n) => ['#9A5B05', `${n.atrasada ? 'Boleto atrasado' : 'Enviar boleto'}: ${n.cliente} até ${fmtData(n.dia)}`]),
    ...R.map((s) => ['#B42318', `${s.nome} já tirou ${brl(s.tirou)} no mês, ${brl(s.passou)} acima do combinado`])];
  if (!linhas.length) return ' · caixa em dia';
  const resumo = [L.vencendo.length && `${L.vencendo.length} vencendo`, L.cobrar.length && `${L.cobrar.length} para cobrar`, L.pagar.length && `${L.pagar.length} atrasadas`, L.notas.length && `${L.notas.length} notas a emitir`, L.boletos?.length && `${L.boletos.length} boletos a enviar`, R.length && 'retirada acima do combinado'].filter(Boolean).join(' · ');
  const n = await avisar({gestao: true}, {titulo: 'Caixa da MZen', texto: resumo, url: '/#/caixa', tag: 'caixa'}).catch(() => 0);
  const paraFin = await emailsFinanceiro();
  if (paraFin.length) {
    const html = `<div style="font-family:Arial,sans-serif;max-width:600px"><div style="height:5px;background:#7B2BE9"></div>
      <h2 style="margin:16px 0 4px">Caixa da MZen · ${fmtData(hoje)}</h2><p style="color:#555;margin:0 0 12px">Uma conta só fica paga depois que o comprovante é anexado no painel.</p>
      <ul style="padding-left:18px;font-size:14px;line-height:1.6">${linhas.map(([cor, x]) => `<li style="color:${cor}">${esc(x)}</li>`).join('')}</ul>
      ${process.env.APP_URL ? `<p><a href="${process.env.APP_URL}#/caixa">Abrir o Caixa</a></p>` : ''}</div>`;
    await enviarEmail({para: paraFin, assunto: `Caixa · ${resumo}`, html}).catch(() => {});
  }
  return ` · caixa: ${resumo}${n ? ' (celular)' : ''}`;
}
