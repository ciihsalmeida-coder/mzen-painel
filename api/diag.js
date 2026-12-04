// Ações da equipe que precisam do servidor (só quem está na equipe):
//   sem op            → checagem de configuração (mostra só o formato das variáveis, nunca o valor)
//   ?op=push-chave    → chave pública dos avisos no celular
//   ?op=push-inscrever / push-sair / push-teste (POST)
//   ?op=trello-card   (POST {area, nome, desc}) → cria o card da nova demanda no Trello
import {usuarioDaEquipe, json, corpo, db, tokenDoCliente, baseUrl, trelloKey, trelloToken, trelloTokenEscrita, enviarEmail, QUADROS_TRELLO, listaDoQuadro, trelloW} from './_util.js';
import {chavesVapid, avisar} from './_push.js';

const forma = (v) => { v = v || ''; const t = v.trim(); return {definida: !!v, tamanho: t.length, espacos_nas_pontas: v !== t, inicio: t.slice(0, 4).replace(/[0-9a-f]/gi, '•')}; };

export default async function handler(req, res) {
  const u = await usuarioDaEquipe(req).catch(() => null);
  if (!u) return json(res, 401, {erro: 'só a equipe'});
  const op = new URL(req.url, 'http://x').searchParams.get('op');
  try {
    if (op === 'push-chave') return json(res, 200, {publica: (await chavesVapid()).publica});
    if (op === 'push-inscrever') {
      const b = await corpo(req);
      if (!/^https:\/\//.test(b.endpoint || '') || !b.keys?.p256dh || !b.keys?.auth) return json(res, 400, {erro: 'Inscrição inválida'});
      await db('push_inscricoes?on_conflict=endpoint', {method: 'POST', headers: {Prefer: 'resolution=merge-duplicates,return=minimal'},
        body: {endpoint: b.endpoint, email: u.email, p256dh: b.keys.p256dh, auth: b.keys.auth, aparelho: String(b.aparelho || '').slice(0, 120)}});
      return json(res, 200, {ok: true});
    }
    if (op === 'push-sair') {
      const b = await corpo(req);
      await db(`push_inscricoes?endpoint=eq.${encodeURIComponent(b.endpoint || '')}&email=eq.${encodeURIComponent(u.email)}`, {method: 'DELETE'});
      return json(res, 200, {ok: true});
    }
    if (op === 'push-teste') {
      const n = await avisar({emails: [u.email]}, {titulo: 'Mzen Lab', texto: 'Avisos ligados neste aparelho. Você vai saber na hora quando um cliente responder.', url: '/#/', tag: 'teste'});
      return json(res, 200, {ok: n > 0, aparelhos: n});
    }
    if (op === 'recado-gestao') {   // a Luana manda um recado: avisa a gestão no celular
      const b = await corpo(req);
      const n = await avisar({gestao: true}, {titulo: `Recado de ${String(u.nome || 'equipe').split(' ')[0]}`, texto: String(b.texto || '').slice(0, 180), url: '/#/diario', tag: 'recado'});
      return json(res, 200, {ok: true, aparelhos: n});
    }
    if (op === 'link-cliente') {   // só abre/copia o link do portal; não envia nada nem muda status
      const b = await corpo(req);
      if (!b.cliente) return json(res, 400, {erro: 'Informe o cliente'});
      const t = await tokenDoCliente(b.cliente, u.nome);
      return json(res, 200, {url: `${baseUrl(req)}/aprovar.html?t=${t}`});
    }
    if (op === 'trello-autorizar') {
      const url = `https://trello.com/1/authorize?expiration=never&name=${encodeURIComponent('Mzen Lab')}&scope=read,write&response_type=token&key=${trelloKey()}`;
      return json(res, 200, {url});
    }
    if (op === 'trello-card') {
      const b = await corpo(req);
      const quadro = QUADROS_TRELLO[b.area] || QUADROS_TRELLO.Design;
      const lista = await listaDoQuadro(quadro, ['Demandas', 'A fazer', 'To do']);
      if (!lista) return json(res, 400, {erro: 'Não achei a lista "Demandas" no quadro.'});
      const card = await trelloW('cards', {method: 'POST', params: {idList: lista.id, name: String(b.nome || 'Nova demanda').slice(0, 200), desc: String(b.desc || '').slice(0, 16000), pos: 'bottom'}});
      return json(res, 200, {ok: true, url: card.shortUrl, lista: lista.name});
    }
    // checagem de configuração
    const k = trelloKey(), t = trelloToken();
    let trello = null;
    try { const r = await fetch(`https://api.trello.com/1/members/me?fields=username&key=${k}&token=${t}`); trello = `${r.status} ${(await r.text()).slice(0, 60)}`; } catch (e) { trello = String(e); }
    let escrita = null;
    if (trelloTokenEscrita()) { try { const r = await fetch(`https://api.trello.com/1/tokens/${trelloTokenEscrita()}?fields=permissions&key=${k}&token=${trelloTokenEscrita()}`); const j = await r.json(); escrita = (j.permissions || []).some((p) => p.write) ? 'ok, pode escrever' : 'chave sem permissão de escrita'; } catch (e) { escrita = String(e); } }
    let teste_email = null;
    if (req.url.includes('teste=email') && process.env.EMAIL_AVISOS) {
      try { await enviarEmail({para: process.env.EMAIL_AVISOS.split(',').map((x) => x.trim()), assunto: 'Mzen Lab · teste de aviso',
        html: '<p>Este é um teste dos avisos do Mzen Lab. Se você recebeu, os alertas de atraso vão chegar aqui.</p>'}); teste_email = 'enviado'; }
      catch (e) { teste_email = e.message; }
    }
    json(res, 200, {teste_email,
      TRELLO_KEY: {...forma(process.env.TRELLO_KEY), formato_ok: /^[0-9a-f]{32}$/i.test(k)},
      TRELLO_TOKEN: {...forma(process.env.TRELLO_TOKEN), comeca_ATTA: t.startsWith('ATTA'), token_extraido_tamanho: t.length},
      TRELLO_TOKEN_ESCRITA: {...forma(process.env.TRELLO_TOKEN_ESCRITA), teste: escrita},
      teste_trello: trello,
      GMAIL_URL: !!process.env.GMAIL_URL, GMAIL_SEGREDO: !!process.env.GMAIL_SEGREDO, EMAIL_AVISOS: process.env.EMAIL_AVISOS || null, BREVO_API_KEY: !!process.env.BREVO_API_KEY, EMAIL_REMETENTE: !!process.env.EMAIL_REMETENTE,
    });
  } catch (e) { json(res, 500, {erro: e.message}); }
}
