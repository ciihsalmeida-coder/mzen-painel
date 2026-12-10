// Página de aprovação do calendário pelo cliente (sem login, pelo link com token)
import {icone} from './icones.js';
const q = new URLSearchParams(location.search);
const DEMO = q.has('demo'), TOKEN = ((q.get('t') || '').match(/[A-Za-z0-9_-]{20,}/) || [q.get('t')])[0];
const h = (tag, attrs = {}, ...filhos) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat(Infinity)) if (f != null && f !== false) el.append(f.nodeType ? f : document.createTextNode(String(f)));
  return el;
};
const ic = (nome) => icone(nome, 16);
const icones = () => {};
const fmt = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
const diaSem = (d) => ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(d + 'T12:00:00Z').getUTCDay()];
const decisoes = {};
let dados, aba = 'aprovar', portalDados = null;
const ABAS = [['jornada', 'Estratégia', 'rocket'], ['aprovar', 'Para aprovar', 'check-check'], ['calendario', 'Conteúdo', 'calendar'], ['email', 'E-mail', 'mail'], ['resultados', 'Resultados', 'chart'], ['relatorio', 'Relatório', 'file-text']];
const EST = () => (portalDados && portalDados.estrategia) || (dados && dados.estrategia) || null;
const nav = (pend) => dados?.avulso ? null : h('nav', {class: 'abas'}, h('div', {class: 'in'}, ABAS.filter(([v]) => v !== 'email' || EST()?.email).map(([v, t, i]) => h('button', {class: v === aba ? 'on' : null, onclick: () => { aba = v; scrollTo(0, 0); desenhar(); }}, ic(i), h('span', {}, t), v === 'aprovar' && pend ? h('b', {class: 'num'}, pend) : null))));
const num = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR'));

async function carregar() {
  if (DEMO) {
    const cal = await fetch('demo/calendario.json').then((r) => r.json());
    const cli = q.get('cliente') || 'TAURI';
    const amostra = (i) => i === 0 ? [1, 2, 3].map((n) => ({tipo: 'imagem', nome: `CARROSSEL_0${n}.png`, src: `assets/logo.png`})) : [];
    return {cliente: cli === 'TAURI' ? 'Tauri Cargo' : cli, horas: 48,
      posts: cal.filter((p) => p.cliente === cli).map((p, i) => ({...p, status: 'enviado', midias: amostra(i)}))};
  }
  const r = await fetch('/api/aprovar?t=' + encodeURIComponent(TOKEN || ''));
  const j = await r.json();
  if (!r.ok) throw new Error(j.erro || 'Link inválido.');
  return j;
}

// Arte da peça: imagens (carrossel), vídeo, PDF ou prévia do Google Drive
function blocoMidia(p) {
  const midias = (p.midias || []).filter((m) => !m.grande);
  const drive = (p.link_peca || '').match(/drive\.google\.com\/file\/d\/([\w-]+)/);
  const itens = midias.map((m) => m.tipo === 'imagem'
    ? h('div', {}, h('img', {src: m.src, alt: m.nome, loading: 'lazy', onclick: () => zoom(m.src)}))
    : m.tipo === 'video' ? h('div', {}, h('video', {src: m.src, controls: true, playsinline: true, preload: 'metadata'}))
    : h('div', {style: 'background:#fff;padding:24px'}, h('a', {class: 'btn', href: m.src, target: '_blank', rel: 'noopener'}, ic('file-text'), 'Abrir PDF · ' + m.nome)));
  if (drive) itens.push(h('div', {}, h('iframe', {src: `https://drive.google.com/file/d/${drive[1]}/preview`, allow: 'autoplay', loading: 'lazy', title: 'Arte da peça'})));
  if (!itens.length) {
    if (/artigo/i.test(p.formato || '') && !p.link_peca) return null; // artigo é só texto
    return p.link_peca
      ? h('div', {class: 'sem-arte'}, ic('external-link'), h('span', {style: 'flex:1'}, 'A arte está em outro site.'), h('a', {class: 'btn', href: p.link_peca, target: '_blank', rel: 'noopener'}, 'Ver a arte'))
      : (p.midias || []).some((m) => m.grande)
        ? h('div', {class: 'sem-arte'}, ic('film'), 'O vídeo é grande demais para abrir aqui. A Mzen vai mandar o link.')
        : h('div', {class: 'sem-arte'}, ic('image-off'), 'A arte desta peça ainda não foi anexada. Avise a Mzen antes de aprovar.');
  }
  const car = h('div', {class: 'carrossel'}, itens);
  const cont = h('span', {class: 'm-cont num'}, `1/${itens.length}`);
  const pontos = itens.length > 1 ? h('div', {class: 'pontos'}, itens.map((_, i) => h('i', {class: i ? null : 'on'}))) : null;
  const ir = (d) => car.scrollBy({left: d * car.clientWidth, behavior: 'smooth'});
  car.addEventListener('scroll', () => {
    const i = Math.round(car.scrollLeft / Math.max(1, car.clientWidth));
    cont.textContent = `${i + 1}/${itens.length}`;
    pontos?.querySelectorAll('i').forEach((el, k) => el.classList.toggle('on', k === i));
  }, {passive: true});
  return [h('div', {class: 'midia'}, car, itens.length > 1 ? [cont,
    h('button', {class: 'm-nav e', 'aria-label': 'Anterior', onclick: () => ir(-1)}, ic('chevron-left')),
    h('button', {class: 'm-nav d', 'aria-label': 'Próxima', onclick: () => ir(1)}, ic('chevron-right'))] : null), pontos];
}
function zoom(src) { const z = h('div', {class: 'zoom', onclick: () => z.remove()}, h('img', {src})); document.body.append(z); }

