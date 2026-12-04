// Página de aprovação do calendário pelo cliente (sem login, pelo link com token)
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
const fmt = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);
const diaSem = (d) => ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][new Date(d + 'T12:00:00Z').getUTCDay()];
const decisoes = {};
let dados;

async function carregar() {
  if (DEMO) {
    const cal = await fetch('demo/calendario.json').then((r) => r.json());
    const cli = q.get('cliente') || 'TAURI';
    return {cliente: cli === 'TAURI' ? 'Tauri Cargo' : cli, posts: cal.filter((p) => p.cliente === cli).map((p) => ({...p, status: 'enviado'}))};
  }
  const r = await fetch('/api/aprovar?t=' + encodeURIComponent(TOKEN || ''));
  const j = await r.json();
  if (!r.ok) throw new Error(j.erro || 'Link inválido.');
  return j;
}

function desenhar() {
  const posts = dados.posts;
  const st = (p) => decisoes[p.id]?.decisao || p.status;
  const feitos = posts.filter((p) => ['aprovado', 'ajuste'].includes(st(p))).length;
  const nome = h('input', {placeholder: 'Seu nome', value: localStorage.getItem('mzen-nome') || '', oninput: (e) => { try { localStorage.setItem('mzen-nome', e.target.value); } catch {} }});
  const semanas = {};
  for (const p of posts) (semanas[p.semana || 'Programação'] ||= []).push(p);
  document.body.replaceChildren(
    h('header', {class: 'ap-hero'}, h('div', {class: 'in'}, h('img', {src: 'assets/logo.png', alt: 'Mzen'}),
      h('h1', {}, `Calendário de conteúdo · ${dados.cliente}`),
      h('div', {}, posts.length ? `${posts.length} ${posts.length === 1 ? 'peça' : 'peças'} para aprovar. Toque em Aprovar ou peça um ajuste em cada uma e, no fim, clique em Enviar respostas.` : 'Nenhuma peça esperando a sua aprovação agora.'),
      dados.horas ? h('div', {style: 'margin-top:8px;font-size:13px;opacity:.85'}, `Peças sem resposta em ${dados.horas}h úteis seguem como aprovadas, conforme o contrato.`) : null)),
    h('main', {class: 'ap-main'},
      !posts.length ? null : h('div', {class: 'ap-barra'}, h('div', {class: 'prog'}, h('div', {style: 'font-size:13px;margin-bottom:6px'}, h('b', {}, `${feitos} de ${posts.length}`), ' respondidas'),
        h('div', {class: 'trilho'}, h('b', {style: `width:${posts.length ? 100 * feitos / posts.length : 0}%`}))), nome,
        h('button', {class: 'btn sec', onclick: () => { posts.forEach((p) => { if (!decisoes[p.id] && p.status !== 'ajuste') decisoes[p.id] = {id: p.id, decisao: 'aprovado'}; }); desenhar(); }}, 'Aprovar todas')),
      posts.length ? null : h('div', {class: 'ap-post', style: 'text-align:center'}, h('h3', {}, 'Tudo em dia por aqui ✨'), h('p', {class: 'muted'}, 'Quando a Mzen enviar novas peças, elas aparecem neste mesmo link.')),
      Object.entries(semanas).map(([s, lista]) => [h('h4', {style: 'color:var(--muted);text-transform:uppercase;letter-spacing:.06em;font-size:13px;margin:22px 4px 10px'}, s),
        lista.map((p) => {
          const d = decisoes[p.id];
          const coment = h('textarea', {placeholder: 'O que você gostaria de mudar?'}, d?.comentario || (p.status === 'ajuste' ? p.comentario_cliente || '' : ''));
          return h('article', {class: 'ap-post ' + st(p)},
            h('div', {style: 'display:flex;justify-content:space-between;gap:8px;align-items:center'}, h('b', {}, `${fmt(p.data)} · ${diaSem(p.data)}`),
              h('span', {class: 'tag ' + (st(p) === 'aprovado' ? 'ok' : st(p) === 'ajuste' ? 'warn' : '')}, st(p) === 'aprovado' ? 'Aprovado' : st(p) === 'ajuste' ? 'Ajuste pedido' : 'Aguardando você')),
            h('h3', {}, p.tema || 'Peça'), h('div', {class: 'muted'}, [p.formato, p.pilar].filter(Boolean).join(' · ')),
            p.link_peca ? h('a', {class: 'btn sec ap-ver', href: p.link_peca, target: '_blank', rel: 'noopener'}, '👀 Ver a peça') : null,
            p.texto ? [h('div', {class: 'lbl'}, /roteiro/i.test(p.texto) ? 'Roteiro' : 'Texto da arte'), h('pre', {}, p.texto)] : null,
            p.legenda ? [h('div', {class: 'lbl'}, 'Legenda'), h('pre', {}, p.legenda + (p.hashtags ? '\n\n' + p.hashtags : ''))] : null,
            st(p) === 'ajuste' || d?.abrir ? [h('div', {class: 'lbl'}, 'Pedido de ajuste'), coment] : null,
            h('div', {class: 'ap-acoes'},
              h('button', {class: 'btn ok', onclick: () => { decisoes[p.id] = {id: p.id, decisao: 'aprovado'}; desenhar(); }}, '✓ Aprovar'),
              st(p) === 'ajuste' || d?.abrir
                ? h('button', {class: 'btn warn', onclick: () => { decisoes[p.id] = {id: p.id, decisao: 'ajuste', comentario: coment.value}; desenhar(); }}, 'Salvar pedido de ajuste')
                : h('button', {class: 'btn warn', onclick: () => { decisoes[p.id] = {id: p.id, decisao: 'ajuste', abrir: true}; desenhar(); }}, '✎ Pedir ajuste')));
        })])),
    ...(posts.length ? [h('div', {class: 'ap-fim'}, h('button', {class: 'btn', disabled: !Object.keys(decisoes).length, onclick: enviar}, `Enviar respostas (${Object.keys(decisoes).length})`))] : []));
}

async function enviar(e) {
  const lista = Object.values(decisoes).filter((d) => d.decisao === 'aprovado' || (d.decisao === 'ajuste' && d.comentario));
  const semTexto = Object.values(decisoes).filter((d) => d.decisao === 'ajuste' && !d.comentario).length;
  if (semTexto) return alerta(`Escreva o pedido de ajuste e clique em "Salvar pedido de ajuste" (${semTexto} pendente).`);
  e.target.disabled = true;
  if (DEMO) { alerta('Demonstração: respostas não enviadas.'); e.target.disabled = false; return; }
  const r = await fetch('/api/aprovar', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({t: TOKEN, nome: document.querySelector('.ap-barra input').value || 'Cliente', decisoes: lista})});
  if (!r.ok) { alerta('Não foi possível enviar. Tente de novo.'); e.target.disabled = false; return; }
  for (const d of lista) { const p = dados.posts.find((x) => x.id === d.id); if (p) { p.status = d.decisao; p.comentario_cliente = d.comentario; } delete decisoes[d.id]; }
  desenhar(); alerta('Obrigado! A equipe da Mzen recebeu as suas respostas.');
}
function alerta(t) { const el = h('div', {class: 'toast'}, t); document.body.append(el); setTimeout(() => el.remove(), 4000); }

carregar().then((d) => { dados = d; desenhar(); }).catch((e) => {
  document.body.replaceChildren(h('div', {class: 'login'}, h('div', {class: 'caixa'}, h('img', {src: 'assets/logo.png', alt: 'Mzen'}), h('h2', {}, 'Link indisponível'), h('p', {class: 'muted'}, e.message))));
});
