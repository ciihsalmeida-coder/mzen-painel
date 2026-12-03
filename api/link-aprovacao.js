// Cria o link de aprovação de um cliente e marca as peças em rascunho como "enviado".
// POST {cliente, periodo}  (só equipe)
import {db, usuarioDaEquipe, tokenDoCliente, baseUrl, json, corpo} from './_util.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, {erro: 'Use POST'});
  const u = await usuarioDaEquipe(req).catch(() => null);
  if (!u) return json(res, 401, {erro: 'Sem permissão'});
  try {
    const {cliente, periodo} = await corpo(req);
    if (!cliente) return json(res, 400, {erro: 'Informe o cliente'});
    const c = encodeURIComponent(cliente);
    await db(`calendario?cliente=eq.${c}&status=eq.rascunho`, {method: 'PATCH', body: {status: 'enviado', enviado_em: new Date().toISOString()}, headers: {Prefer: 'return=minimal'}});
    const token = await tokenDoCliente(cliente, u.nome);
    json(res, 200, {ok: true, url: `${baseUrl(req)}/aprovar.html?t=${token}`, relatorio: `${baseUrl(req)}/api/relatorio?t=${token}`});
  } catch (e) { json(res, 500, {erro: e.message}); }
}