// Respondida = o servidor já gravou aprovação ou ajuste. Ela sai da fila "Para aprovar" e vai para "Já respondidas".
const respondida = (p) => ['aprovado', 'ajuste'].includes(p.status);
const naFila = (p) => !respondida(p) || enviando.has(p.id) || recem.has(p.id) || reabertas.has(p.id);

function cartao(p) {
  const d = decisoes[p.id] || {};
  const env = enviando.has(p.id), ok = recem.get(p.id);
  // Confirmação no lugar da peça: fica visível alguns segundos e depois a peça sai da fila
  if (ok) {
    const aj = ok === 'ajuste';
    return h('article', {class: 'peca confirmada ' + ok, 'data-id': p.id},
      h('div', {class: 'conf'}, h('span', {class: 'conf-ic'}, ic(aj ? 'send' : 'circle-check')),
        h('div', {}, h('b', {}, aj ? 'Pedido de ajuste enviado' : 'Peça aprovada'),
          h('span', {}, `${fmt(p.data)} · ${p.tema || 'Peça'} — a equipe da Mzen já recebeu.`))));
  }
  const aberto = d.abrir || reabertas.has(p.id) && p.status === 'ajuste';
  const coment = h('textarea', {placeholder: 'O que você gostaria de mudar?', disabled: env || null,
    oninput: (e) => { decisoes[p.id] = {...(decisoes[p.id] || {id: p.id, abrir: true}), rascunho: e.target.value}; }},
    d.rascunho ?? d.comentario ?? (p.status === 'ajuste' ? p.comentario_cliente || '' : ''));
  const enviarAjuste = () => {
    if (!coment.value.trim()) { coment.focus(); return alerta('Escreva o que você gostaria de mudar.'); }
    decidir({id: p.id, decisao: 'ajuste', comentario: coment.value.trim()});
  };
  return h('article', {class: 'peca' + (env ? ' enviando' : ''), 'data-id': p.id},
    h('div', {class: 'p-cab'}, h('span', {class: 'd num'}, ic('calendar'), `${fmt(p.data)} · ${diaSem(p.data)}`),
      h('span', {class: 'badge' + (env ? ' env' : '')}, env ? 'Enviando…' : reabertas.has(p.id) ? 'Mudando a resposta' : p.versao > 1 ? 'Nova versão' : 'Aguardando você')),
    blocoMidia(p),
    h('div', {class: 'p-corpo'},
      h('h3', {}, p.tema || 'Peça'), h('div', {class: 'p-meta'}, [p.formato, p.pilar, p.publico].filter(Boolean).join(' · ')),
      p.versao > 1 && p.status === 'enviado' ? h('div', {class: 'nova-versao'}, ic('refresh'), h('div', {}, h('b', {}, 'Nova versão, com o ajuste que você pediu'), p.ajuste_anterior ? h('span', {}, '“' + p.ajuste_anterior + '”') : null)) : null,
      blocoPorque(p),
      p.texto ? [h('div', {class: 'lbl'}, /artigo/i.test(p.formato || '') ? 'Texto do artigo' : /roteiro/i.test(p.texto) ? 'Roteiro' : 'Texto da arte'), h('pre', {}, p.texto)] : null,
      p.legenda ? [h('div', {class: 'lbl'}, 'Legenda'), h('pre', {}, p.legenda + (p.hashtags ? '\n\n' + p.hashtags : ''))] : null,
      aberto || (env && d.decisao === 'ajuste') ? [h('div', {class: 'lbl'}, 'Pedido de ajuste'), coment] : null,
      h('div', {class: 'p-acoes'},
        h('button', {class: 'btn ok', disabled: env || null, onclick: () => decidir({id: p.id, decisao: 'aprovado'})},
          env && d.decisao === 'aprovado' ? [h('i', {class: 'gira'}), 'Enviando…'] : [ic('check'), 'Aprovar']),
        aberto || (env && d.decisao === 'ajuste')
          ? h('button', {class: 'btn warn on', disabled: env || null, onclick: enviarAjuste},
              env ? [h('i', {class: 'gira'}), 'Enviando…'] : [ic('send'), 'Enviar pedido de ajuste'])
          : h('button', {class: 'btn warn', disabled: env || null, onclick: () => { decisoes[p.id] = {id: p.id, abrir: true}; desenhar(); }}, ic('pencil'), 'Pedir ajuste')),
      reabertas.has(p.id) && !env ? h('button', {class: 'link-btn', onclick: () => { reabertas.delete(p.id); delete decisoes[p.id]; desenhar(); }}, 'Cancelar e manter a resposta anterior') : null));
}

