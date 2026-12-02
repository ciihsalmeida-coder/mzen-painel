// Envia o relatório do cliente depois que alguém da equipe aprova na tela de envio.
// POST {cliente, para:[e-mails], whatsapp:true|false, periodo, dias}  (só equipe)
import {db, usuarioDaEquipe, enviarEmail, enviarWhatsapp, tokenDoCliente, baseUrl, json, corpo} from './_util.js';
import {montarRelatorio} from './_relatorio.js';
import {fmtData} from '../assets/logic.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, {erro: 'Use POST'});
  const u = await usuarioDaEquipe(req).catch(() => null);
  if (!u) return json(res, 401, {erro: 'Sem permissão'});
  try {
    const {cliente, para, whatsapp, periodo, dias = 30} = await corpo(req);
    const emails = [].concat(para || []).map((s) => String(s).trim()).filter((s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s));
    if (!cliente || (!emails.length && !whatsapp)) return json(res, 400, {erro: 'Informe ao menos um e-mail válido ou marque o WhatsApp'});
    const base = baseUrl(req);
    const token = await tokenDoCliente(cliente, u.nome);
    const {rel, html, cli, hoje} = await montarRelatorio(cliente, {dias, periodo, base, token});
    const per = periodo || hoje.slice(0, 7);
    const feitos = [];
    if (emails.length) {
      await enviarEmail({para: emails, assunto: `Relatório Mzen · ${cli.nome_exibicao || cliente} · ${fmtData(rel.inicio)} a ${fmtData(rel.fim)}`,
        html, responderPara: process.env.EMAIL_RESPOSTA || undefined});
      feitos.push(...emails.map((e) => ({canal: 'email', tipo: 'relatorio', cliente, para: e, periodo: per, enviado_por: u.nome})));
    }
    if (whatsapp) {
      if (!cli.whatsapp) throw new Error('Cadastre o WhatsApp do cliente em Configurações');
      await enviarWhatsapp({para: cli.whatsapp, modelo: process.env.WHATSAPP_MODELO_RELATORIO || 'mzen_relatorio',
        parametros: [cli.contato || cli.nome_exibicao || cliente, `${fmtData(rel.inicio)} a ${fmtData(rel.fim)}`, String(rel.entregues.length), `${base}/api/relatorio?t=${token}`]});
      feitos.push({canal: 'whatsapp', tipo: 'relatorio', cliente, para: cli.whatsapp, periodo: per, enviado_por: u.nome});
    }
    await db('envios', {method: 'POST', body: feitos, headers: {Prefer: 'return=minimal'}});
    json(res, 200, {ok: true, enviados: feitos.length});
  } catch (e) { json(res, 500, {erro: e.message}); }
}
