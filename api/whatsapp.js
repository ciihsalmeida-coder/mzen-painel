// Envia o link de aprovação do calendário por WhatsApp. POST {cliente}  (só equipe)
import {db, usuarioDaEquipe, enviarWhatsapp, tokenDoCliente, baseUrl, json, corpo} from './_util.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, {erro: 'Use POST'});
  const u = await usuarioDaEquipe(req).catch(() => null);
  if (!u) return json(res, 401, {erro: 'Sem permissão'});
  try {
    const {cliente} = await corpo(req);
    const [cli] = await db(`clientes?nome=eq.${encodeURIComponent(cliente)}`);
    if (!cli?.whatsapp) throw new Error('Cadastre o WhatsApp do cliente em Configurações');
    const pend = await db(`calendario?cliente=eq.${encodeURIComponent(cliente)}&status=in.(enviado,rascunho)&select=id`);
    await db(`calendario?cliente=eq.${encodeURIComponent(cliente)}&status=eq.rascunho`, {method: 'PATCH', body: {status: 'enviado'}, headers: {Prefer: 'return=minimal'}});
    const token = await tokenDoCliente(cliente, u.nome);
    await enviarWhatsapp({para: cli.whatsapp, modelo: process.env.WHATSAPP_MODELO_APROVACAO || 'mzen_aprovacao',
      parametros: [cli.contato || cli.nome_exibicao || cliente, String(pend.length), `${baseUrl(req)}/aprovar.html?t=${token}`]});
    await db('envios', {method: 'POST', body: {canal: 'whatsapp', tipo: 'aprovacao', cliente, para: cli.whatsapp, periodo: new Date().toISOString().slice(0, 7), enviado_por: u.nome}, headers: {Prefer: 'return=minimal'}});
    json(res, 200, {ok: true});
  } catch (e) { json(res, 500, {erro: e.message}); }
}
