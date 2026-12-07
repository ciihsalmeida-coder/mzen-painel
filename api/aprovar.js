// Página pública de aprovação: o cliente abre /aprovar.html?t=TOKEN, sem login.
// GET  ?t=TOKEN            → peças do calendário enviadas para aprovação
// POST {t, decisoes:[{id, decisao:'aprovado'|'ajuste', comentario}], nome}
import {db, enviarEmail, esc, json, corpo, linkValido, anexosDoCard, trelloTokenEscrita, moverCard, comentarCard} from './_util.js';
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
      if (feitas.length && process.env.EMAIL_AVISOS) {
        const ajustes = feitas.filter((d) => d.decisao === 'ajuste');
        const posts = await db(`calendario?id=in.(${feitas.map((d) => d.id).join(',')})&select=id,data,tema,formato`);
        const tema = Object.fromEntries(posts.map((p) => [p.id, p]));
        const html = `<div style="font-family:Arial,sans-serif;max-width:600px">
          <div style="height:5px;background:linear-gradient(90deg,#7B2BE9,#4A78E2,#2DB7E0)"></div>
          <h2>${esc(link.cliente)} respondeu o calendário</h2>
          <p>${esc(nome)} aprovou ${feitas.length - ajustes.length} e pediu ajuste em ${ajustes.length} ${ajustes.length === 1 ? 'peça' : 'peças'}.</p>
          ${ajustes.map((d) => `<p style="border-left:3px solid #F5A524;padding-left:10px"><b>${esc(tema[d.id]?.data?.slice(8, 10) + '/' + tema[d.id]?.data?.slice(5, 7))} · ${esc(tema[d.id]?.tema)}</b><br>${esc(d.comentario)}</p>`).join('')}
          ${process.env.APP_URL ? `<p><a href="${process.env.APP_URL}#/calendario/${encodeURIComponent(link.cliente)}">Ver no app</a></p>` : ''}</div>`;
        await enviarEmail({para: process.env.EMAIL_AVISOS.split(',').map((s) => s.trim()),
          assunto: `${ajustes.length ? '✏️' : '✅'} ${link.cliente} · ${feitas.length - ajustes.length} aprovadas, ${ajustes.length} com ajuste`, html}).catch(() => {});
      }
      if (feitas.length) {
        const nAj = feitas.filter((d) => d.decisao === 'ajuste').length, nOk = feitas.length - nAj;
        // Trello: move o card sozinho (se a chave de escrita estiver configurada)
        if (trelloTokenEscrita()) {
          await Promise.all(feitas.filter((d) => d.id.startsWith('tr-')).map(async (d) => {
            const card = d.id.slice(3);
            try {
              if (d.decisao === 'aprovado') await moverCard(card, ['Aprovado pelo cliente', 'Aprovados']);
              else { await moverCard(card, ['Ajustes e Alteração', 'Ajustes']); await comentarCard(card, `Pedido de ajuste do cliente (${nome}, pelo link de aprovação):\n\n${String(d.comentario || '').slice(0, 2000)}`); }
              const [e] = await db(`espelhos?card_origem=eq.${card}&select=card_cliente`).catch(() => []);
              if (e) {
                await moverCard(e.card_cliente, d.decisao === 'aprovado' ? ['Aprovados', 'Aprovado'] : ['Em alteração', 'Alterar', 'Ajustes']).catch(() => null);
                await db(`espelhos?card_origem=eq.${card}`, {method: 'PATCH', body: {situacao: d.decisao === 'aprovado' ? 'aprovado' : 'ajuste', atualizado_em: new Date().toISOString()}, headers: {Prefer: 'return=minimal'}}).catch(() => null);
              }
            } catch {}
          }));
        }
        await avisar({gestao: true, nomes: ['luana']}, {titulo: `${link.cliente} respondeu`, tag: 'aprovacao-' + link.cliente,
          texto: [nOk ? `${nOk} ${nOk === 1 ? 'peça aprovada' : 'peças aprovadas'}` : null, nAj ? `${nAj} com pedido de ajuste` : null].filter(Boolean).join(' · '),
          url: `/#/calendario/${encodeURIComponent(link.cliente)}`});
      }
      return json(res, 200, {ok: true, salvas: feitas.length});
    }
    json(res, 405, {erro: 'Método não permitido'});
  } catch (e) { json(res, 500, {erro: e.message}); }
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
