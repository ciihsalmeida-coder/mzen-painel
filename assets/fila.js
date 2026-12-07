// Fila da Débora (ou do editor): o que está com ela e um botão para dizer que terminou (sem login, pelo link com token)
import {icone} from './icones.js';
const K = new URLSearchParams(location.search).get('k');
const DEMO = new URLSearchParams(location.search).has('demo');
const h = (tag, attrs = {}, ...filhos) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v); }
  for (const f of filhos.flat(Infinity)) if (f != null && f !== false) el.append(f.nodeType ? f : document.createTextNode(String(f)));
  return el;
};
const ic = (n) => icone(n, 16);
let dados;
async function carregar() {
  if (DEMO) return {pessoa: 'Débora', itens: [
    {id: 'a', nome: '07/12 FIRST - Aeroporto de Guarulhos', lista: 'Ajustes e Alteração', clienteAprovou: true, ultimoComentario: 'Faz só a versão do feed em formato story', link: '#'},
    {id: 'b', nome: '07/12 FEADUANEIROS - Dia da Família', lista: 'Demandas', clienteAprovou: false, link: '#'}]};
  const r = await fetch('/api/aprovar?k=' + encodeURIComponent(K || '')); const j = await r.json(); if (!r.ok) throw new Error(j.erro || 'Link inválido.'); return j;
}
async function terminar(it, acao, obs, caixa, bt) {
  bt.disabled = true;
  try {
    if (!DEMO) { const r = await fetch('/api/aprovar', {method: 'POST', headers: {'Content-Type': 'application/json', 'x-link-card': '1'}, body: JSON.stringify({k: K, card: it.id, acao, texto: obs.value})});
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.erro || 'Não foi possível enviar.'); }
    caixa.replaceChildren(h('div', {class: 'msg ok'}, acao === 'aprovado' ? `Pronto! "${it.nome}" foi para Aprovados e a Luana já foi avisada.` : `Pronto! "${it.nome}" foi para a revisão da Cilene, e ela já foi avisada.`));
    setTimeout(() => { dados.itens = dados.itens.filter((x) => x.id !== it.id); desenhar(); }, 2500);
  } catch (e) { caixa.append(h('div', {class: 'msg erro'}, e.message)); bt.disabled = false; }
}
function desenhar() {
  const ajustes = dados.itens.filter((i) => /^ajustes/i.test(i.lista)), novas = dados.itens.filter((i) => !/^ajustes/i.test(i.lista));
  const item = (it) => {
    const obs = h('input', {type: 'text', placeholder: 'Recado (opcional)'});
    const caixa = h('div', {class: 'item'},
      h('div', {class: 'l'}, it.lista, ' ', it.clienteAprovou ? h('span', {class: 'tag ok'}, 'cliente já aprovou') : null),
      h('b', {}, it.nome.replace(/^\s*\d{1,2}\/\d{1,2}\s*/, '')),
      it.ultimoComentario ? h('div', {class: 'hist'}, it.ultimoComentario.replace(/@\w+/g, '').trim()) : null,
      obs,
      h('div', {class: 'acoes'},
        it.clienteAprovou
          ? h('button', {class: 'btn ok', onclick: (e) => terminar(it, 'aprovado', obs, caixa, e.currentTarget)}, ic('check'), 'Terminei: vai para Aprovados')
          : h('button', {class: 'btn pri', onclick: (e) => terminar(it, 'revisao', obs, caixa, e.currentTarget)}, ic('send'), 'Terminei: mandar para a Cilene revisar'),
        it.clienteAprovou ? h('button', {class: 'btn', onclick: (e) => terminar(it, 'revisao', obs, caixa, e.currentTarget)}, 'Prefiro que a Cilene revise antes') : null,
        h('a', {class: 'btn', href: it.link, target: '_blank', rel: 'noopener'}, ic('external-link'), 'Abrir no Trello')));
    return caixa;
  };
  document.body.replaceChildren(
    h('div', {class: 'top'}, h('img', {src: 'assets/logo.png', alt: 'Mzen'}), h('span', {class: 'quem'}, dados.pessoa)),
    h('div', {class: 'wrap'},
      h('h1', {}, `Oi, ${dados.pessoa.split(' ')[0]}!`), h('p', {class: 'sub'}, 'O que está com você agora. Quando terminar uma peça, toque no botão: o card anda sozinho no Trello e quem precisa é avisado.'),
      ajustes.length ? [h('h2', {}, `Ajustes (${ajustes.length})`), ajustes.map(item)] : null,
      novas.length ? [h('h2', {}, `Na fila (${novas.length})`), novas.map(item)] : null,
      dados.itens.length ? null : h('div', {class: 'caixa'}, h('h2', {}, ic('circle-check'), 'Nada pendente com você agora.')),
      h('button', {class: 'btn', style: 'margin-top:10px', onclick: () => iniciar()}, ic('refresh'), 'Atualizar')));
}
async function iniciar() { dados = await carregar(); desenhar(); }
document.body.append(h('p', {style: 'text-align:center;color:#94A3B8;padding:40px'}, 'Carregando…'));
iniciar().catch((e) => document.body.replaceChildren(h('div', {class: 'wrap'}, h('div', {class: 'caixa'}, h('h2', {}, 'Link indisponível'), h('p', {}, e.message)))));