function linhaRespondida(p) {
  const aj = p.status === 'ajuste';
  return h('div', {class: 'resp-item'},
    h('span', {class: 'num lc-d'}, `${fmt(p.data)} ${diaSem(p.data)}`),
    h('span', {class: 'lc-t'}, p.tema || 'Peça', aj && p.comentario_cliente ? h('small', {}, 'Ajuste: ' + p.comentario_cliente) : h('small', {}, p.formato || '')),
    h('span', {class: 'badge ' + (aj ? 'warn' : 'ok')}, aj ? 'Ajuste pedido' : 'Aprovada'),
    h('button', {class: 'link-btn', onclick: () => { reabertas.add(p.id); decisoes[p.id] = aj ? {id: p.id, abrir: true, rascunho: p.comentario_cliente || ''} : {id: p.id}; abrirResp = false; desenhar(); scrollTo(0, 0); }}, 'Mudar'));
}

let abrirResp = false;
function desenhar() {
  if (aba !== 'aprovar') return desenharPortal();
  const posts = dados.posts;
  const fila = posts.filter(naFila), feitas = posts.filter((p) => respondida(p) && !naFila(p));
  const pend = posts.filter((p) => !respondida(p)).length;
  const nome = h('input', {placeholder: 'Seu nome', value: localStorage.getItem('mzen-nome') || '', style: 'max-width:220px', oninput: (e) => { try { localStorage.setItem('mzen-nome', e.target.value); } catch {} }});
  const semanas = {};
  for (const p of fila) (semanas[p.semana || 'Programação'] ||= []).push(p);
  const y = scrollY;
  const respondidasN = posts.length - pend;
  document.body.replaceChildren(
    h('header', {class: 'ap-top'}, h('div', {class: 'in'}, h('img', {src: 'assets/logo.png', alt: 'Mzen'}),
      h('span', {class: 'cli'}, dados.cliente), posts.length ? h('span', {class: 'cont num'}, `${respondidasN}/${posts.length} respondidas`) : null),
      h('div', {class: 'trilho'}, h('b', {style: `width:${posts.length ? 100 * respondidasN / posts.length : 0}%`}))),
    nav(pend),
    h('main', {},
      h('section', {class: 'intro'},
        h('h1', {}, pend ? `${pend} ${pend === 1 ? 'peça' : 'peças'} para aprovar` : posts.length ? 'Tudo respondido. Obrigado!' : 'Nenhuma peça esperando a sua aprovação'),
        h('p', {}, pend ? 'Veja cada arte e toque em Aprovar ou em Pedir ajuste. Cada resposta chega na hora para a equipe da Mzen, e a peça sai desta lista.'
          : posts.length ? 'Suas respostas já chegaram para a equipe da Mzen. Se mudar de ideia, use "Mudar" na lista abaixo.' : 'Quando a Mzen enviar novas peças, elas aparecem neste mesmo link.'),
        dados.horas && pend ? h('div', {class: 'regra'}, ic('clock'), `Peças sem resposta em ${dados.horas}h úteis seguem como aprovadas, conforme o contrato.`) : null,
        pend ? h('div', {class: 'linha-acoes'}, nome,
          pend > 1 ? h('button', {class: 'btn', disabled: enviando.size || null, onclick: () => { posts.forEach((p) => { if (!respondida(p) && !enviando.has(p.id)) decidir({id: p.id, decisao: 'aprovado'}); }); }}, ic('check-check'), 'Aprovar todas') : null) : null),
      Object.entries(semanas).map(([s, lista]) => [h('div', {class: 'sem'}, s), lista.map(cartao)]),
      !fila.length && posts.length ? h('div', {class: 'peca vazio'}, h('h3', {}, 'Nenhuma peça esperando você')) : null,
      !posts.length ? h('div', {class: 'peca vazio'}, h('h3', {}, 'Tudo em dia por aqui')) : null,
      feitas.length ? h('details', {class: 'peca resp', open: abrirResp || !fila.length || null, ontoggle: (e) => { abrirResp = e.target.open; }},
        h('summary', {}, ic('check-check'), `Já respondidas (${feitas.length})`), feitas.map(linhaRespondida)) : null),
    ...(posts.length ? [h('div', {class: 'fim'}, h('div', {class: 'in'},
      h('span', {class: 'txt num'}, enviando.size ? 'Enviando sua resposta…' : pend ? `Faltam ${pend} · cada resposta já chega para a Mzen` : 'Tudo respondido'),
      !pend && !enviando.size ? h('span', {class: 'badge ok'}, 'Tudo respondido') : enviando.size ? h('span', {class: 'badge env'}, 'Enviando…') : null))] : []));
  icones();
  scrollTo(0, y);
}

