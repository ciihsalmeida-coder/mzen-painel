import {usuarioDaEquipe, json, trelloKey, trelloToken, enviarEmail} from './_util.js';
// Checagem de configuração: mostra só o formato das variáveis, nunca o valor.
const forma = (v) => { v = v || ''; const t = v.trim(); return {definida: !!v, tamanho: t.length, espacos_nas_pontas: v !== t, inicio: t.slice(0, 4).replace(/[0-9a-f]/gi, '•')}; };
export default async function handler(req, res) {
  if (!(await usuarioDaEquipe(req))) return json(res, 401, {erro: 'só a equipe'});
  const k = trelloKey(), t = trelloToken();
  let trello = null;
  try { const r = await fetch(`https://api.trello.com/1/members/me?fields=username&key=${k}&token=${t}`); trello = `${r.status} ${(await r.text()).slice(0, 60)}`; } catch (e) { trello = String(e); }
  let teste_email = null;
  if (req.url.includes('teste=email') && process.env.EMAIL_AVISOS) {
    try { await enviarEmail({para: process.env.EMAIL_AVISOS.split(',').map((x) => x.trim()), assunto: 'Mzen Painel · teste de aviso',
      html: '<p>Este é um teste dos avisos do Mzen Painel. Se você recebeu, os alertas de atraso vão chegar aqui. 💜</p>'}); teste_email = 'enviado'; }
    catch (e) { teste_email = e.message; }
  }
  json(res, 200, {teste_email,
    TRELLO_KEY: {...forma(process.env.TRELLO_KEY), formato_ok: /^[0-9a-f]{32}$/i.test(k)},
    TRELLO_TOKEN: {...forma(process.env.TRELLO_TOKEN), comeca_ATTA: t.startsWith('ATTA'), token_extraido_tamanho: t.length},
    teste_trello: trello,
    GMAIL_URL: !!process.env.GMAIL_URL, GMAIL_SEGREDO: !!process.env.GMAIL_SEGREDO, EMAIL_AVISOS: process.env.EMAIL_AVISOS || null, BREVO_API_KEY: !!process.env.BREVO_API_KEY, EMAIL_REMETENTE: !!process.env.EMAIL_REMETENTE,
  });
}
