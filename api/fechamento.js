// A Luana fecha o dia no painel; aqui sai o e-mail do fechamento para a Cilene.
import {usuarioDaEquipe, enviarEmail, hojeSP, json, corpo, db, esc} from './_util.js';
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
    if (pessoa !== 'Luana') return json(res, 200, await fechamentoSimples(hoje, pessoa));
    const d = await montarDiario(hoje, pessoa);
    if (process.env.EMAIL_AVISOS) await enviarEmail({para: process.env.EMAIL_AVISOS.split(',').map((s) => s.trim()), assunto: `📋 Fechamento da ${pessoa} · ${fmtData(hoje)} · ${d.declarados}/${d.previstos} postados`, html: d.html});
    await avisar({gestao: true}, {titulo: `${pessoa} fechou o dia`, texto: `${d.declarados} de ${d.previstos} posts marcados como postados.${d.obs ? ' Deixou uma anotação para você.' : ''}`, url: '/#/diario', tag: 'fechamento-' + hoje});
    json(res, 200, {ok: true, ...d, html: undefined});
  } catch (e) { json(res, 500, {ok: false, erro: e.message}); }
}

// Fechamento de quem não posta (Rafael): o que fez, o que travou, amanhã, e as tarefas que marcou como feitas hoje
async function fechamentoSimples(hoje, pessoa) {
  const [f] = await db(`fechamentos?data=eq.${hoje}&pessoa=eq.${encodeURIComponent(pessoa)}&select=*`);
  const ts = await db(`tarefas?pessoa=eq.${encodeURIComponent(pessoa)}&select=titulo,prazo,feita_em,status`).catch(() => []);
  const feitas = ts.filter((t) => String(t.feita_em || '').slice(0, 10) === hoje);
  const atrasadas = ts.filter((t) => t.status !== 'feita' && t.prazo && t.prazo < hoje);
  const bl = (t, x) => (x ? `<p style="margin:12px 0 4px;font-weight:700">${t}</p><p style="margin:0;white-space:pre-wrap">${esc(x)}</p>` : '');
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px"><div style="height:5px;background:#7B2BE9"></div><h2 style="margin:16px 0 4px">Fechamento do ${esc(pessoa)} · ${fmtData(hoje)}</h2>
    <p style="color:#555;margin:0">${feitas.length} tarefas marcadas como feitas hoje · ${atrasadas.length} atrasadas</p>
    ${bl('O que fez', f?.feito)}${bl('O que travou', f?.bloqueios)}${bl('Prioridade de amanhã', f?.amanha)}${bl('Recado', f?.obs)}
    ${atrasadas.length ? `<p style="margin:12px 0 4px;font-weight:700;color:#B42318">Atrasadas</p><ul>${atrasadas.map((t) => `<li>${esc(t.titulo)} (prazo ${fmtData(t.prazo)})</li>`).join('')}</ul>` : ''}</div>`;
  if (process.env.EMAIL_AVISOS) await enviarEmail({para: process.env.EMAIL_AVISOS.split(',').map((s) => s.trim()), assunto: `📋 Fechamento do ${pessoa} · ${fmtData(hoje)} · ${feitas.length} feitas`, html});
  await avisar({gestao: true}, {titulo: `${pessoa} fechou o dia`, texto: `${feitas.length} tarefas feitas hoje${atrasadas.length ? `, ${atrasadas.length} atrasadas` : ''}.`, url: '/#/rafael', tag: 'fechamento-' + pessoa + hoje}).catch(() => {});
  return {ok: true, feitas: feitas.length};
}
