// A Luana fecha o dia no painel; aqui sai o e-mail do fechamento para a Cilene.
import {usuarioDaEquipe, enviarEmail, hojeSP, json, corpo} from './_util.js';
import {montarDiario} from './_diario.js';
import {avisar} from './_push.js';
import {fmtData} from '../assets/logic.js';

export default async function handler(req, res) {
  const u = await usuarioDaEquipe(req).catch(() => null);
  if (!u) return json(res, 401, {erro: 'Sem permissão'});
  try {
    const b = await corpo(req);
    const hoje = b.data || hojeSP();
    const pessoa = b.pessoa || 'Luana';
    const d = await montarDiario(hoje, pessoa);
    if (process.env.EMAIL_AVISOS) await enviarEmail({para: process.env.EMAIL_AVISOS.split(',').map((s) => s.trim()), assunto: `📋 Fechamento da ${pessoa} · ${fmtData(hoje)} · ${d.declarados}/${d.previstos} postados`, html: d.html});
    await avisar({gestao: true}, {titulo: `${pessoa} fechou o dia`, texto: `${d.declarados} de ${d.previstos} posts marcados como postados.${d.obs ? ' Deixou uma anotação para você.' : ''}`, url: '/#/diario', tag: 'fechamento-' + hoje});
    json(res, 200, {ok: true, ...d, html: undefined});
  } catch (e) { json(res, 500, {ok: false, erro: e.message}); }
}
