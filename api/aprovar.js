// Página pública de aprovação: o cliente abre /aprovar.html?t=TOKEN, sem login.
// GET  ?t=TOKEN            → peças do calendário enviadas para aprovação
// POST {t, decisoes:[{id, decisao:'aprovado'|'ajuste', comentario}], nome}
import {db, enviarEmail, esc, json, corpo, linkValido, anexosDoCard} from './_util.js';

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
      return json(res, 200, {ok: true, salvas: feitas.length});
    }
    json(res, 405, {erro: 'Método não permitido'});
  } catch (e) { json(res, 500, {erro: e.message}); }
}
