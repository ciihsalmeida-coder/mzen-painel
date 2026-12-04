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
let dados;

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
    h('main', {},
      h('section', {class: 'intro'},
        h('h1', {}, posts.length ? `${posts.length} ${posts.length === 1 ? 'peça' : 'peças'} para aprovar` : 'Nenhuma peça esperando a sua aprovação'),
        h('p', {}, posts.length ? 'Veja cada arte, toque em Aprovar ou em Pedir ajuste e, no fim, envie as respostas.' : 'Quando a Mzen enviar novas peças, elas aparecem neste mesmo link.'),
        dados.horas && posts.length ? h('div', {class: 'regra'}, ic('clock'), `Peças sem resposta em ${dados.horas}h úteis seguem como aprovadas, conforme o contrato.`) : null,
        posts.length ? h('div', {class: 'linha-acoes'}, nome,
          h('button', {class: 'btn', onclick: () => { posts.forEach((p) => { if (!decisoes[p.id] && p.status !== 'ajuste') decisoes[p.id] = {id: p.id, decisao: 'aprovado'}; }); desenhar(); }}, ic('check-check'), 'Aprovar todas')) : null),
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
                h('button', {class: 'btn ok' + (s2 === 'aprovado' ? ' on' : ''), onclick: () => { decisoes[p.id] = {id: p.id, decisao: 'aprovado'}; desenhar(); }}, ic('check'), s2 === 'aprovado' ? 'Aprovada' : 'Aprovar'),
                abrirAjuste
                  ? h('button', {class: 'btn warn on', onclick: () => { decisoes[p.id] = {id: p.id, decisao: 'ajuste', comentario: coment.value}; desenhar(); }}, ic('save'), 'Salvar pedido de ajuste')
                  : h('button', {class: 'btn warn', onclick: () => { decisoes[p.id] = {id: p.id, decisao: 'ajuste', abrir: true}; desenhar(); }}, ic('pencil'), 'Pedir ajuste'))));
        })]),
      posts.length ? null : h('div', {class: 'peca vazio'}, ic('circle-check'), h('h3', {}, 'Tudo em dia por aqui'))),
    ...(posts.length ? [h('div', {class: 'fim'}, h('div', {class: 'in'},
      h('span', {class: 'txt num'}, nDec ? `${nDec} ${nDec === 1 ? 'resposta pronta' : 'respostas prontas'} para enviar` : 'Responda as peças e envie no fim.'),
      h('button', {class: 'btn pri', disabled: !nDec, onclick: enviar}, ic('send'), `Enviar respostas (${nDec})`)))] : []));
  icones();
  scrollTo(0, y);
}

async function enviar(e) {
  const lista = Object.values(decisoes).filter((d) => d.decisao === 'aprovado' || (d.decisao === 'ajuste' && d.comentario));
  const semTexto = Object.values(decisoes).filter((d) => d.decisao === 'ajuste' && !d.comentario).length;
  if (semTexto) return alerta(`Escreva o pedido de ajuste e toque em "Salvar pedido de ajuste" (${semTexto} pendente).`);
  e.currentTarget.disabled = true;
  if (DEMO) { alerta('Demonstração: respostas não enviadas.'); e.currentTarget.disabled = false; return; }
  const r = await fetch('/api/aprovar', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({t: TOKEN, nome: document.querySelector('.linha-acoes input')?.value || 'Cliente', decisoes: lista})});
  if (!r.ok) { alerta('Não foi possível enviar. Tente de novo.'); desenhar(); return; }
  for (const d of lista) { const p = dados.posts.find((x) => x.id === d.id); if (p) { p.status = d.decisao; p.comentario_cliente = d.comentario; } delete decisoes[d.id]; }
  desenhar(); alerta('Obrigado! A equipe da Mzen recebeu as suas respostas.');
}
function alerta(t) { const el = h('div', {class: 'toast'}, t); document.body.append(el); setTimeout(() => el.remove(), 4000); }

document.body.append(h('p', {class: 'carregando'}, 'Carregando as peças…'));
carregar().then((d) => { dados = d; desenhar(); }).catch((e) => {
  document.body.replaceChildren(h('main', {}, h('div', {class: 'peca vazio'}, h('img', {src: 'assets/logo.png', alt: 'Mzen', style: 'height:24px'}), h('h3', {}, 'Link indisponível'), h('p', {style: 'color:var(--mut)'}, e.message))));
});
