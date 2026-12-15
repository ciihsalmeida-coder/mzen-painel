// Ações da equipe que precisam do servidor (só quem está na equipe):
//   sem op            → checagem de configuração (mostra só o formato das variáveis, nunca o valor)
//   ?op=push-chave    → chave pública dos avisos no celular
//   ?op=push-inscrever / push-sair / push-teste (POST)
//   ?op=trello-card   (POST {area, nome, desc}) → cria o card da nova demanda no Trello
import {usuarioDaEquipe, json, corpo, db, tokenDoCliente, baseUrl, espelharCards, previaEspelho, anexosDoCard, baixarAnexo, moverCard, comentarCard, trelloKey, trelloToken, trelloTokenEscrita, enviarEmail, QUADROS_TRELLO, listaDoQuadro, trelloW} from './_util.js';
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
    if (op === 'anexos') {   // artes do card (para revisar dentro do painel)
      const q = new URL(req.url, 'http://x').searchParams; const c = q.get('c') || (await corpo(req)).card;
      if (!/^[0-9a-f]{24}$/i.test(c || '')) return json(res, 400, {erro: 'Card inválido'});
      const [card] = await db(`cards?id=eq.${c}&select=link_peca,link`);
      const lista = await anexosDoCard(c);
      return json(res, 200, {link_peca: card?.link_peca || null, trello: card?.link || null,
        anexos: lista.map((a) => ({id: a.id, nome: a.name, tipo: a.mimeType.startsWith('image/') ? 'imagem' : a.mimeType.startsWith('video/') ? 'video' : 'pdf', grande: a.bytes > 4.3e6 && !a.mimeType.startsWith('image/')}))});
    }
    if (op === 'anexo') {   // o arquivo em si (binário)
      const q = new URL(req.url, 'http://x').searchParams;
      const c = q.get('c') || '', a = q.get('a') || '';
      if (!/^[0-9a-f]{24}$/i.test(c) || !/^[0-9a-f]{24}$/i.test(a)) return json(res, 400, {erro: 'Pedido inválido'});
      const r = await baixarAnexo(c, a, +q.get('w') || 1600);
      if (!r) return json(res, 404, {erro: 'Arquivo não encontrado'});
      if (r.grande) return json(res, 413, {erro: 'Arquivo grande demais para abrir aqui'});
      res.statusCode = 200; res.setHeader('Content-Type', r.tipo); res.setHeader('Cache-Control', 'private, max-age=3600'); return res.end(r.buf);
    }
    if (op === 'mudar-data') {   // arrastar o card no calendário: troca o "DD/MM" do começo do nome no Trello
      const b = await corpo(req);
      if (!/^[0-9a-f]{24}$/i.test(b.card || '') || !/^\d{4}-\d{2}-\d{2}$/.test(b.data || '')) return json(res, 400, {erro: 'Card ou data inválidos'});
      const c = await trelloW(`cards/${b.card}`, {params: {fields: 'name'}});
      const dm = `${b.data.slice(8, 10)}/${b.data.slice(5, 7)}`;
      const nome = /^\s*\d{1,2}\/\d{1,2}/.test(c.name) ? c.name.replace(/^\s*\d{1,2}\/\d{1,2}/, dm) : `${dm} ${c.name.trim()}`;
      await trelloW(`cards/${b.card}`, {method: 'PUT', params: {name: nome}});
      await db(`cards?id=eq.${b.card}`, {method: 'PATCH', body: {data_post: b.data, card: nome.slice(0, 140)}, headers: {Prefer: 'return=minimal'}}).catch(() => null);
      return json(res, 200, {ok: true, nome});
    }
    if (op === 'links') {   // links de aprovação ativos de um cliente
      const b = await corpo(req);
      if (!b.cliente) return json(res, 400, {erro: 'Informe o cliente'});
      const ls = await db(`links_aprovacao?cliente=eq.${encodeURIComponent(b.cliente)}&ativo=eq.true&select=token,titulo,ids,criado_em&order=criado_em.desc`);
      return json(res, 200, {links: ls.map((l) => ({token: l.token, titulo: l.titulo, ids: l.ids ? l.ids.length : 0, idsLista: l.ids || null, criado_em: l.criado_em, url: `${baseUrl(req)}/aprovar.html?t=${l.token}`}))});
    }
    if (op === 'link-desativar') {
      const b = await corpo(req);
      if (!/^[A-Za-z0-9_-]{20,80}$/.test(b.token || '')) return json(res, 400, {erro: 'Link inválido'});
      await db(`links_aprovacao?token=eq.${b.token}`, {method: 'PATCH', body: {ativo: false}, headers: {Prefer: 'return=minimal'}});
      return json(res, 200, {ok: true});
    }
    if (op === 'arquivar-card') {   // limpeza: arquiva no Trello (dá para desarquivar lá) um card esquecido
      if (!/gest/i.test(u.papel || '')) return json(res, 403, {erro: 'Só a gestão arquiva cards.'});
      const b = await corpo(req);
      if (!/^[0-9a-f]{24}$/i.test(b.card || '')) return json(res, 400, {erro: 'Card inválido'});
      await trelloW(`cards/${b.card}`, {method: 'PUT', params: {closed: 'true'}});
      await db(`cards?id=eq.${b.card}`, {method: 'PATCH', body: {aberto: false}, headers: {Prefer: 'return=minimal'}}).catch(() => null);
      return json(res, 200, {ok: true});
    }
    if (op === 'mover-card') {   // revisão: manda para o cliente, devolve para ajuste ou registra que o cliente aprovou
      const b = await corpo(req);
      if (!/^[0-9a-f]{24}$/i.test(b.card || '')) return json(res, 400, {erro: 'Card inválido'});
      const destino = {cliente: ['Aprovação do Cliente'], ajuste: ['Ajustes e Alteração', 'Ajustes'], aprovado: ['Aprovado pelo cliente', 'Aprovados'], postado: ['Postados ou Concluídos', 'Postados', 'Concluídos']}[b.para];
      if (!destino) return json(res, 400, {erro: 'Destino inválido'});
      const quem = String(u.nome || 'Cilene').split(' ')[0];
      const [k] = await db(`cards?id=eq.${b.card}&select=cliente,area,card`).catch(() => []);
      const lista = await moverCard(b.card, destino);
      if (b.para === 'postado') {   // limpeza: já foi ao ar, só o Trello estava atrasado
        await db(`cards?id=eq.${b.card}`, {method: 'PATCH', body: {etapa: 'Postado', aberto: false}, headers: {Prefer: 'return=minimal'}}).catch(() => null);
        return json(res, 200, {ok: true, lista});
      }
      const nota = String(b.comentario || '').slice(0, 3000);
      // Quem faz a peça é marcado no Trello (o Trello avisa); a Luana é marcada quando a peça é aprovada
      const faz = k?.area === 'Edição de vídeo' ? process.env.TRELLO_USUARIO_EDITOR : (process.env.TRELLO_USUARIO_DESIGN || 'deborasamiarodriguessantana');
      const luana = process.env.TRELLO_USUARIO_LUANA || 'luana88138451';
      if (b.para === 'ajuste' && nota) await comentarCard(b.card, `${faz ? '@' + faz + ' ' : ''}Ajuste pedido por ${quem}${b.doCliente ? ' (pedido do cliente)' : ' (revisão interna no painel)'}:\n\n${nota}`);
      if (b.para === 'aprovado') await comentarCard(b.card, `@${luana} ${k?.cliente || 'O cliente'} aprovou (registrado por ${quem} no painel).${nota ? '\n\n' + nota : ' Pode seguir para a postagem.'}`).catch(() => null);
      const etapa = {cliente: 'Aguardando cliente', ajuste: 'Ajustes', aprovado: 'Aprovado, falta postar'}[b.para];
      let espelho = null;
      if (b.para === 'cliente' && k) espelho = await espelharCards(k.cliente, [b.card]).catch(() => null);
      if (b.para === 'cliente') {
        // peça que o cliente pediu para ajustar volta no mesmo link, marcada como nova versão
        const [cal] = await db(`calendario?id=eq.tr-${b.card}&select=status,versao,comentario_cliente`).catch(() => []);
        if (cal && cal.status === 'ajuste') await db(`calendario?id=eq.tr-${b.card}`, {method: 'PATCH', headers: {Prefer: 'return=minimal'},
          body: {status: 'enviado', versao: (cal.versao || 1) + 1, ajuste_anterior: cal.comentario_cliente || null, comentario_cliente: null, decidido_em: null, decidido_por: null, enviado_em: new Date().toISOString()}}).catch(() => null);
      }
      if (b.para !== 'cliente') {
        // cópia no quadro do cliente e calendário do painel andam junto
        const [e] = await db(`espelhos?card_origem=eq.${b.card}&select=card_cliente`).catch(() => []);
        if (e) {
          await moverCard(e.card_cliente, b.para === 'aprovado' ? ['Aprovados', 'Aprovado'] : ['Em alteração', 'Alterar', 'Ajustes']).catch(() => null);
          await db(`espelhos?card_origem=eq.${b.card}`, {method: 'PATCH', body: {situacao: b.para === 'aprovado' ? 'aprovado' : 'ajuste', atualizado_em: new Date().toISOString()}, headers: {Prefer: 'return=minimal'}}).catch(() => null);
        }
        if (b.para === 'aprovado' || b.doCliente) await db(`calendario?id=eq.tr-${b.card}`, {method: 'PATCH', headers: {Prefer: 'return=minimal'},
          body: {status: b.para === 'aprovado' ? 'aprovado' : 'ajuste', comentario_cliente: b.para === 'aprovado' ? null : nota || null, decidido_em: new Date().toISOString(), decidido_por: quem}}).catch(() => null);
      }
      if (b.para === 'aprovado') await avisar({nomes: ['luana']}, {titulo: `${k?.cliente || 'Cliente'} aprovou`, tag: 'aprovado-' + b.card,
        texto: `${String(k?.card || 'Peça').slice(0, 90)}${nota ? ' · ' + nota.slice(0, 80) : ' · pode postar'}`, url: '/#/producao'}).catch(() => 0);
      await db(`cards?id=eq.${b.card}`, {method: 'PATCH', body: {etapa, desde: new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10)}, headers: {Prefer: 'return=minimal'}}).catch(() => null);
      return json(res, 200, {ok: true, lista, espelho: espelho?.ok ? espelho.copiados : 0});
    }
    if (op === 'espelho-previa') { const b = await corpo(req); const r = await previaEspelho(b.cliente); return json(res, r.erro ? 400 : 200, r); }
    if (op === 'espelhar') {   // copia para o quadro do cliente as peças que estão esperando a aprovação dele
      const b = await corpo(req);
      if (!b.cliente) return json(res, 400, {erro: 'Informe o cliente'});
      let ids = b.cards;
      if (!ids?.length) return json(res, 400, {erro: 'Escolha as peças para copiar.'});
      const r = await espelharCards(b.cliente, ids);
      return json(res, r.erro ? 400 : 200, r);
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
      // prazo de entrega vira o "due" do card (18h de Brasília)
      const due = /^\d{4}-\d{2}-\d{2}$/.test(b.entrega || '') ? `${b.entrega}T21:00:00.000Z` : undefined;
      const card = await trelloW('cards', {method: 'POST', params: {idList: lista.id, name: String(b.nome || 'Nova demanda').slice(0, 200), desc: String(b.desc || '').slice(0, 16000), pos: 'bottom', ...(due ? {due} : {})}});
      // No quadro do cliente: só título, datas e legenda (as instruções ficam no card da produção)
      let doCliente = null;
      if (b.espelhar && b.cliente) {
        try {
          const [cli] = await db(`clientes?nome=eq.${encodeURIComponent(b.cliente)}&select=trello_quadro`);
          if (!cli?.trello_quadro) doCliente = {erro: 'Este cliente não tem quadro no Trello cadastrado.'};
          else {
            const lc = await listaDoQuadro(cli.trello_quadro, ['Em andamento', 'Em produção', 'Novas solicitações', 'Demandas', 'A fazer'])
              || (await trelloW(`boards/${cli.trello_quadro}/lists`, {params: {fields: 'name', filter: 'open'}}))[0];
            const fd = (d) => (d ? d.split('-').reverse().slice(0, 2).join('/') : '—');
            const desc = [`Título: ${b.titulo || ''}`, `Formato: ${b.formato || ''}`, `Data de postagem: ${fd(b.data)}`, `Entrega da arte: ${fd(b.entrega)}`, '', 'Legenda:', b.legenda || '—'].join('\n');
            const cc = await trelloW('cards', {method: 'POST', params: {idList: lc.id, name: String(b.nome || 'Nova demanda').slice(0, 200), desc: desc.slice(0, 16000), pos: 'top', ...(due ? {due} : {})}});
            await db('espelhos', {method: 'POST', body: {card_origem: card.id, card_cliente: cc.id, cliente: b.cliente, quadro: cli.trello_quadro, url: cc.shortUrl}, headers: {Prefer: 'return=minimal'}});
            doCliente = {url: cc.shortUrl, lista: lc.name};
          }
        } catch (e) { doCliente = {erro: e.message}; }
      }
      return json(res, 200, {ok: true, url: card.shortUrl, lista: lista.name, cliente: doCliente});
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
