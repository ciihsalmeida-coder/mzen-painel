import {usuarioDaEquipe, json, trelloKey, trelloToken} from './_util.js';
// Checagem de configuração: mostra só o formato das variáveis, nunca o valor.
const forma = (v) => { v = v || ''; const t = v.trim(); return {definida: !!v, tamanho: t.length, espacos_nas_pontas: v !== t, inicio: t.slice(0, 4).replace(/[0-9a-f]/gi, '•')}; };
export default async function handler(req, res) {
  if (!(await usuarioDaEquipe(req))) return json(res, 401, {erro: 'só a equipe'});
  const k = trelloKey(), t = trelloToken();
  let trello = null;
  try { const r = await fetch(`https://api.trello.com/1/members/me?fields=username&key=${k}&token=${t}`); trello = `${r.status} ${(await r.text()).slice(0, 60)}`; } catch (e) { trello = String(e); }
  json(res, 200, {
    TRELLO_KEY: {...forma(process.env.TRELLO_KEY), formato_ok: /^[0-9a-f]{32}$/i.test(k)},
    TRELLO_TOKEN: {...forma(process.env.TRELLO_TOKEN), comeca_ATTA: t.startsWith('ATTA'), token_extraido_tamanho: t.length},
    teste_trello: trello,
    BREVO_API_KEY: !!process.env.BREVO_API_KEY, EMAIL_REMETENTE: !!process.env.EMAIL_REMETENTE, EMAIL_AVISOS: !!process.env.EMAIL_AVISOS,
  });
}