// Cada resposta é enviada na hora (as que acontecem juntas, como "Aprovar todas", vão num envio só)
const enviando = new Set(), recem = new Map(), reabertas = new Set();
let filaTimer = null;
function decidir(d) {
  if (enviando.has(d.id)) return;
  decisoes[d.id] = d; enviando.add(d.id); desenhar();
  clearTimeout(filaTimer); filaTimer = setTimeout(enviarFila, 300);
}
async function enviarFila() {
  const ids = [...enviando];
  const lista = ids.map((id) => decisoes[id]).filter((d) => d && (d.decisao === 'aprovado' || (d.decisao === 'ajuste' && d.comentario)));
  if (!lista.length) { enviando.clear(); return desenhar(); }
  try {
    if (!DEMO) {
      const r = await fetch('/api/aprovar', {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({t: TOKEN, nome: document.querySelector('.linha-acoes input')?.value || localStorage.getItem('mzen-nome') || 'Cliente', decisoes: lista})});
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.salvas === 0) throw new Error();
    } else await new Promise((ok) => setTimeout(ok, 700));
    for (const d of lista) {
      const p = dados.posts.find((x) => x.id === d.id);
      if (p) { p.status = d.decisao; p.comentario_cliente = d.comentario || null; }
      delete decisoes[d.id]; enviando.delete(d.id); reabertas.delete(d.id); recem.set(d.id, d.decisao);
    }
    portalDados = null;
    desenhar();
    alerta(lista.length > 1 ? `${lista.length} respostas enviadas para a Mzen. Obrigado!` : lista[0].decisao === 'ajuste' ? 'Pedido de ajuste enviado. A equipe da Mzen já recebeu.' : 'Peça aprovada. Obrigado!', 'ok');
    // A confirmação fica na tela por um instante e a peça sai da fila
    setTimeout(() => {
      const els = lista.map((d) => document.querySelector(`.peca[data-id="${d.id}"]`)).filter(Boolean);
      els.forEach((el) => el.classList.add('saindo'));
      setTimeout(() => { lista.forEach((d) => recem.delete(d.id)); if (aba === 'aprovar') desenhar(); }, 350);
    }, 2200);
  } catch {
    for (const d of lista) enviando.delete(d.id);
    desenhar(); alerta('Não foi possível enviar. Verifique a internet e toque de novo.', 'erro');
  }
}
// ---------- Portal: calendário, resultados e relatório ----------
const ST_PORTAL = {rascunho: ['', 'Em preparação'], enviado: ['', 'Aguardando você'], aprovado: ['ok', 'Aprovada'], ajuste: ['warn', 'Em ajuste'], publicado: ['ok', 'Publicada']};
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
async function desenharPortal() {
  const corpo = h('main', {});
  const add = (...xs) => corpo.append(...xs.flat(Infinity).filter((x) => x != null && x !== false));
  document.body.replaceChildren(
    h('header', {class: 'ap-top'}, h('div', {class: 'in'}, h('img', {src: 'assets/logo.png', alt: 'Mzen'}), h('span', {class: 'cli'}, dados.cliente))),
    nav(dados.posts.filter((p) => p.status === 'enviado').length), corpo);
  if (aba === 'relatorio') {
    add(h('section', {class: 'intro'}, h('h1', {}, 'Relatório de trabalho'), h('p', {}, 'O que a Mzen entregou nos últimos 30 dias, atualizado sempre que você abrir.'),
      h('div', {class: 'linha-acoes'}, h('a', {class: 'btn pri', href: DEMO ? '#' : '/api/relatorio?t=' + encodeURIComponent(TOKEN), target: '_blank', rel: 'noopener'}, ic('external-link'), 'Abrir o relatório completo'))),
      DEMO ? null : h('iframe', {class: 'rel-frame', src: '/api/relatorio?t=' + encodeURIComponent(TOKEN), title: 'Relatório', loading: 'lazy'}));
    return;
  }
  if (!portalDados) {
    add(h('p', {class: 'carregando'}, h('i', {class: 'gira'}), ' Carregando…'));
    try {
      portalDados = DEMO ? {calendario: dados.posts.map((p, i) => ({...p, status: ['rascunho', 'enviado', 'aprovado', 'ajuste'][i % 4]})), metricas: [], posts: [], relatorios: []}
        : await fetch('/api/aprovar?parte=portal&t=' + encodeURIComponent(TOKEN)).then((r) => r.json());
    } catch { portalDados = {calendario: [], metricas: [], posts: [], relatorios: []}; }
    return desenharPortal();
  }
  const P = portalDados;
  if (aba === 'jornada') return add(telaJornada(P));
  if (aba === 'calendario') return add(telaConteudo(P));
  if (aba === 'email') return add(telaEmail(P));
  // resultados
  const redes = {};
  for (const m of P.metricas || []) (redes[m.rede] ||= []).push(m);
  const card = (t, v, sub) => h('div', {class: 'kpi-p'}, h('span', {}, t), h('b', {class: 'num'}, v), sub ? h('small', {}, sub) : null);
  add(h('section', {class: 'intro'}, h('h1', {}, 'Resultados nas redes'), h('p', {}, 'Números das suas contas, lidos automaticamente todos os dias.')),
    Object.keys(redes).length ? Object.entries(redes).map(([rede, ms]) => {
      const u = ms[ms.length - 1], a = ms[ms.length - 2];
      const max = Math.max(1, ...ms.map((x) => x.seguidores || 0)), min = Math.min(...ms.map((x) => x.seguidores || max));
      return h('div', {class: 'peca p-res'}, h('div', {class: 'p-cab'}, ic(rede === 'Instagram' ? 'instagram' : 'chart'), h('b', {}, rede), h('span', {class: 'badge'}, `${MESES[+u.mes.slice(5, 7) - 1]}/${u.mes.slice(2, 4)}`)),
        h('div', {class: 'kpis-p'}, card('Seguidores', num(u.seguidores), a?.seguidores ? `${u.seguidores - a.seguidores >= 0 ? '+' : ''}${num(u.seguidores - a.seguidores)} no mês` : null),
          card('Novos seguidores', num(u.novos_seguidores)), card('Alcance', num(u.alcance)), card(rede === 'LinkedIn' ? 'Impressões' : 'Engajamento', num(rede === 'LinkedIn' ? u.impressoes : u.engajamento)), card('Posts', num(u.posts))),
        ms.length > 1 ? h('div', {class: 'mini-graf'}, ms.map((x) => h('div', {}, h('i', {style: `height:${8 + 52 * ((x.seguidores || min) - min) / Math.max(1, max - min)}px`}), h('span', {}, MESES[+x.mes.slice(5, 7) - 1])))) : null);
    }) : h('div', {class: 'peca vazio'}, h('h3', {}, 'Resultados em breve'), h('p', {style: 'color:var(--mut)'}, 'Os números aparecem assim que a conta estiver conectada.')),
    (P.posts || []).length ? [h('div', {class: 'sem'}, 'Posts dos últimos 30 dias'), h('div', {class: 'peca lista-cal'}, P.posts.map((x) => h('a', {class: 'lc', href: x.link || '#', target: '_blank', rel: 'noopener'},
      h('span', {class: 'num lc-d'}, fmt(String(x.data).slice(0, 10))), h('span', {class: 'lc-t'}, x.legenda || x.tipo || 'Post', h('small', {}, x.tipo || '')),
      h('span', {class: 'num lc-n'}, ic('heart'), num(x.curtidas), ' ', ic('message-square'), num(x.comentarios)))))] : null);
}

