// Página de aprovação do calendário pelo cliente (sem login, pelo link com token)
import {icone} from './icones.js';
const q = new URLSearchParams(location.search);
const DEMO = q.has('demo'), TOKEN = q.get('t');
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
const ABAS = [['aprovar', 'Para aprovar', 'check-check'], ['calendario', 'Calendário', 'calendar'], ['resultados', 'Resultados', 'chart'], ['relatorio', 'Relatório', 'file-text']];
const nav = (pend) => h('nav', {class: 'abas'}, h('div', {class: 'in'}, ABAS.map(([v, t, i]) => h('button', {class: v === aba ? 'on' : null, onclick: () => { aba = v; scrollTo(0, 0); desenhar(); }}, ic(i), h('span', {}, t), v === 'aprovar' && pend ? h('b', {class: 'num'}, pend) : null))));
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

function desenhar() {
  if (aba !== 'aprovar') return desenharPortal();
  const posts = dados.posts;
  const st = (p) => decisoes[p.id]?.decisao || p.status;
  const feitos = posts.filter((p) => ['aprovado', 'ajuste'].includes(st(p))).length;
  const nDec = Object.keys(decisoes).length;
  const nome = h('input', {placeholder: 'Seu nome', value: localStorage.getItem('mzen-nome') || '', style: 'max-width:220px', oninput: (e) => { try { localStorage.setItem('mzen-nome', e.target.value); } catch {} }});
  const semanas = {};
  for (const p of posts) (semanas[p.semana || 'Programação'] ||= []).push(p);
  const y = scrollY;
  document.body.replaceChildren(
    h('header', {class: 'ap-top'}, h('div', {class: 'in'}, h('img', {src: 'assets/logo.png', alt: 'Mzen'}),
      h('span', {class: 'cli'}, dados.cliente), posts.length ? h('span', {class: 'cont num'}, `${feitos}/${posts.length} respondidas`) : null),
      h('div', {class: 'trilho'}, h('b', {style: `width:${posts.length ? 100 * feitos / posts.length : 0}%`}))),
    nav(posts.filter((p) => !['aprovado', 'ajuste'].includes(st(p))).length),
    h('main', {},
      h('section', {class: 'intro'},
        h('h1', {}, posts.length ? `${posts.length} ${posts.length === 1 ? 'peça' : 'peças'} para aprovar` : 'Nenhuma peça esperando a sua aprovação'),
        h('p', {}, posts.length ? 'Veja cada arte e toque em Aprovar ou em Pedir ajuste. Cada resposta chega na hora para a equipe da Mzen.' : 'Quando a Mzen enviar novas peças, elas aparecem neste mesmo link.'),
        dados.horas && posts.length ? h('div', {class: 'regra'}, ic('clock'), `Peças sem resposta em ${dados.horas}h úteis seguem como aprovadas, conforme o contrato.`) : null,
        posts.length ? h('div', {class: 'linha-acoes'}, nome,
          h('button', {class: 'btn', onclick: () => { posts.forEach((p) => { if (!['aprovado', 'ajuste'].includes(st(p))) decidir({id: p.id, decisao: 'aprovado'}); }); }}, ic('check-check'), 'Aprovar todas')) : null),
      Object.entries(semanas).map(([s, lista]) => [h('div', {class: 'sem'}, s),
        lista.map((p) => {
          const d = decisoes[p.id];
          const s2 = st(p);
          const coment = h('textarea', {placeholder: 'O que você gostaria de mudar?'}, d?.comentario || (p.status === 'ajuste' ? p.comentario_cliente || '' : ''));
          const abrirAjuste = s2 === 'ajuste' || d?.abrir;
          return h('article', {class: 'peca ' + s2},
            h('div', {class: 'p-cab'}, h('span', {class: 'd num'}, ic('calendar'), `${fmt(p.data)} · ${diaSem(p.data)}`),
              h('span', {class: 'badge ' + (s2 === 'aprovado' ? 'ok' : s2 === 'ajuste' ? 'warn' : '')}, s2 === 'aprovado' ? 'Aprovada' : s2 === 'ajuste' ? 'Ajuste pedido' : 'Aguardando você')),
            blocoMidia(p),
            h('div', {class: 'p-corpo'},
              h('h3', {}, p.tema || 'Peça'), h('div', {class: 'p-meta'}, [p.formato, p.pilar].filter(Boolean).join(' · ')),
              p.texto ? [h('div', {class: 'lbl'}, /roteiro/i.test(p.texto) ? 'Roteiro' : 'Texto da arte'), h('pre', {}, p.texto)] : null,
              p.legenda ? [h('div', {class: 'lbl'}, 'Legenda'), h('pre', {}, p.legenda + (p.hashtags ? '\n\n' + p.hashtags : ''))] : null,
              abrirAjuste ? [h('div', {class: 'lbl'}, 'Pedido de ajuste'), coment] : null,
              h('div', {class: 'p-acoes'},
                h('button', {class: 'btn ok' + (s2 === 'aprovado' ? ' on' : ''), onclick: () => decidir({id: p.id, decisao: 'aprovado'})}, ic('check'), s2 === 'aprovado' ? 'Aprovada' : 'Aprovar'),
                abrirAjuste
                  ? h('button', {class: 'btn warn on', onclick: () => { if (!coment.value.trim()) { coment.focus(); return alerta('Escreva o que você gostaria de mudar.'); } decidir({id: p.id, decisao: 'ajuste', comentario: coment.value.trim()}); }},
                      ic('send'), s2 === 'ajuste' && p.comentario_cliente && !enviando.has(p.id) ? 'Atualizar pedido de ajuste' : 'Enviar pedido de ajuste')
                  : h('button', {class: 'btn warn', onclick: () => { decisoes[p.id] = {id: p.id, decisao: 'ajuste', abrir: true}; desenhar(); }}, ic('pencil'), 'Pedir ajuste')),
              enviando.has(p.id) ? h('div', {class: 'salvo'}, 'Enviando…') : salvas.has(p.id) ? h('div', {class: 'salvo ok'}, ic('circle-check'), s2 === 'ajuste' ? 'Pedido de ajuste enviado para a Mzen.' : 'Aprovação enviada para a Mzen.') : null));
        })]),
      posts.length ? null : h('div', {class: 'peca vazio'}, ic('circle-check'), h('h3', {}, 'Tudo em dia por aqui'))),
    ...(posts.length ? [h('div', {class: 'fim'}, h('div', {class: 'in'},
      h('span', {class: 'txt num'}, enviando.size ? 'Enviando suas respostas…' : `${feitos} de ${posts.length} respondidas · tudo que você responde já chega para a Mzen`),
      feitos === posts.length ? h('span', {class: 'badge ok'}, 'Tudo respondido') : null))] : []));
  icones();
  scrollTo(0, y);
}

