// Cria o link de aprovação de um cliente.
// Junta: peças do calendário importado (rascunho → enviado) + cards do Trello que estão em "Aprovação do Cliente".
// POST {cliente, periodo}  (só equipe)  →  {url, pecas}
import {db, usuarioDaEquipe, tokenDoCliente, linkDePecas, baseUrl, json, corpo, anexosDoCard} from './_util.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, {erro: 'Use POST'});
  const u = await usuarioDaEquipe(req).catch(() => null);
  if (!u) return json(res, 401, {erro: 'Sem permissão'});
  try {
    const {cliente, ids, titulo, automatica = true} = await corpo(req);
    if (!cliente) return json(res, 400, {erro: 'Informe o cliente'});
    const c = encodeURIComponent(cliente);
    const agora = new Date().toISOString();
    // Link só de algumas peças: elas saem do link geral (grupo) e podem ficar sem aprovação automática
    if (Array.isArray(ids) && ids.length) {
      const lista = ids.filter((x) => /^[\w-]{1,80}$/.test(x)).slice(0, 50);
      if (!lista.length) return json(res, 400, {erro: 'Peças inválidas'});
      await db(`calendario?cliente=eq.${c}&id=in.(${lista.map(encodeURIComponent).join(',')})`, {method: 'PATCH',
        body: {grupo: String(titulo || 'Link separado').slice(0, 120), aprovacao_auto: !!automatica}, headers: {Prefer: 'return=minimal'}});
      await db(`calendario?cliente=eq.${c}&id=in.(${lista.map(encodeURIComponent).join(',')})&status=eq.rascunho`, {method: 'PATCH',
        body: {status: 'enviado', enviado_em: agora}, headers: {Prefer: 'return=minimal'}});
      const token = await linkDePecas(cliente, lista, String(titulo || '').slice(0, 120) || null, u.nome);
      return json(res, 200, {ok: true, url: `${baseUrl(req)}/aprovar.html?t=${token}`, pecas: lista.length, semLink: 0});
    }
    await db(`calendario?cliente=eq.${c}&grupo=is.null&status=eq.rascunho`, {method: 'PATCH', body: {status: 'enviado', enviado_em: agora, aprovacao_auto: !!automatica}, headers: {Prefer: 'return=minimal'}});

    // Cards do Trello esperando o cliente viram peças do link (uma por card; as que já existem ficam como estão)
    const cards = await db(`cards?cliente=eq.${c}&etapa=eq.${encodeURIComponent('Aguardando cliente')}&select=id,card,titulo,tipo,data_post,desde,link_peca`);
    if (cards.length) {
      const hoje = agora.slice(0, 10);
      const linhas = cards.map((k) => ({
        id: 'tr-' + k.id, cliente, data: k.data_post || hoje, semana: 'Peças para aprovar',
        formato: k.tipo || null, tema: k.titulo || k.card.replace(/^\s*\d{1,2}\/\d{1,2}\s*/, '').trim() || k.card,
        link_peca: k.link_peca || null, status: 'enviado', enviado_em: agora}));
      await db('calendario?on_conflict=id', {method: 'POST', body: linhas, headers: {Prefer: 'resolution=ignore-duplicates,return=minimal'}});
      // o link da peça pode ter sido colocado depois no card
      for (const l of linhas.filter((x) => x.link_peca))
        await db(`calendario?id=eq.${encodeURIComponent(l.id)}&link_peca=is.null`, {method: 'PATCH', body: {link_peca: l.link_peca}, headers: {Prefer: 'return=minimal'}});
    }
    // peças do Trello que saíram de "Aprovação do Cliente" sem resposta não ficam penduradas no link
    const doTrello = new Set(cards.map((k) => 'tr-' + k.id));
    const velhas = (await db(`calendario?cliente=eq.${c}&status=eq.enviado&id=like.tr-*&select=id`)).filter((p) => !doTrello.has(p.id));
    if (velhas.length) await db(`calendario?id=in.(${velhas.map((p) => encodeURIComponent(p.id)).join(',')})`, {method: 'DELETE'});
    const abertas = await db(`calendario?cliente=eq.${c}&grupo=is.null&status=in.(enviado,ajuste)&select=id,link_peca`);
    const token = await tokenDoCliente(cliente, u.nome);
    // peça sem arte visível = sem link da arte e sem imagem/vídeo anexado no card
    const semArte = (await Promise.all(abertas.filter((p) => !p.link_peca).map(async (p) =>
      p.id.startsWith('tr-') ? (await anexosDoCard(p.id.slice(3)).catch(() => [])).length === 0 : true))).filter(Boolean).length;
    json(res, 200, {ok: true, url: `${baseUrl(req)}/aprovar.html?t=${token}`, relatorio: `${baseUrl(req)}/api/relatorio?t=${token}`,
      pecas: abertas.length, semLink: semArte});
  } catch (e) { json(res, 500, {erro: e.message}); }
}