// Nossa jornada: o caminho de cada peça (com o que está em cada etapa agora) e a estratégia combinada
const MESES_L = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function telaJornada(P) {
  const J = P.jornada || {etapas: {}}, E = P.estrategia || null, et = J.etapas || {};
  const soma = (...ks) => ks.reduce((t, k) => t + (et[k] || 0), 0);
  const insta = (P.metricas || []).filter((m) => m.rede === 'Instagram' && m.seguidores).slice(-1)[0];
  const planejadas = (P.calendario || []).filter((p) => p.data >= (P.hoje || '').slice(0, 8) + '01' && p.data.slice(0, 7) === (P.hoje || '').slice(0, 7)).length;
  const mesD = J.desde ? MESES_L[+J.desde.slice(5, 7) - 1] : '', desde = J.desde ? `${mesD[0].toUpperCase() + mesD.slice(1)} de ${J.desde.slice(0, 4)}` : null;
  const num2 = (v) => (v == null ? '—' : Number(v).toLocaleString('pt-BR'));
  const passos = [
    ['Planejamento', 'Montamos o calendário do mês a partir da estratégia: temas, formatos e datas.', planejadas, planejadas === 1 ? 'peça planejada este mês' : 'peças planejadas este mês', 'calendar'],
    ['Criação', 'Design e vídeo produzem cada peça com o briefing completo.', soma('Na fila', 'Em produção', 'Ajustes'), 'em criação agora', 'palette'],
    ['Revisão Mzen', 'Antes de chegar até você, a peça passa pela revisão da Mzen.', soma('Aprovação interna'), 'em revisão', 'eye'],
    ['Sua aprovação', 'Você vê a arte pronta no link, aprova ou pede ajuste com um toque.', soma('Aguardando cliente'), 'esperando você', 'check-check'],
    ['Agendamento', 'Com o ok, a peça é agendada no dia e horário combinados.', soma('Aprovado, falta postar', 'Agendado'), 'agendadas', 'clock'],
    ['Publicação e resultados', 'Publicamos, acompanhamos os números e trazemos para este portal.', J.postados30 || 0, 'publicadas nos últimos 30 dias', 'chart']];
  const pilares = (E?.pilares || []).map((x) => ({...x, n: (P.calendario || []).filter((p) => (p.pilar || '').toLowerCase().includes(String(x.nome || '').toLowerCase().split(' ')[0])).length}));
  const sec = (t, sub, ...c) => h('section', {class: 'jn-sec'}, h('h2', {}, t), sub ? h('p', {class: 'jn-sub'}, sub) : null, ...c);
  return [
    h('section', {class: 'intro jn-intro'}, h('h1', {}, `${dados.cliente} e Mzen`), h('p', {}, 'O caminho de cada conteúdo, a estratégia que guia o trabalho e o que vem a seguir. Tudo atualizado em tempo real.')),
    h('div', {class: 'jn-nums'},
      desde ? h('div', {}, h('b', {}, desde), h('span', {}, 'juntos desde')) : null,
      h('div', {}, h('b', {class: 'num'}, num2(J.postados)), h('span', {}, 'peças publicadas')),
      h('div', {}, h('b', {class: 'num'}, num2(J.postados30)), h('span', {}, 'nos últimos 30 dias')),
      insta ? h('div', {}, h('b', {class: 'num'}, num2(insta.seguidores)), h('span', {}, 'seguidores no Instagram')) : h('div', {}, h('b', {class: 'num'}, num2(planejadas)), h('span', {}, 'planejadas para este mês'))),
    sec('Como cada conteúdo chega ao seu público', 'Seis etapas, sempre com você no controle. Os números mostram onde estão as suas peças agora.',
      h('ol', {class: 'jn-passos'}, passos.map(([t, d, n, rot, i], k) => h('li', {class: (k === 3 && n ? 'voce' : '') + (n ? ' ativo' : '')},
        h('span', {class: 'jn-n'}, ic(i)), h('div', {class: 'jn-t'}, h('b', {}, `${k + 1}. ${t}`), h('p', {}, d)),
        h('span', {class: 'jn-q'}, h('b', {class: 'num'}, n), h('small', {}, rot)),
        k === 3 && n ? h('button', {class: 'btn pri jn-cta', onclick: () => { aba = 'aprovar'; scrollTo(0, 0); desenhar(); }}, 'Ver o que está esperando você') : null)))),
    E ? [
      sec('Estratégia' + (E.ciclo ? ` · ${E.ciclo}` : ''), E.publico ? `Para quem falamos: ${E.publico}` : null,
        E.objetivo ? h('div', {class: 'jn-obj'}, h('span', {}, 'Objetivo do ciclo'), h('p', {}, E.objetivo)) : null,
        (E.metas || []).length ? h('div', {class: 'jn-metas'}, E.metas.map((m) => h('div', {}, h('small', {}, m.nome), h('b', {}, m.titulo), h('p', {}, m.texto)))) : null,
        (E.publicos || []).length ? [h('h3', {}, 'Com quem falamos'), h('div', {class: 'jn-pub'}, E.publicos.map((x) => h('div', {},
          h('small', {}, x.idioma || ''), h('b', {}, x.nome), h('p', {}, x.quem), x.mensagem ? h('p', {class: 'msg'}, '“' + x.mensagem + '”') : null)))] : null,
        (E.ritmo || []).length ? [h('h3', {}, 'O ritmo do ciclo'), h('div', {class: 'jn-ritmo'}, E.ritmo.map((x) => h('div', {}, h('b', {}, x.n), h('span', {}, x.rot), h('p', {}, x.txt))))] : null,
        pilares.length ? [h('h3', {}, 'Pilares de conteúdo'), h('div', {class: 'jn-pil'}, pilares.map((x) => h('div', {},
          h('b', {}, x.nome), x.porque ? h('p', {}, x.porque) : null, x.n ? h('small', {class: 'num'}, `${x.n} ${x.n === 1 ? 'peça programada' : 'peças programadas'}`) : null)))] : null),
      (E.fazendo || []).length ? sec('O que estamos fazendo', null, h('ul', {class: 'jn-lista'}, E.fazendo.map((t) => h('li', {}, ic('check'), h('span', {}, t))))) : null,
      (E.proximos || []).length ? sec('Próximos passos', null, h('ol', {class: 'jn-tempo'}, E.proximos.map((x) => h('li', {}, h('b', {}, x.quando || ''), h('span', {}, x.o_que || ''))))) : null,
      (E.medidas || []).length ? sec('Como vamos medir', null, h('div', {class: 'jn-med'}, E.medidas.map((t) => h('span', {}, t)))) : null,
      (E.precisamos || []).length ? sec('O que precisamos de vocês', 'Para o plano sair no prazo.', h('ol', {class: 'jn-tempo'}, E.precisamos.map((x) => h('li', {}, h('b', {}, x.quando || ''), h('span', {}, x.o_que || ''))))) : null] : null,
    h('p', {class: 'jn-rod'}, 'Dúvidas sobre a estratégia? Fale com a equipe Mzen.')];
}