// Cada resposta é enviada na hora (as que acontecem em sequência vão juntas, para não chegar um e-mail por peça)
const enviando = new Set(), salvas = new Set();
let filaTimer = null;
function decidir(d) {
  decisoes[d.id] = d; enviando.add(d.id); desenhar();
  clearTimeout(filaTimer); filaTimer = setTimeout(enviarFila, 1200);
}
async function enviarFila() {
  const lista = [...enviando].map((id) => decisoes[id]).filter((d) => d && (d.decisao === 'aprovado' || d.comentario));
  if (!lista.length) { enviando.clear(); return desenhar(); }
  try {
    if (!DEMO) {
      const r = await fetch('/api/aprovar', {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({t: TOKEN, nome: document.querySelector('.linha-acoes input')?.value || 'Cliente', decisoes: lista})});
      if (!r.ok) throw new Error();
    }
    for (const d of lista) { const p = dados.posts.find((x) => x.id === d.id); if (p) { p.status = d.decisao; p.comentario_cliente = d.comentario || null; } delete decisoes[d.id]; enviando.delete(d.id); salvas.add(d.id); }
    desenhar(); alerta(lista.length > 1 ? 'Respostas enviadas. Obrigado!' : lista[0].decisao === 'ajuste' ? 'Pedido de ajuste enviado. A equipe da Mzen já recebeu.' : 'Aprovado. Obrigado!');
  } catch {
    for (const d of lista) enviando.delete(d.id);
    desenhar(); alerta('Não foi possível enviar. Verifique a internet e toque de novo.');
  }
}
// ---------- Portal: calendário, resultados e relatório ----------
const ST_PORTAL = {rascunho: ['', 'Em preparação'], enviado: ['', 'Aguardando você'], aprovado: ['ok', 'Aprovada'], ajuste: ['warn', 'Em ajuste']};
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
    add(h('p', {class: 'carregando'}, 'Carregando…'));
    try {
      portalDados = DEMO ? {calendario: dados.posts.map((p, i) => ({...p, status: ['rascunho', 'enviado', 'aprovado', 'ajuste'][i % 4]})), metricas: [], posts: [], relatorios: []}
        : await fetch('/api/aprovar?parte=portal&t=' + encodeURIComponent(TOKEN)).then((r) => r.json());
    } catch { portalDados = {calendario: [], metricas: [], posts: [], relatorios: []}; }
    return desenharPortal();
  }
  const P = portalDados;
  if (aba === 'calendario') {
    const porMes = {};
    for (const p of P.calendario || []) (porMes[p.data.slice(0, 7)] ||= []).push(p);
    add(h('section', {class: 'intro'}, h('h1', {}, 'Calendário de conteúdo'), h('p', {}, 'Tudo que está programado para este mês e o próximo, e em que pé cada peça está.')),
      Object.keys(porMes).length ? Object.entries(porMes).map(([m, ps]) => [h('div', {class: 'sem'}, `${MESES[+m.slice(5, 7) - 1]} de ${m.slice(0, 4)} · ${ps.length} peças`),
        h('div', {class: 'peca lista-cal'}, ps.map((p) => h('div', {class: 'lc'}, h('span', {class: 'num lc-d'}, `${fmt(p.data)} ${diaSem(p.data)}`),
          h('span', {class: 'lc-t'}, p.tema || 'Peça', h('small', {}, p.formato || '')), h('span', {class: 'badge ' + (ST_PORTAL[p.status]?.[0] || '')}, ST_PORTAL[p.status]?.[1] || p.status))))])
        : h('div', {class: 'peca vazio'}, ic('calendar'), h('h3', {}, 'Calendário ainda não publicado'), h('p', {style: 'color:var(--mut)'}, 'Assim que a Mzen montar a programação, ela aparece aqui.')));
    return;
  }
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
    }) : h('div', {class: 'peca vazio'}, ic('chart'), h('h3', {}, 'Resultados em breve'), h('p', {style: 'color:var(--mut)'}, 'Os números aparecem assim que a conta estiver conectada.')),
    (P.posts || []).length ? [h('div', {class: 'sem'}, 'Posts dos últimos 30 dias'), h('div', {class: 'peca lista-cal'}, P.posts.map((x) => h('a', {class: 'lc', href: x.link || '#', target: '_blank', rel: 'noopener'},
      h('span', {class: 'num lc-d'}, fmt(String(x.data).slice(0, 10))), h('span', {class: 'lc-t'}, x.legenda || x.tipo || 'Post', h('small', {}, x.tipo || '')),
      h('span', {class: 'num lc-n'}, ic('heart'), num(x.curtidas), ' ', ic('message-square'), num(x.comentarios)))))] : null);
}

function alerta(t) { const el = h('div', {class: 'toast'}, t); document.body.append(el); setTimeout(() => el.remove(), 4000); }

document.body.append(h('p', {class: 'carregando'}, 'Carregando as peças…'));
carregar().then((d) => { dados = d; desenhar(); }).catch((e) => {
  document.body.replaceChildren(h('main', {}, h('div', {class: 'peca vazio'}, h('img', {src: 'assets/logo.png', alt: 'Mzen', style: 'height:24px'}), h('h3', {}, 'Link indisponível'), h('p', {style: 'color:var(--mut)'}, e.message))));
});
