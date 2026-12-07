// Página do presidente: lê o artigo, envia fotos e referências, aprova ou pede ajuste (sem login, pelo link com token)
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
const api = async (corpo) => {
  if (DEMO) { await new Promise((r) => setTimeout(r, 500)); return {ok: true}; }
  const r = await fetch('/api/aprovar', {method: 'POST', headers: {'Content-Type': 'application/json', 'x-link-card': '1'}, body: JSON.stringify({k: K, ...corpo})});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || 'Não foi possível enviar. Verifique a internet e tente de novo.');
  return j;
};
const aviso = (onde, tipo, texto) => { onde.querySelector('.msg')?.remove(); onde.append(h('div', {class: 'msg ' + tipo}, texto)); };

// Foto do celular: reduz para no máximo 2000 px antes de enviar
function reduzir(arq) {
  return new Promise((ok, erro) => {
    const img = new Image(); const url = URL.createObjectURL(arq);
    img.onload = () => { const m = Math.min(1, 2000 / Math.max(img.width, img.height)); const c = document.createElement('canvas');
      c.width = Math.round(img.width * m); c.height = Math.round(img.height * m); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.86).split(',')[1]); };
    img.onerror = () => erro(new Error('Não consegui abrir essa imagem.')); img.src = url;
  });
}

async function iniciar() {
  let d;
  if (DEMO) d = {pessoa: 'Flávio Demetrio da Silva', cliente: 'FEADUANEIROS', titulo: 'LinkedIn · Artigo 4 · Política Nacional de Minerais Críticos e Estratégicos', texto: 'Texto do artigo...\n\nSegundo parágrafo.', anexos: [], historico: []};
  else { const r = await fetch('/api/aprovar?k=' + encodeURIComponent(K || '')); d = await r.json(); if (!r.ok) throw new Error(d.erro || 'Link inválido.'); }
  const primeiro = d.pessoa.split(' ')[0];
  const fotosEnviadas = h('div', {class: 'fotos-l'});
  const caixaFotos = h('div', {class: 'caixa'}, h('h2', {}, ic('image'), 'Fotos'), h('p', {class: 'sub'}, 'Envie fotos suas ou do tema para usarmos no artigo. Pode mandar várias.'),
    h('input', {type: 'file', accept: 'image/*', multiple: true, onchange: async (e) => {
      const arqs = [...e.target.files]; e.target.value = '';
      for (const a of arqs) {
        aviso(caixaFotos, 'ok', `Enviando ${a.name}…`);
        try { await api({acao: 'foto', nome: a.name.replace(/\.\w+$/, '.jpg'), tipo: 'image/jpeg', base64: await reduzir(a)}); fotosEnviadas.append(h('span', {}, '✓ ' + a.name)); aviso(caixaFotos, 'ok', 'Foto recebida pela equipe da Mzen.'); }
        catch (err) { aviso(caixaFotos, 'erro', err.message); }
      }
    }}), fotosEnviadas);
  const refs = h('textarea', {placeholder: 'Links, dados, nomes de leis, publicações ou qualquer referência que devemos usar'});
  const caixaRefs = h('div', {class: 'caixa'}, h('h2', {}, ic('link'), 'Referências'), refs,
    h('button', {class: 'btn', style: 'margin-top:8px', onclick: async (e) => { const bt = e.currentTarget; if (!refs.value.trim()) return refs.focus(); bt.disabled = true;
      try { await api({acao: 'referencias', texto: refs.value}); refs.value = ''; aviso(caixaRefs, 'ok', 'Referências enviadas. Obrigado!'); } catch (err) { aviso(caixaRefs, 'erro', err.message); } bt.disabled = false; }}, ic('send'), 'Enviar referências'));
  const ajuste = h('textarea', {placeholder: 'O que gostaria de mudar no texto? Pode colar o trecho e escrever como prefere.'});
  const caixaDecisao = h('div', {class: 'caixa'}, h('h2', {}, ic('check-check'), 'Sua aprovação'),
    h('p', {class: 'sub'}, 'Se quiser mudar algo, escreva abaixo e toque em "Pedir ajuste". Se estiver tudo certo, toque em "Aprovar".'), ajuste,
    h('div', {class: 'acoes'},
      h('button', {class: 'btn warn', onclick: async (e) => { if (!ajuste.value.trim()) { ajuste.focus(); return aviso(caixaDecisao, 'erro', 'Escreva o ajuste que gostaria.'); }
        const bt = e.currentTarget; bt.disabled = true; try { await api({acao: 'ajuste', texto: ajuste.value}); aviso(caixaDecisao, 'ok', 'Pedido de ajuste enviado. A equipe da Mzen já recebeu e volta com a nova versão.'); ajuste.value = ''; } catch (err) { aviso(caixaDecisao, 'erro', err.message); } bt.disabled = false; }}, ic('pencil'), 'Pedir ajuste'),
      h('button', {class: 'btn ok', onclick: async (e) => { const bt = e.currentTarget; bt.disabled = true;
        try { await api({acao: 'aprovado', texto: ajuste.value}); aviso(caixaDecisao, 'ok', 'Artigo aprovado. Obrigado! A equipe da Mzen já foi avisada.'); } catch (err) { aviso(caixaDecisao, 'erro', err.message); bt.disabled = false; } }}, ic('check'), 'Aprovar o artigo')));
  document.body.replaceChildren(
    h('div', {class: 'top'}, h('img', {src: 'assets/logo.png', alt: 'Mzen'}), h('span', {class: 'quem'}, d.pessoa)),
    h('div', {class: 'wrap'},
      h('h1', {}, d.titulo), h('p', {class: 'sub'}, `Olá, ${primeiro}! Este é o artigo preparado para você. Leia, envie fotos e referências se quiser, e aprove ou peça ajuste.`),
      h('div', {class: 'caixa'}, h('h2', {}, ic('file-text'), 'Texto'), h('div', {class: 'texto'}, d.texto || 'O texto ainda não foi colocado no card. Avise a Mzen.'),
        d.anexos.filter((a) => a.tipo === 'imagem').length ? h('div', {class: 'galeria'}, d.anexos.filter((a) => a.tipo === 'imagem').map((a) => {
          const src = `/api/aprovar?k=${encodeURIComponent(K)}&a=${a.id}`; return h('img', {src, alt: a.nome, loading: 'lazy', onclick: () => { const z = h('div', {class: 'zoom', onclick: () => z.remove()}, h('img', {src})); document.body.append(z); }}); })) : null),
      caixaFotos, caixaRefs, caixaDecisao,
      d.historico.length ? h('div', {class: 'caixa'}, h('h2', {}, ic('history'), 'O que você já enviou'), d.historico.map((x) => h('div', {class: 'hist'}, new Date(x.data).toLocaleDateString('pt-BR') + ' · ' + x.texto.slice(0, 400)))) : null));
}
document.body.append(h('p', {style: 'text-align:center;color:#94A3B8;padding:40px'}, 'Carregando o artigo…'));
iniciar().catch((e) => document.body.replaceChildren(h('div', {class: 'wrap'}, h('div', {class: 'caixa'}, h('h2', {}, 'Link indisponível'), h('p', {}, e.message)))));