// Por que este post: liga a peça à estratégia (pilar, público, formato) e mostra o que precisa de validação
function porQue(p) {
  const E = EST(); if (!E) return [];
  const low = (x) => String(x || '').toLowerCase();
  const out = [];
  const pil = (E.pilares || []).find((x) => low(p.pilar).includes(low(x.nome).split(/[\s→]/)[0]));
  if (pil?.porque) out.push(['target', `${pil.nome}: ${pil.porque}`]);
  const pubs = (E.publicos || []).filter((x) => /ambos/.test(low(p.publico)) ? !/internacional/.test(low(x.nome)) : (x.chave || [x.nome]).some((k) => low(p.publico).includes(low(k))));
  for (const x of pubs) if (x.mensagem) out.push(['users', `Para ${low(x.nome)}: ${x.mensagem}`]);
  const f = low(p.formato), fm = E.formatos || {};
  const k = Object.keys(fm).find((key) => f.includes(key) || (key === 'arte' && f.includes('estática')));
  if (k) out.push(['sparkles', fm[k]]);
  if (p.observacoes) out.push(['alert', 'Para validar: ' + p.observacoes]);
  return out;
}
function blocoPorque(p) {
  const b = porQue(p); if (!b.length) return null;
  return h('div', {class: 'porque'}, h('div', {class: 'lbl'}, 'Por que este post'), h('ul', {}, b.map(([i, t]) => h('li', {class: i === 'alert' ? 'val' : null}, ic(i), h('span', {}, t)))));
}
const ehEmail = (p) => /e-?mail|régua|news/i.test(p.formato || '') || /newsletter|régua/i.test(p.pilar || '');
function telaConteudo(P) {
  const lista = (P.calendario || []).slice().sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
  if (!lista.length) return h('div', {class: 'peca vazio'}, h('h3', {}, 'Calendário ainda não publicado'), h('p', {style: 'color:var(--mut)'}, 'Assim que a Mzen montar a programação, ela aparece aqui.'));
  const semanas = {};
  for (const p of lista) (semanas[p.semana || `${MESES[+p.data.slice(5, 7) - 1]}`] ||= []).push(p);
  const redes = lista.filter((p) => !ehEmail(p)).length, mails = lista.length - redes;
  const card = (p) => {
    const st = ST_PORTAL[p.status] || ['', p.status];
    return h('article', {class: 'ct' + (ehEmail(p) ? ' mail' : '')},
      h('div', {class: 'ct-cab'}, h('span', {class: 'ct-d'}, h('b', {class: 'num'}, fmt(p.data)), ' ', diaSem(p.data)), h('span', {class: 'ct-f'}, ic(ehEmail(p) ? 'mail' : /reels|v[íi]deo/i.test(p.formato || '') ? 'video' : 'image'), p.formato || ''),
        h('span', {class: 'badge ' + st[0]}, st[1])),
      h('h3', {}, p.tema || 'Peça'),
      h('div', {class: 'ct-tags'}, p.pilar ? h('span', {}, p.pilar) : null, p.publico ? h('span', {}, p.publico) : null),
      blocoPorque(p),
      p.texto || p.legenda ? h('details', {class: 'ct-txt'}, h('summary', {}, ehEmail(p) ? 'Ver assunto e resumo' : 'Ver texto e legenda'),
        p.texto ? [h('div', {class: 'lbl'}, ehEmail(p) ? 'Assunto / conteúdo' : /roteiro/i.test(p.texto) ? 'Roteiro' : 'Texto da arte'), h('pre', {}, p.texto)] : null,
        p.legenda ? [h('div', {class: 'lbl'}, ehEmail(p) ? 'Resumo' : 'Legenda'), h('pre', {}, p.legenda + (p.hashtags ? '\n\n' + p.hashtags : ''))] : null) : null,
      ['enviado', 'ajuste'].includes(p.status) ? h('button', {class: 'btn pri ct-ap', onclick: () => { aba = 'aprovar'; scrollTo(0, 0); desenhar(); }}, ic('check-check'), 'Aprovar ou pedir ajuste') : null);
  };
  return [h('section', {class: 'intro'}, h('h1', {}, 'Conteúdo do ciclo'), h('p', {}, `${redes} publicações nas redes e ${mails} envios de e-mail, semana a semana. Cada peça mostra por que existe dentro da estratégia.`)),
    Object.entries(semanas).map(([s, ps]) => [h('div', {class: 'sem'}, `${s} · ${fmt(ps[0].data)} a ${fmt(ps[ps.length - 1].data)}`), h('div', {class: 'ct-grade'}, ps.map(card))])];
}
function verNews(html, titulo) {
  const m = h('div', {class: 'zoom news-m', onclick: (e) => e.target === m && m.remove()},
    h('div', {class: 'news-c'}, h('div', {class: 'news-t'}, h('b', {}, titulo), h('button', {class: 'btn', onclick: () => m.remove()}, 'Fechar')),
      h('iframe', {title: titulo, sandbox: '', srcdoc: html.replace(/\{\{\s*contact\.FIRSTNAME[^}]*\}\}/g, 'Ana').replace(/\{\{\s*unsubscribe\s*\}\}/g, '#')})));
  document.body.append(m);
}
function telaEmail(P) {
  const M = (P.estrategia || EST() || {}).email;
  if (!M) return h('div', {class: 'peca vazio'}, h('h3', {}, 'Estratégia de e-mail em preparação'));
  const news = M.news || {};
  const sec = (t, sub, ...c) => h('section', {class: 'jn-sec'}, h('h2', {}, t), sub ? h('p', {class: 'jn-sub'}, sub) : null, ...c);
  const envios = (P.calendario || []).filter(ehEmail).sort((a, b) => (a.data < b.data ? -1 : 1));
  return [
    h('section', {class: 'intro'}, h('h1', {}, 'E-mail e régua de comunicação'), h('p', {}, M.resumo || '')),
    (M.versoes || []).length ? sec('News mensal: uma edição, três versões', 'O conteúdo base é o mesmo; muda o idioma e um bloco que fala direto com cada público.',
      h('div', {class: 'em-vers'}, M.versoes.map((v) => h('div', {}, h('small', {}, v.publico), h('b', {}, v.assunto), h('p', {}, 'Bloco exclusivo: ' + v.bloco),
        v.preview && news[v.preview] ? h('button', {class: 'btn', onclick: () => verNews(news[v.preview], v.assunto)}, ic('eye'), 'Ver a News') : null)))) : null,
    (M.segmentos || []).length ? sec('Para quem vai cada e-mail', null, h('div', {class: 'em-seg'}, M.segmentos.map((x) => h('div', {},
      h('span', {class: 'em-cod'}, x.cod), h('div', {}, h('b', {}, x.nome), h('small', {}, x.idioma), h('p', {}, x.mensagem), h('p', {class: 'cta'}, 'Botão principal: ' + x.cta)))))) : null,
    (M.fluxo || []).length ? sec('Régua: cada clique decide o próximo e-mail', M.porque_clique || null,
      h('ol', {class: 'em-fluxo'}, M.fluxo.map((x) => h('li', {},
        h('div', {class: 'em-d'}, h('b', {}, x.data)),
        h('div', {class: 'em-c'}, h('b', {}, x.titulo), h('small', {}, x.quem),
          (x.sim || []).length || (x.nao || []).length ? h('div', {class: 'em-ram'},
            (x.sim || []).length ? h('div', {class: 'sim'}, h('span', {}, ic('check'), 'Se clicou'), x.sim.map((t) => h('p', {}, t))) : null,
            (x.nao || []).length ? h('div', {class: 'nao'}, h('span', {}, ic('clock'), 'Se não clicou'), x.nao.map((t) => h('p', {}, t))) : null) : null))))) : null,
    (M.temperatura || []).length ? sec('Temperatura do contato', 'Atualiza sozinha conforme a pessoa interage. Quem esquenta vai direto para o comercial.',
      h('div', {class: 'em-temp'}, M.temperatura.map((x) => h('div', {class: 't-' + String(x.nivel).toLowerCase()}, h('b', {}, x.nivel), h('p', {}, x.regra), h('small', {}, x.acao))))) : null,
    envios.length ? sec('Agenda de envios', null, h('div', {class: 'peca lista-cal'}, envios.map((p) => h('div', {class: 'lc'}, h('span', {class: 'num lc-d'}, `${fmt(p.data)} ${diaSem(p.data)}`),
      h('span', {class: 'lc-t'}, p.tema || 'E-mail', h('small', {}, p.publico || '')), h('span', {class: 'badge ' + (ST_PORTAL[p.status]?.[0] || '')}, ST_PORTAL[p.status]?.[1] || p.status))))) : null];
}

function alerta(t, tipo) {
  document.querySelectorAll('.toast').forEach((x) => x.remove());
  const el = h('div', {class: 'toast' + (tipo ? ' ' + tipo : ''), role: 'status'}, tipo === 'ok' ? ic('circle-check') : null, h('span', {}, t));
  document.body.append(el); setTimeout(() => el.remove(), 4500);
}

document.body.append(h('p', {class: 'carregando'}, h('i', {class: 'gira'}), ' Carregando as peças…'));
carregar().then((d) => { dados = d; if (!d.avulso && !d.posts.some((p) => p.status === 'enviado' || p.status === 'ajuste')) aba = 'jornada'; desenhar(); }).catch((e) => {
  document.body.replaceChildren(h('main', {}, h('div', {class: 'peca vazio'}, h('img', {src: 'assets/logo.png', alt: 'Mzen', style: 'height:24px'}), h('h3', {}, 'Link indisponível'), h('p', {style: 'color:var(--mut)'}, e.message))));
});
