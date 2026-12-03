// Dia 5 de cada mês: avisa a Cilene que os relatórios do mês anterior estão prontos para revisar e enviar.
// Nada vai para o cliente sem ela abrir e clicar em enviar.
import {db, enviarEmail, esc, json, usuarioDaEquipe} from './_util.js';

export default async function handler(req, res) {
  const cron = process.env.CRON_SECRET && req.headers.authorization === `Bearer ${process.env.CRON_SECRET}`;
  if (!cron && !(await usuarioDaEquipe(req).catch(() => null))) return json(res, 401, {erro: 'Sem permissão'});
  try {
    const agora = new Date(Date.now() - 3 * 3600e3);
    const ant = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() - 1, 1));
    const mes = ant.toLocaleDateString('pt-BR', {month: 'long', year: 'numeric', timeZone: 'UTC'});
    const ini = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1)).toISOString();
    const [clientes, envios] = await Promise.all([db('clientes?ativo=eq.true&select=nome,nome_exibicao,emails&order=nome'),
      db(`envios?tipo=eq.relatorio&enviado_em=gte.${ini}&select=cliente`)]);
    const ja = new Set(envios.map((e) => e.cliente));
    const app = process.env.APP_URL || '';
    const linhas = clientes.map((c) => `<tr><td style="padding:6px 8px;border-bottom:1px solid #eee"><b>${esc(c.nome_exibicao || c.nome)}</b>${c.emails ? '' : ' <span style="color:#E5484D">(sem e-mail cadastrado)</span>'}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #eee">${ja.has(c.nome) ? '✅ já enviado' : `<a href="${app}#/cliente/${encodeURIComponent(c.nome)}">Revisar e enviar</a>`}</td></tr>`).join('');
    const faltam = clientes.filter((c) => !ja.has(c.nome)).length;
    const html = `<div style="font-family:Arial,sans-serif;max-width:600px;color:#17151F">
      <div style="height:5px;background:linear-gradient(90deg,#7B2BE9,#4A78E2,#2DB7E0)"></div>
      <h2>Relatórios de ${esc(mes)} prontos para revisar</h2>
      <p>${faltam} ${faltam === 1 ? 'cliente espera' : 'clientes esperam'} o relatório do mês. Para cada um: abra, escreva 2 ou 3 destaques e clique em Enviar. Leva uns 10 minutos no total.</p>
      <table style="border-collapse:collapse;width:100%;font-size:14px">${linhas}</table>
      <p style="font-size:12px;color:#6B6880">Cliente que recebe relatório todo mês não diz "não teve entrega".</p></div>`;
    if (process.env.EMAIL_AVISOS) await enviarEmail({para: process.env.EMAIL_AVISOS.split(',').map((s) => s.trim()), assunto: `📊 Relatórios de ${mes}: ${faltam} para enviar`, html});
    json(res, 200, {ok: true, faltam});
  } catch (e) { json(res, 500, {ok: false, erro: e.message}); }
}
