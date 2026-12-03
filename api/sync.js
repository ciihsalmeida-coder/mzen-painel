// Sincroniza Trello → Supabase e manda os avisos do dia por e-mail.
// Roda sozinho pela Vercel (vercel.json → crons) e pelo botão "Atualizar agora" do app.
import {db, upsert, usuarioDaEquipe, enviarEmail, enviarWhatsapp, hojeSP, esc, json, precisa} from './_util.js';
import {transformarTrello, transformarChecklists, comPrazo, indicadores, alertas, pessoas, fmtData, tiraData} from '../assets/logic.js';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

async function trello(caminho) {
  precisa('TRELLO_KEY', 'TRELLO_TOKEN');
  const sep = caminho.includes('?') ? '&' : '?';
  const r = await fetch(`https://api.trello.com/1/${caminho}${sep}key=${(process.env.TRELLO_KEY || "").trim()}&token=${(process.env.TRELLO_TOKEN || "").trim()}`);
  if (!r.ok) throw new Error(`Trello ${caminho.split('?')[0]}: ${r.status} ${await r.text()}`);
  return r.json();
}

async function lerQuadro(quadro, area, desde) {
  const [listas, cards] = await Promise.all([
    trello(`boards/${quadro}/lists?fields=name&filter=open`),
    trello(`boards/${quadro}/cards?filter=open&fields=name,idList,labels,dateLastActivity,shortUrl`)]);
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

// Resultados do Instagram pelo Windsor.ai (opcional): soma o mês corrente por conta e grava em social_metricas.
// Os nomes dos campos podem ser ajustados em WINDSOR_CAMPOS sem mexer no código.
async function sincronizarRedes(hoje) {
  if (!process.env.WINDSOR_API_KEY) return 'Windsor não configurado';
  const clientes = await db('clientes?instagram=not.is.null&select=nome,instagram');
  if (!clientes.length) return 'nenhum cliente com Instagram cadastrado';
  const porConta = Object.fromEntries(clientes.map((c) => [c.instagram.trim().toLowerCase().replace(/^@/, ''), c.nome]));
  const campos = process.env.WINDSOR_CAMPOS || 'account_name,date,reach,impressions,follower_count,total_interactions,profile_views';
  const r = await fetch(`https://connectors.windsor.ai/instagram?api_key=${process.env.WINDSOR_API_KEY}&date_from=${hoje.slice(0, 7)}-01&date_to=${hoje}&fields=${campos}`);
  if (!r.ok) throw new Error(`Windsor: ${r.status} ${(await r.text()).slice(0, 200)}`);
  const {data = []} = await r.json();
  const soma = {};
  for (const l of data) {
    const cli = porConta[String(l.account_name || l.username || '').toLowerCase().replace(/^@/, '')];
    if (!cli) continue;
    const m = (soma[cli] ||= {cliente: cli, rede: 'Instagram', mes: hoje.slice(0, 7) + '-01', seguidores: null, alcance: 0, impressoes: 0, engajamento: 0, novos_seguidores: 0});
    m.alcance += +l.reach || 0; m.impressoes += +l.impressions || +l.views || 0; m.engajamento += +l.total_interactions || 0;
    const seg = +l.followers_count || +l.follower_count_total || null;
    if (seg) m.seguidores = Math.max(m.seguidores || 0, seg);
    m.novos_seguidores += +l.follower_count || 0;
  }
  const linhas = Object.values(soma);
  if (linhas.length) await upsert('social_metricas', linhas, 'cliente,rede,mes');
  return `${linhas.length} clientes com Instagram atualizado`;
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

function emailAvisos({hoje, cards, acoes, itens}, appUrl) {
  const cp = comPrazo(cards);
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
    let email = 'não enviado';
    if (cron && process.env.EMAIL_AVISOS) {
      const {html, urgentes} = emailAvisos(r, process.env.APP_URL);
      await enviarEmail({para: process.env.EMAIL_AVISOS.split(',').map((s) => s.trim()),
        assunto: urgentes ? `⚠️ Mzen · ${urgentes} avisos urgentes · ${fmtData(r.hoje)}` : `Mzen · Tudo no prazo · ${fmtData(r.hoje)}`, html});
      email = 'enviado';
      if (process.env.WHATSAPP_AVISOS && urgentes) {
        await enviarWhatsapp({para: process.env.WHATSAPP_AVISOS, modelo: process.env.WHATSAPP_MODELO_AVISOS || 'mzen_avisos',
          parametros: [fmtData(r.hoje), String(urgentes), process.env.APP_URL || 'o painel']}).then(() => (email += ' + WhatsApp')).catch((e) => (email += ' (WhatsApp falhou: ' + e.message + ')'));
      }
    }
    await db('sincronizacoes', {method: 'POST', body: {ok: true, detalhe: `${r.cards.length} cards, ${r.acoes.length} ações, ${r.itens.length} itens; ${r.redes}; aviso ${email}`}});
    json(res, 200, {ok: true, cards: r.cards.length, acoes: r.acoes.length, itens: r.itens.length, email});
  } catch (e) {
    await db('sincronizacoes', {method: 'POST', body: {ok: false, detalhe: String(e.message).slice(0, 500)}}).catch(() => {});
    json(res, 500, {ok: false, erro: e.message});
  }
}
export {emailAvisos};
