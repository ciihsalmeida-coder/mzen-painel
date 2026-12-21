// Mzen · app da equipe (gestão, relatórios de clientes e calendários)
import * as L from './logic.js';
import {htmlRelatorio} from './relatorio-email.js';
import {icone as ic, trocarEmojis} from './icones.js';

const DEMO = new URLSearchParams(location.search).has('demo');
const $ = (s, el = document) => el.querySelector(s);
const h = (tag, attrs = {}, ...filhos) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) { if (p.startsWith('--')) el.style.setProperty(p, x); else el.style[p] = x; }
    else if (k === 'html') el.innerHTML = v; // só usado com HTML gerado por nós (SVG e e-mail)
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat(Infinity)) if (f != null && f !== false) el.append(f.nodeType ? f : document.createTextNode(String(f)));
  return el;
};
const cores = {roxo: '#7B2BE9', azul: '#4A78E2', ciano: '#2DB7E0'};
const corPessoa = (p) => cores[p.cor] || cores.azul;
const corStatus = {'Crítico': 'var(--bad)', 'Atenção': 'var(--warn)', 'Em dia': 'var(--ok)'};
const corNivel = {alta: 'var(--bad)', media: 'var(--warn)', baixa: '#B4B1C3'};
const pct = (v) => (v == null ? '—' : v + '%');
function toast(msg) { const t = h('div', {class: 'toast'}, msg); trocarEmojis(t); document.body.append(t); setTimeout(() => t.remove(), 3500); }

// ---------------- dados ----------------
let sb = null, sessao = null;
const estado = {cards: [], acoes: [], itens: [], clientes: [], redes: [], notas: [], calendario: [], recados: [], equipe: [], posts: [], fechamentos: [], checkins: [], envios: [], eu: null, sinc: null, hoje: null,
  g: {contratos: [], fornecedores: [], alocacao: [], despesas: [], parametros: {}, reunioes: [], eventos: [], envios: [], jobs: [], bonus: [], videos: [], lancamentos: []}};

async function carregarSupabase() {
  const {SUPABASE_URL, SUPABASE_ANON_KEY} = await import('/api/config');
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error('Faltam SUPABASE_URL e SUPABASE_ANON_KEY nas variáveis da Vercel.');
  const {createClient} = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}
async function tudo(tabela, consulta = (q) => q) {
  const out = [];
  for (let de = 0; ; de += 1000) {
    const {data, error} = await consulta(sb.from(tabela).select('*')).range(de, de + 999);
    if (error) throw error;
    out.push(...data); if (data.length < 1000) break;
  }
  return out;
}
async function carregarDados() {
  if (DEMO) {
    const j = (n) => fetch(`demo/${n}.json`).then((r) => (r.ok ? r.json() : []));
    const [cards, acoes, itens, clientes, calendario] = await Promise.all(['cards', 'acoes', 'checklist_itens', 'clientes', 'calendario'].map(j));
    Object.assign(estado, {cards, acoes, itens, clientes, calendario, redes: [], notas: [], hoje: '2026-12-02',
      recados: [{id: 1, para: 'todos', de: 'Cilene', texto: 'Luana, prioridade hoje: postar os aprovados da Feaduaneiros e ligar para a First. 💜', criado_em: '2026-12-02T11:00:00Z'}],
      eu: {email: 'demo', nome: new URLSearchParams(location.search).get('demo') || 'Cilene Almeida', papel: 'Gestão'},
      equipe: [{email: 'cilene@mzen.com.br', nome: 'Cilene Almeida', papel: 'Gestão', cor: 'roxo'}, {email: 'luana@mzen.com.br', nome: 'Luana', papel: 'Social media', cor: 'ciano'},
        {email: 'rafael@mzen.com.br', nome: 'Rafael', papel: 'Audiovisual e financeiro', cor: 'azul'}, {email: 'debora@mzen.com.br', nome: 'Débora', papel: 'Design', cor: 'roxo'}],
      sinc: {em: '2026-12-02T20:50:00Z', ok: true, detalhe: 'dados de demonstração'}});
    const g = await j('gestao'); if (g && !Array.isArray(g)) estado.g = {jobs: [], bonus: [], videos: [], ...g};
    estado.posts = await j('posts'); estado.fechamentos = []; estado.checkins = [];
  } else {
    const desde = new Date(Date.now() - 40 * 864e5).toISOString();
    const [cards, acoes, itens, clientes, redes, notas, calendario, sinc, recados, equipe, posts, fechamentos, checkins, envios, agendamentos] = await Promise.all([
      tudo('cards'), tudo('acoes', (q) => q.gte('data', desde)), tudo('checklist_itens'), tudo('clientes'), tudo('social_metricas'),
      tudo('relatorio_notas'), tudo('calendario'), sb.from('sincronizacoes').select('*').order('em', {ascending: false}).limit(1).then((r) => r.data?.[0]),
      tudo('recados', (q) => q.order('criado_em', {ascending: false})).catch(() => []), tudo('equipe').catch(() => []),
      tudo('posts_redes', (q) => q.gte('data', new Date(Date.now() - 62 * 864e5).toISOString())).catch(() => []),
      tudo('fechamentos', (q) => q.gte('data', new Date(Date.now() - 40 * 864e5).toISOString().slice(0, 10))).catch(() => []),
      tudo('checkins', (q) => q.gte('data', new Date(Date.now() - 40 * 864e5).toISOString().slice(0, 10))).catch(() => []),
      tudo('envios').catch(() => []), tudo('agendamentos', (q) => q.gte('quando', new Date(Date.now() - 30 * 864e5).toISOString())).catch(() => [])]);
    const meuEmail = (sessao?.user?.email || '').toLowerCase();
    Object.assign(estado, {cards, acoes, itens, clientes, redes, notas, calendario, sinc, recados, equipe, posts, fechamentos, checkins, envios, agendamentos,
      eu: equipe.find((e) => e.email.toLowerCase() === meuEmail) || {email: meuEmail, nome: meuEmail},
      hoje: new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10)});
    if (souGestaoReal()) {
      const t = (n, q) => tudo(n, q).catch(() => []);
      const [contratos, fornecedores, alocacao, despesas, params, reunioes, eventos, envios, jobs, bonus, videos, precos, lancamentos, extrato, tarefas] = await Promise.all([
        t('contratos'), t('fornecedores'), t('alocacao'), t('despesas_fixas'), t('parametros'), t('reunioes'), t('eventos'), t('envios'), t('jobs'), t('bonus'), t('videos_nota'), t('precos_cliente'), t('lancamentos'), t('extrato_linhas'), t('tarefas')]);
      estado.g = {contratos, fornecedores, alocacao, despesas, reunioes, eventos, envios, jobs, bonus, videos, lancamentos, extrato, tarefas, precos: Object.fromEntries(precos.map((x) => [x.cliente, x.precos_video || {}])), parametros: Object.fromEntries(params.map((p) => [p.chave, p.valor == null ? null : +p.valor]))};
    }
  }
  // o que o Trello diz + o que de fato foi ao ar (Instagram e fechamento da Luana): o painel conta o real
  estado.cp = L.ajustarRealidade(L.comPrazo(estado.cards), {posts: estado.posts || [], fechamentos: estado.fechamentos || [], hoje: estado.hoje});
  // status único de cada peça: todas as telas perguntam aqui
  estado.pecas = L.pecasDoPainel({cards: estado.cp, calendario: estado.calendario || [], agendamentos: estado.agendamentos || [], posts: estado.posts || []});
}
async function chamarApi(caminho, corpo) {
  if (DEMO) throw new Error('No modo demonstração isso fica desligado.');
  const r = await fetch(caminho, {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: `Bearer ${sessao.access_token}`}, body: JSON.stringify(corpo || {})});
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ok === false) throw new Error(j.erro || `Erro ${r.status}`);
  return j;
}
async function salvar(tabela, linhas, conflito) {
  if (DEMO) { toast('Modo demonstração: nada foi salvo.'); return; }
  const {error} = await sb.from(tabela).upsert(linhas, conflito ? {onConflict: conflito} : undefined);
  if (error) throw error;
}
const inicios = () => Object.fromEntries(estado.clientes.filter((c) => c.inicio).map((c) => [c.nome, c.inicio]));
const nomeCliente = (n) => estado.clientes.find((c) => c.nome === n)?.nome_exibicao || n;

// ---------------- gráficos (SVG) ----------------
function barras(series, {altura = 220, cores: cs = [cores.roxo, cores.ciano], rotulos} = {}) {
  const W = 640, H = altura, m = {t: 22, r: 8, b: 26, l: 8};
  const grupos = series.length, chaves = Object.keys(series[0] || {}).filter((k) => k !== 'x');
  const max = Math.max(1, ...series.flatMap((s) => chaves.map((k) => s[k])));
  const gw = (W - m.l - m.r) / grupos, bw = Math.min(34, (gw * 0.7) / chaves.length);
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="gráfico de barras">`;
  for (let i = 0; i <= 3; i++) { const y = m.t + (H - m.t - m.b) * i / 3; svg += `<line x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}" stroke="#EEEAF7"/>`; }
  series.forEach((s, i) => {
    const cx = m.l + gw * i + gw / 2;
    chaves.forEach((k, j) => {
      const v = s[k], hgt = (H - m.t - m.b) * v / max, x = cx - (chaves.length * bw) / 2 + j * bw, y = H - m.b - hgt;
      svg += `<rect x="${x + 2}" y="${y}" width="${bw - 4}" height="${hgt}" rx="4" fill="${cs[j % cs.length]}"><title>${k}: ${v}</title></rect>`;
      svg += `<text x="${x + bw / 2}" y="${y - 5}" text-anchor="middle" style="fill:#3C3950;font-weight:600">${v}</text>`;
    });
    svg += `<text x="${cx}" y="${H - 7}" text-anchor="middle">${(rotulos ? rotulos(s.x) : s.x)}</text>`;
  });
  return h('div', {class: 'barras', html: svg + '</svg>'});
}
function donut(dados) {
  const total = dados.reduce((s, [, n]) => s + n, 0) || 1;
  const pal = [cores.roxo, cores.ciano, cores.azul, '#B48CF5', '#7FD3EC', '#F5A524', '#9AA6F0', '#E5484D'];
  let a = -Math.PI / 2, svg = '<svg viewBox="0 0 120 120" width="140" height="140" role="img" aria-label="formatos entregues">';
  dados.forEach(([, n], i) => {
    const b = a + 2 * Math.PI * n / total, g = b - a > Math.PI ? 1 : 0;
    const p = (r, t) => `${60 + r * Math.cos(t)} ${60 + r * Math.sin(t)}`;
    svg += dados.length === 1 ? `<circle cx="60" cy="60" r="44" fill="none" stroke="${pal[0]}" stroke-width="22"/>`
      : `<path d="M ${p(55, a)} A 55 55 0 ${g} 1 ${p(55, b)} L ${p(33, b)} A 33 33 0 ${g} 0 ${p(33, a)} Z" fill="${pal[i % pal.length]}"/>`;
    a = b;
  });
  svg += `<text x="60" y="58" text-anchor="middle" style="font-size:20px;font-weight:700;fill:#17151F">${total}</text><text x="60" y="74" text-anchor="middle" style="font-size:9px;fill:#6B6880">peças</text></svg>`;
  return h('div', {class: 'donut'}, h('div', {html: svg}),
    h('div', {class: 'legenda'}, dados.map(([f, n], i) => h('span', {}, h('i', {style: {background: pal[i % pal.length]}}), `${f} · `, h('b', {}, n)))));
}

// ---------------- telas ----------------
const MENU = [['#/', 'Visão geral', 'layout-dashboard'], ['#/luana', 'Jornada da Luana', 'gamepad'], ['#/rafael', 'Jornada do Rafael', 'video'], ['#/diario', 'Resumo do dia', 'clipboard-list'], ['#/producao', 'Produção', 'kanban'], ['#/postagens', 'Postagens', 'send'], ['#/linha', 'Linha do tempo', 'gantt'], ['#/conciliacao', 'Conciliação', 'check-check'], ['#/briefing', 'Nova demanda', 'square-pen'], ['#/equipe', 'Equipe', 'users'], ['#/clientes', 'Clientes', 'building'], ['#/calendarios', 'Calendários', 'calendar'],
  ['#/semana', 'Programação da semana', 'calendar-days'], ['#/envios', 'Relatórios e envios', 'send'], ['#/config', 'Configurações', 'settings']];
// "Ver como": a gestão confere o painel com os olhos de cada pessoa. Só esconde telas, nunca abre.
let verComo = null;
try { verComo = JSON.parse(sessionStorage.getItem('verComo') || 'null'); } catch {}
const souGestaoReal = () => (DEMO ? !souLuanaDemo() : /gest/i.test(estado.eu?.papel || ''));
const quemSou = () => (souGestaoReal() && verComo ? verComo : estado.eu || {});
function verComoPessoa(p) {
  if (!souGestaoReal()) return;
  verComo = p || null;
  try { p ? sessionStorage.setItem('verComo', JSON.stringify(p)) : sessionStorage.removeItem('verComo'); sessionStorage.removeItem('viuGeral'); } catch {}
  if (location.hash && location.hash !== '#/') location.hash = '#/'; else rotear();
}
const equipeComAcesso = () => (estado.equipe || []).filter((e) => e.email && e.nome);
const souGestao = () => (verComo && souGestaoReal() ? /gest/i.test(verComo.papel || '') : DEMO ? !souLuanaDemo() : /gest/i.test(estado.eu?.papel || ''));
const souLuanaDemo = () => /luana/i.test(new URLSearchParams(location.search).get('demo') || '');
// Finanças: uma entrada no menu, com abas no topo (como no Conta Azul)
const FIN_ABAS = [['#/saude', 'Visão geral', 'heart'], ['#/caixa', 'Fluxo de caixa', 'chart'], ['#/receber', 'Contas a receber', 'trending-up'], ['#/pagar', 'Contas a pagar', 'trending-down'], ['#/banco', 'Conciliação', 'check-check'], ['#/contabil', 'Contábil', 'file-text']];
const ehFin = (r) => FIN_ABAS.some(([x]) => r.startsWith(x));
const MENU_GESTAO = [['#/saude', 'Finanças', 'wallet'], ['#/caixa', 'Fluxo de caixa', 'trending-up'], ['#/receber', 'Contas a receber', 'arrow-up'], ['#/pagar', 'Contas a pagar', 'arrow-up'], ['#/contabil', 'Contábil', 'file-text'], ['#/banco', 'Conciliação bancária', 'check-check'], ['#/videos', 'Vídeos e notas', 'video'], ['#/financeiro', 'Resultado do mês', 'chart'], ['#/carteira', 'Carteira e retenção', 'shield'], ['#/rentabilidade', 'Rentabilidade', 'dollar'], ['#/produtora', 'Produtora', 'clapperboard'], ['#/historico', 'Histórico', 'history']];
const souLuana = () => /luana/i.test(quemSou().nome || '') || /luana/i.test(quemSou().email || '');

const GRUPO = {'#/': 'Operação', '#/luana': 'Operação', '#/rafael': 'Operação', '#/diario': 'Operação', '#/conciliacao': 'Operação', '#/producao': 'Operação', '#/postagens': 'Operação', '#/linha': 'Operação', '#/briefing': 'Operação', '#/equipe': 'Operação',
  '#/clientes': 'Clientes', '#/calendarios': 'Clientes', '#/semana': 'Clientes', '#/envios': 'Clientes', '#/config': 'Sistema',
  '#/saude': 'Gestão', '#/caixa': 'Gestão', '#/receber': 'Gestão', '#/pagar': 'Gestão', '#/contabil': 'Gestão', '#/banco': 'Gestão', '#/videos': 'Gestão', '#/financeiro': 'Gestão', '#/carteira': 'Gestão', '#/rentabilidade': 'Gestão', '#/produtora': 'Gestão', '#/historico': 'Gestão'};
const iniciais = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
const avatar = (nome, cls = '') => h('span', {class: 'av ' + cls, title: nome}, iniciais(nome));
const sideMini = () => localStorage.getItem('sideMini') === '1';

function casca(titulo, sub, acoes, ...conteudo) {
  const rota = decodeURIComponent(location.hash || '#/');
  const ativo = MENU.filter(([r]) => r === '#/' ? rota === '#/' : rota.startsWith(r)).map(([r]) => r)[0] ||
    (rota.startsWith('#/cliente/') || rota.startsWith('#/calendario/') ? '#/clientes' : ehFin(rota) ? '#/saude' : MENU_GESTAO.find(([r]) => rota.startsWith(r))?.[0] || '#/');
  const item = [...MENU, ...MENU_GESTAO].find(([r]) => r === ativo) || MENU[0];
  const link = ([r, t, i]) => h('a', {href: r, class: 'nav-i' + (r === ativo ? ' on' : ''), title: t}, ic(i), h('span', {class: 'nav-t'}, t));
  const eu = quemSou().nome || (DEMO ? 'Cilene (demonstração)' : quemSou().email || 'Equipe');
  const trilha = [h('span', {class: 'bc-ws'}, 'Mzen Lab'), ic('chevron-right', 14), ...((GRUPO[ativo] || 'Operação') === item[1] ? [] : [h('span', {}, GRUPO[ativo] || 'Operação'), ic('chevron-right', 14)])];
  if (rota.startsWith('#/cliente/') || rota.startsWith('#/calendario/')) trilha.push(h('a', {href: ativo}, item[1]), ic('chevron-right', 14));
  if (ehFin(rota)) trilha.push(h('a', {href: '#/saude'}, 'Finanças'), ic('chevron-right', 14));
  trilha.push(h('b', {}, rota.startsWith('#/cliente/') || rota.startsWith('#/calendario/') ? titulo.replace(/^Calendário · /, '') : ehFin(rota) ? FIN_ABAS.find(([x]) => rota.startsWith(x))[1] : item[1]));
  const abasFin = !ehFin(rota) ? null : (h('nav', {class: 'fin-abas', 'aria-label': 'Finanças'}, FIN_ABAS.map(([r, t, i]) => h('a', {href: r, class: rota.startsWith(r) ? 'on' : ''}, ic(i, 15), h('span', {}, t)))));

  const app = h('div', {class: 'app' + (sideMini() ? ' recolhida' : '')},
    h('nav', {class: 'side'},
      h('div', {class: 'ws'},
        h('span', {class: 'ws-logo'}, h('img', {src: 'assets/icone.png', alt: ''})),
        h('div', {class: 'ws-txt'}, h('b', {}, 'Mzen Lab'), h('span', {}, 'Laboratório de ideias')),
        h('button', {class: 'ic-btn ws-col', title: 'Recolher menu', onclick: () => { localStorage.setItem('sideMini', sideMini() ? '0' : '1'); app.classList.toggle('recolhida', sideMini()); }}, ic('panel-left'))),
      h('button', {class: 'busca-side', onclick: () => paleta()}, ic('search'), h('span', {class: 'nav-t'}, 'Buscar'), h('kbd', {class: 'nav-t'}, 'Ctrl K')),
      h('div', {class: 'nav'},
        h('div', {class: 'nav-sec'}, 'Operação'), MENU.slice(0, 8).filter(([r]) => r !== '#/rafael' || souGestao()).map(link),
        h('div', {class: 'nav-sec'}, 'Clientes'), MENU.slice(8, 12).map(link),
        souGestao() ? [h('div', {class: 'nav-sec'}, 'Só você vê'), MENU_GESTAO.filter(([r]) => r === '#/saude' || !ehFin(r)).map(link)] : null,
        h('div', {class: 'nav-sec'}, 'Sistema'), MENU.slice(12).map(link)),
      h('div', {class: 'side-pe'},
        h('div', {class: 'sinc num'}, ic('refresh', 13), h('span', {class: 'nav-t'}, estado.sinc ? `Trello lido ${new Date(estado.sinc.em).toLocaleString('pt-BR', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'})}` : 'Trello ainda não lido')),
        DEMO ? null : h('button', {class: 'nav-i', style: {width: '100%', border: 0, background: 'none'}, title: 'Minha senha', onclick: minhaSenha}, ic('settings'), h('span', {class: 'nav-t'}, 'Minha senha')),
        h('button', {class: 'nav-i', style: {width: '100%', border: 0, background: 'none'}, title: 'Avisos no celular', onclick: avisosNoCelular}, ic('bell'), h('span', {class: 'nav-t'}, 'Avisos no celular')),
        h('button', {class: 'nav-i', style: {width: '100%', border: 0, background: 'none'}, title: 'Personalizar fundo', onclick: escolherFundo}, ic('palette'), h('span', {class: 'nav-t'}, 'Personalizar fundo')),
        h('div', {class: 'eu'}, avatar(eu), h('span', {class: 'nav-t eu-n'}, eu),
          DEMO ? null : h('button', {class: 'ic-btn nav-t', title: 'Sair', onclick: async () => { await sb.auth.signOut(); location.reload(); }}, ic('log-out'))))),
    h('div', {class: 'fundo-menu', onclick: () => app.classList.remove('menu-aberto')}),
    h('div', {class: 'area'},
      verComo && souGestaoReal() ? h('div', {class: 'vc-barra', role: 'status'}, ic('eye', 16),
        h('span', {}, 'Você está vendo o painel como ', h('b', {}, verComo.nome), '. As telas e os números são os que ', verComo.nome.split(' ')[0], ' vê.'),
        h('button', {class: 'btn', onclick: () => verComoPessoa(null)}, 'Voltar a ser você')) : null,
      h('header', {class: 'topbar'},
        h('button', {class: 'ic-btn so-cel', 'aria-label': 'Abrir menu', onclick: () => app.classList.add('menu-aberto')}, ic('menu', 18)),
        h('div', {class: 'bc'}, trilha),
        h('button', {class: 'busca-top', onclick: () => paleta()}, ic('search'), h('span', {}, 'Buscar peça ou cliente'), h('kbd', {}, 'Ctrl K')),
        h('div', {class: 'top-acoes'}, acoes || []),
        ativo === '#/briefing' ? null : h('a', {href: '#/briefing', class: 'btn top-nova', title: 'Nova demanda', 'aria-label': 'Nova demanda'}, ic('plus', 16), h('span', {}, 'Nova demanda')),
        avatar(eu, 'so-desk')),
      h('main', {class: 'main'},
        DEMO ? h('div', {class: 'demo-aviso', role: 'note'}, h('span', {class: 'bn-ic'}, ic('circle-alert', 16)), h('div', {class: 'bn-txt'}, h('b', {}, 'Modo demonstração'), h('span', {}, 'Dados do Trello de 02/12. Nada é salvo nem enviado.'))) : null,
        abasFin,
        h('div', {class: 'topo'}, h('div', {}, h('h1', {}, titulo), sub ? h('div', {class: 'sub'}, sub) : null)),
        ...conteudo)));
  return app;
}

// Alternador de visualização (Quadro | Lista | Cards), lembrado por tela
const VISTAS = {quadro: ['Quadro', 'kanban'], lista: ['Lista', 'list'], cards: ['Cards', 'layout-grid']};
const vistaDe = (tela, padrao) => { try { return localStorage.getItem('vista-' + tela) || padrao; } catch { return padrao; } };
function alternador(tela, opcoes, atual) {
  return h('div', {class: 'vistas', role: 'tablist'}, opcoes.map((v) => h('button', {class: v === atual ? 'on' : null, role: 'tab', title: VISTAS[v][0],
    onclick: () => { try { localStorage.setItem('vista-' + tela, v); } catch {} rotear(); }}, ic(VISTAS[v][1], 15), h('span', {}, VISTAS[v][0]))));
}
// Quadro kanban: colunas [{titulo, cor, itens}] e um desenho de card
function quadro(colunas, cartao) {
  return h('div', {class: 'kb'}, colunas.map((c) => h('section', {class: 'kb-col', style: {'--c': c.cor}},
    h('div', {class: 'kb-cab'}, h('i'), c.titulo, h('span', {class: 'kb-n'}, c.itens.length)),
    h('div', {class: 'kb-lista'}, c.itens.length ? c.itens.map(cartao) : h('div', {class: 'kb-vazio'}, 'Nada aqui')))));
}

// ---------- Fundo da área de trabalho (cada pessoa escolhe o seu, fica salvo neste aparelho) ----------
const svgUrl = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const FUNDOS = [
  {id: 'padrao', nome: 'Padrão', css: '#EEECF3'},
  {id: 'lilas', nome: 'Névoa lilás', css: '#F6F1FE'},
  {id: 'ceu', nome: 'Céu Mzen', css: '#EEF7FB'},
  {id: 'areia', nome: 'Areia', css: '#FAF6EF'},
  {id: 'menta', nome: 'Menta', css: '#EEF8F2'},
  {id: 'pontos', nome: 'Pontilhado', css: `radial-gradient(#CBD5E1 1px, transparent 1.2px) 0 0/18px 18px, #F8FAFC`},
  {id: 'quadriculado', nome: 'Caderno', css: `linear-gradient(#E8EDF4 1px, transparent 1px) 0 0/24px 24px, linear-gradient(90deg, #E8EDF4 1px, transparent 1px) 0 0/24px 24px, #FBFCFE`},
  {id: 'aurora', nome: 'Aurora Mzen', css: `radial-gradient(60% 50% at 10% 0%, rgba(123,43,233,.30), transparent 70%), radial-gradient(50% 45% at 95% 10%, rgba(45,183,224,.32), transparent 70%), radial-gradient(60% 50% at 60% 100%, rgba(74,120,226,.26), transparent 70%), #F8FAFC`},
  {id: 'formas', nome: 'Formas Mzen', css: `${svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><path d="M14 20 Q34 8 50 24 L32 40Z" fill="#7B2BE9" opacity=".07"/><path d="M70 70 Q92 60 104 82 L84 96Z" fill="#2DB7E0" opacity=".09"/><circle cx="92" cy="22" r="6" fill="#4A78E2" opacity=".07"/><circle cx="26" cy="88" r="4" fill="#7B2BE9" opacity=".06"/></svg>')} 0 0/120px 120px, #F8FAFC`},
  {id: 'por-do-sol', nome: 'Fim de tarde', css: `linear-gradient(160deg, #FFF4EC 0%, #FBEFF6 45%, #EEF2FD 100%)`},
  {id: 'noite', nome: 'Grafite', css: `linear-gradient(180deg, #E5E9F0, #DDE3EC)`},
];
const fundoAtual = () => { try { return localStorage.getItem('fundo') || 'padrao'; } catch { return 'padrao'; } };
function aplicarFundo() {
  const id = fundoAtual(); let css = FUNDOS.find((f) => f.id === id)?.css;
  if (id === 'meu') { let img = null; try { img = localStorage.getItem('fundoImg'); } catch {} css = img ? `linear-gradient(rgba(248,250,252,.62), rgba(248,250,252,.62)), url("${img}") center/cover no-repeat` : null; }
  document.documentElement.style.setProperty('--fundo', css || '#EEECF3');
}
function escolherFundo() {
  const sel = fundoAtual();
  const salvar = (id) => { try { localStorage.setItem('fundo', id); } catch {} aplicarFundo(); m.remove(); escolherFundo(); };
  const arquivo = h('input', {type: 'file', accept: 'image/*', style: {display: 'none'}, onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const bmp = await createImageBitmap(f); const esc = Math.min(1, 1920 / bmp.width);
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * esc); c.height = Math.round(bmp.height * esc);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      localStorage.setItem('fundoImg', c.toDataURL('image/jpeg', 0.78)); salvar('meu');
    } catch { toast('Não deu para usar essa imagem. Tente uma menor (JPG ou PNG).'); }
  }});
  let minha = null; try { minha = localStorage.getItem('fundoImg'); } catch {}
  const amostra = (id, nome, css) => h('button', {class: 'fd' + (sel === id ? ' on' : ''), onclick: () => salvar(id)},
    h('span', {class: 'fd-img', style: {background: css}}, sel === id ? h('span', {class: 'fd-ok'}, ic('check', 14)) : null), h('span', {class: 'fd-n'}, nome));
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa', style: {maxWidth: '640px'}},
    h('h2', {}, 'Fundo da área de trabalho'), h('p', {class: 'muted', style: {margin: '2px 0 12px'}}, 'Fica só para você, neste aparelho. Os cards continuam brancos, para tudo ficar legível.'),
    h('div', {class: 'galeria'}, FUNDOS.map((f) => amostra(f.id, f.nome, f.css)),
      minha ? amostra('meu', 'Minha imagem', `url("${minha}") center/cover`) : null,
      h('button', {class: 'fd', onclick: () => arquivo.click()}, h('span', {class: 'fd-img fd-up'}, ic('upload', 18)), h('span', {class: 'fd-n'}, minha ? 'Trocar imagem' : 'Usar uma foto minha'))),
    arquivo,
    h('div', {class: 'linha', style: {display: 'flex', justifyContent: 'flex-end', marginTop: '14px'}}, h('button', {class: 'btn sec', onclick: () => m.remove()}, 'Fechar'))));
  document.body.append(m);
}
aplicarFundo();

// ---------- Avisos no celular (Web Push) ----------
const b64uParaBytes = (s) => { const p = '='.repeat((4 - s.length % 4) % 4); const b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
async function inscricaoAtual() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
  const reg = await navigator.serviceWorker.getRegistration('/'); return reg ? reg.pushManager.getSubscription() : null;
}
async function ligarAvisos() {
  if (DEMO) throw new Error('No modo demonstração isso fica desligado.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Os avisos foram bloqueados. Libere as notificações do Mzen Lab nas configurações do navegador.');
  const reg = await navigator.serviceWorker.register('/sw.js', {scope: '/'}); await navigator.serviceWorker.ready;
  const {publica} = await chamarApi('/api/diag?op=push-chave');
  const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64uParaBytes(publica)});
  const j = sub.toJSON();
  await chamarApi('/api/diag?op=push-inscrever', {endpoint: j.endpoint, keys: j.keys, aparelho: `${ehIOS() ? 'iPhone' : /android/i.test(navigator.userAgent) ? 'Android' : 'Computador'} · ${new Date().toLocaleDateString('pt-BR')}`});
  await chamarApi('/api/diag?op=push-teste').catch(() => null);
}
// Aviso discreto quando este aparelho ainda não recebe os avisos no celular
function bannerAvisos() {
  if (DEMO || !('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return null;
  const box = h('div', {});
  let adiado = 0; try { adiado = Number(localStorage.getItem('avisosAdiado') || 0); } catch {}
  if (adiado > Date.now()) return null;
  inscricaoAtual().then((sub) => { if (!sub && Notification.permission !== 'denied') box.replaceChildren(h('div', {class: 'banner-av', role: 'status'},
    h('span', {class: 'bn-ic'}, ic('bell', 18)),
    h('div', {class: 'bn-txt'}, h('b', {}, 'Ligue os avisos neste aparelho'), h('span', {}, 'Você fica sabendo na hora quando o cliente aprova, quando falta postar e quando é hora de fechar o dia.')),
    h('div', {class: 'bn-acoes'},
      h('button', {class: 'btn sec', onclick: () => { try { localStorage.setItem('avisosAdiado', String(Date.now() + 7 * 864e5)); } catch {} box.replaceChildren(); }}, 'Agora não'),
      h('button', {class: 'btn', onclick: avisosNoCelular}, ic('bell', 14), 'Ligar avisos')))); }).catch(() => null);
  return box;
}
async function avisosNoCelular() {
  const sub = await inscricaoAtual().catch(() => null);
  const suporta = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const corpo = h('div', {});
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa', style: {maxWidth: '520px'}},
    h('h2', {}, 'Avisos no celular'),
    h('p', {class: 'muted', style: {margin: '4px 0 12px'}}, 'Chega na tela do aparelho, mesmo com o painel fechado:'),
    h('ul', {class: 'lista-avisos'},
      h('li', {}, ic('check-check', 15), 'Cliente aprovou ou pediu ajuste no link'),
      h('li', {}, ic('clipboard-list', 15), 'A Luana fechou o dia (para a gestão)'),
      h('li', {}, ic('alert', 15), 'Falta postar, às 9h e às 15h (para a Luana)'),
      h('li', {}, ic('clock', 15), 'Lembrete às 17h se o dia ainda não foi fechado (para a Luana)')),
    corpo,
    h('div', {class: 'linha', style: {display: 'flex', justifyContent: 'flex-end', marginTop: '14px'}}, h('button', {class: 'btn sec', onclick: () => m.remove()}, 'Fechar'))));
  if (!suporta && ehIOS() && !instalado()) {
    corpo.append(h('div', {class: 'dec warn'}, ic('smartphone', 15), h('span', {}, 'No iPhone, os avisos só funcionam com o painel instalado: toque em Compartilhar → "Adicionar à Tela de Início", abra pelo ícone e ative aqui.')));
  } else if (!suporta) {
    corpo.append(h('div', {class: 'dec warn'}, ic('alert', 15), h('span', {}, 'Este navegador não recebe avisos. Use o Chrome no Android ou no computador, ou o painel instalado no iPhone.')));
  } else if (sub) {
    corpo.append(h('div', {class: 'dec ok'}, ic('circle-check', 15), h('span', {}, 'Avisos ligados neste aparelho.')),
      h('div', {style: {display: 'flex', gap: '8px', marginTop: '10px'}},
        h('button', {class: 'btn sec', onclick: async () => { try { const j = await chamarApi('/api/diag?op=push-teste'); toast(j.aparelhos ? 'Aviso de teste enviado.' : 'Não consegui entregar. Desligue e ligue de novo.'); } catch (e) { toast(e.message === 'Erro 200' ? 'Não consegui entregar. Desligue e ligue de novo.' : e.message); } }}, 'Mandar um teste'),
        h('button', {class: 'btn sec', onclick: async () => { try { await chamarApi('/api/diag?op=push-sair', {endpoint: sub.endpoint}); await sub.unsubscribe(); toast('Avisos desligados neste aparelho.'); m.remove(); } catch (e) { toast(e.message); } }}, 'Desligar')));
  } else {
    corpo.append(h('button', {class: 'btn', onclick: async (e) => { const bt = e.currentTarget; bt.disabled = true; try { await ligarAvisos(); toast('Avisos ligados. Deve chegar um aviso de teste agora.'); m.remove(); } catch (err) { toast(err.message); bt.disabled = false; } }}, ic('bell', 14), 'Ligar avisos neste aparelho'));
  }
  document.body.append(m);
}

const dataBRT = (iso) => new Date(iso).toLocaleDateString('sv-SE', {timeZone: 'America/Sao_Paulo'});

// Atalhos do cliente: link de aprovação e os cards dele no Trello (quadro filtrado pelo nome)
function botoesCliente(cliente) {
  const termo = encodeURIComponent((cliente.split(' ')[0] || cliente).toLowerCase());
  const menu = h('details', {class: 'menu-trello'}, h('summary', {class: 'btn sec'}, ic('external-link', 14), 'Abrir no Trello', ic('chevron-down', 14)),
    h('div', {class: 'mt-lista'},
      h('a', {href: `https://trello.com/b/UDMjk2MJ?filter=${termo}`, target: '_blank', rel: 'noopener'}, ic('image', 14), 'Quadro da Débora (design)'),
      h('a', {href: `https://trello.com/b/0p3cFTU9?filter=${termo}`, target: '_blank', rel: 'noopener'}, ic('video', 14), 'Quadro do editor (vídeo)')));
  return [h('button', {class: 'btn', onclick: () => gerarLinkCliente(cliente)}, ic('link', 14), 'Link de aprovação'), menu];
}

// Abre a área do cliente (portal) sem enviar nada nem mudar status
function botaoPortal(cliente) {
  return h('button', {class: 'btn sec', title: 'Abre o link do cliente como ele vê', onclick: async (e) => {
    const bt = e.currentTarget; bt.disabled = true;
    const jan = window.open('about:blank', '_blank');
    try {
      const j = await chamarApi('/api/diag?op=link-cliente', {cliente});
      if (jan) jan.location = j.url; else location.href = j.url;
      navigator.clipboard?.writeText(j.url).catch(() => {}); toast('Área do cliente aberta. O link também foi copiado.');
    } catch (err) { jan?.close(); toast(err.message); }
    bt.disabled = false;
  }}, ic('external-link', 14), 'Ver área do cliente');
}

// Busca rápida (Ctrl+K): peças, clientes e telas
function paleta() {
  if ($('.paleta-fundo')) return;
  const itens = [...MENU.filter(([r]) => r !== '#/rafael' || souGestao()), ...(souGestao() ? MENU_GESTAO : [])].map(([r, t, i]) => ({t, sub: GRUPO[r], i, r}))
    .concat(estado.clientes.filter((c) => c.ativo !== false).map((c) => ({t: c.nome_exibicao || c.nome, sub: 'Cliente', i: 'building', r: '#/cliente/' + encodeURIComponent(c.nome)})));
  itens.push(...(estado.cp || []).filter((c) => c.etapa !== 'Postado' && L.ehCliente(c.cliente)).map((c) => ({t: L.tituloPeca ? L.tituloPeca(c) : c.card,
    sub: `${nomeCliente(c.cliente)} · ${c.etapa}`, i: 'image', r: null, acao: () => revisarCard(c)})));
  if (souGestaoReal()) itens.push(...equipeComAcesso().filter((e) => e.email !== estado.eu?.email).map((e) => ({t: 'Ver como ' + e.nome, sub: 'Conferir', i: 'eye', r: null, acao: () => verComoPessoa(e)})));
  if (verComo && souGestaoReal()) itens.unshift({t: 'Voltar a ser você', sub: 'Conferir', i: 'log-out', r: null, acao: () => verComoPessoa(null)});
  itens.push({t: 'Personalizar fundo', sub: 'Aparência', i: 'palette', r: null, acao: escolherFundo}, {t: 'Avisos no celular', sub: 'Aparelho', i: 'bell', r: null, acao: avisosNoCelular}, {t: 'Minha senha', sub: 'Conta', i: 'settings', r: null, acao: minhaSenha});
  let sel = 0, vis = itens;
  const ent = h('input', {placeholder: 'Buscar peça, cliente ou tela…', autocomplete: 'off'});
  const lista = h('div', {class: 'pl-lista'});
  const fechar = () => fundo.remove();
  const ir = (x) => { fechar(); if (x.acao) x.acao(); else location.hash = x.r; };
  const desenhar = () => {
    const q = ent.value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    vis = itens.filter((x) => (x.t + ' ' + x.sub).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(q)).slice(0, 12);
    sel = Math.min(sel, Math.max(0, vis.length - 1));
    lista.replaceChildren(...(vis.length ? vis.map((x, k) => h('button', {class: 'pl-i' + (k === sel ? ' on' : ''), onmouseenter: () => { sel = k; desenhar(); }, onclick: () => ir(x)},
      ic(x.i), h('span', {}, x.t), h('small', {}, x.sub))) : [h('div', {class: 'pl-vazio'}, 'Nada encontrado.')]));
  };
  ent.addEventListener('input', () => { sel = 0; desenhar(); });
  ent.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { sel = Math.min(vis.length - 1, sel + 1); desenhar(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); desenhar(); e.preventDefault(); }
    else if (e.key === 'Enter' && vis[sel]) ir(vis[sel]);
    else if (e.key === 'Escape') fechar();
  });
  const fundo = h('div', {class: 'paleta-fundo', onclick: (e) => { if (e.target === fundo) fechar(); }},
    h('div', {class: 'paleta'}, h('div', {class: 'pl-busca'}, ic('search'), ent, h('kbd', {}, 'Esc')), lista));
  document.body.append(fundo); desenhar(); ent.focus();
}
window.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); paleta(); } });

function kpi(rotulo, valor, nota, cor, cls) {
  return h('div', {class: 'card kpi', style: {'--c': cor}}, h('div', {class: 'lbl'}, rotulo), h('div', {class: 'val num ' + (cls || '')}, valor), h('div', {class: 'nota'}, nota));
}
// Para onde cada aviso leva: a tela onde a tarefa se resolve
function rotaAviso(a) {
  if (a.tipo === 'Postagem esquecida') return '#/postagens';
  if (a.tipo === 'Cliente sem aprovar' && a.cliente) return '#/calendario/' + encodeURIComponent(a.cliente);
  if (a.tipo === 'Checklist do dia') return '#/luana';
  const area = (a.cards || [])[0]?.area;
  if (a.tipo === 'Prazo estourado') return /aprova/i.test(a.acao || '') ? '#/producao/Todos' : area ? '#/producao/' + encodeURIComponent(area) : '#/producao';
  return (a.cards || []).length ? '#/producao' : null;
}
function listaAlertas(av, limite = 40) {
  if (!av.length) return h('p', {class: 'muted'}, 'Nenhum aviso. Tudo no prazo. 🎉');
  return h('div', {}, av.slice(0, limite).map((a) => h('div', {class: 'alerta', style: rotaAviso(a) ? {cursor: 'pointer'} : null, title: rotaAviso(a) ? 'Abrir a tarefa' : null,
      onclick: () => { const r = rotaAviso(a); if (r) location.hash = r; }}, h('span', {class: 'ponto', style: {background: corNivel[a.nivel]}}),
    h('div', {}, h('div', {class: 't'}, h('b', {}, a.cliente ? nomeCliente(a.cliente) : a.quem), ' · ', a.texto),
      h('div', {class: 'a'}, '→ ' + a.acao, h('span', {class: 'tag'}, a.quem), h('span', {class: 'tag ' + (a.nivel === 'alta' ? 'bad' : a.nivel === 'media' ? 'warn' : 'cinza')}, a.tipo))))));
}

// Título da Visão geral: cumprimento pela hora do dia e o primeiro nome de quem entrou
function saudacao() {
  const hora = new Date().getHours();
  const nome = String(quemSou().nome || '').trim().split(/\s+/)[0];
  return `${hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'}, ${nome && !/@/.test(nome) ? nome : 'equipe'}`;
}

// Faixa de destaque da Visão geral: o que pede você agora, com os números do dia ao lado
function faixaFoco({titulo, calmo, itens, tiles}) {
  const lista = itens.slice(0, 3);
  return h('section', {class: 'foco'},
    h('div', {class: 'foco-txt'},
      h('h2', {}, lista.length ? titulo : calmo),
      lista.length ? null : h('p', {class: 'foco-calmo'}, 'Nada atrasado e nada parado esperando você.'),
      lista.length ? h('div', {class: 'foco-lista'}, lista.map((x) => {
        const corpo = [h('span', {class: 'foco-ic'}, ic(x.icone || 'alert', 16)),
          h('span', {class: 'foco-t'}, x.texto, x.nota ? h('small', {}, x.nota) : null)];
        return x.rota ? h('a', {class: 'foco-i ' + (x.tom || ''), href: x.rota}, corpo, ic('arrow-right', 16))
          : h('div', {class: 'foco-i ' + (x.tom || '')}, corpo);
      })) : null,
      itens.length > 3 ? h('span', {class: 'foco-mais'}, `e mais ${itens.length - 3} logo abaixo`) : null),
    h('div', {class: 'foco-nums' + (tiles.length === 3 ? ' tres' : '')}, tiles.map((t) => h('div', {class: 'foco-n ' + (t.tom || '')},
      h('b', {}, t.valor), h('span', {}, t.rotulo)))));
}

function telaGeral() {
  const {cp, itens, hoje} = estado;
  const ind = L.indicadores(cp, itens, hoje);
  const av = L.alertas(cp, itens, hoje);
  const fx = L.fluxo(cp);
  const saude = L.saudeClientes(cp, hoje);
  const fora = cp.filter((c) => c.fora_prazo).sort((a, b) => b.dias_na_etapa - a.dias_na_etapa);
  const aba = souGestao() ? vistaDe('geral', 'executivo') : 'operacao';
  const abas = souGestao() ? h('div', {class: 'vistas-linha'}, h('div', {class: 'vistas', role: 'tablist'},
    [['executivo', 'Executivo', 'chart'], ['operacao', 'Operação', 'layout-dashboard']].map(([v, t, i]) => h('button', {class: v === aba ? 'on' : null, role: 'tab',
      onclick: () => { try { localStorage.setItem('vista-geral', v); } catch {} rotear(); }}, ic(i, 15), h('span', {}, t)))),
    h('span', {class: 'resumo'}, aba === 'executivo' ? 'Últimos 30 dias × 30 dias anteriores' : 'Fluxo de hoje')) : null;
  if (aba === 'executivo') return casca(saudacao(), `Painel executivo da Mzen em ${L.fmtData(hoje)}`, [botaoOlho(),
      h('button', {class: 'btn sec', onclick: sincronizarAgora}, '↻ Atualizar do Trello')], abas, recadosDaEquipe(), ...painelExecutivo());
  return casca(saudacao(), `Fluxo da agência em ${L.fmtData(hoje)}`, [
      h('button', {class: 'btn sec', onclick: sincronizarAgora}, '↻ Atualizar do Trello')], abas,
    faixaFoco({
      titulo: `${av.length} ${av.length === 1 ? 'aviso pede' : 'avisos pedem'} você hoje`,
      calmo: 'Fluxo em dia',
      itens: av.map((a) => ({tom: a.nivel === 'alta' ? 'bad' : a.nivel === 'media' ? 'warn' : 'cinza', icone: 'alert',
        texto: `${a.cliente ? nomeCliente(a.cliente) : a.quem} · ${a.texto}`, nota: a.acao, rota: rotaAviso(a)})),
      tiles: [
        {rotulo: 'Pontualidade da equipe', valor: pct(ind.pontualidade)},
        {rotulo: 'Fora do prazo', valor: ind.fora_mzen, tom: ind.fora_mzen ? 'bad' : 'ok'},
        {rotulo: 'Aprovados, falta postar', valor: ind.sem_postar, tom: ind.sem_postar ? 'bad' : 'ok'},
        {rotulo: 'Esperando o cliente', valor: ind.esperando_cliente, tom: ind.esperando_cliente ? 'warn' : 'ok'}]}),
    h('div', {class: 'grid g2 sec'},
      av.length > 3 ? h('div', {class: 'card'}, h('h2', {}, 'O resto da fila de hoje'), h('div', {class: 'sub'}, 'Depois dos três da faixa: o que passou do prazo, com quem está e o que fazer'), listaAlertas(av.slice(3), 12)) : null,
      h('div', {class: 'card'}, h('h2', {}, 'Saúde dos clientes'), h('div', {class: 'sub'}, 'Clique para abrir o relatório do cliente'),
        h('div', {class: 'tabela'}, h('table', {}, h('thead', {}, h('tr', {}, ['Cliente', 'Pontual.', 'Entregues', 'Atrasos', 'Esperando'].map((t, i) => h('th', {class: i ? 'r' : null}, t)))),
          h('tbody', {}, saude.map((s) => h('tr', {class: 'clica', onclick: () => (location.hash = '#/cliente/' + encodeURIComponent(s.cliente))},
            h('td', {style: {whiteSpace: 'nowrap'}}, h('span', {class: 'ponto', style: {background: corStatus[s.status]}}), nomeCliente(s.cliente)), h('td', {class: 'r num'}, pct(s.pontualidade)),
            h('td', {class: 'r num'}, s.entregues), h('td', {class: 'r num ' + (s.fora_mzen ? 'bad' : '')}, s.fora_mzen), h('td', {class: 'r num ' + (s.esperando ? 'warn' : '')}, s.esperando)))))))),
    h('div', {class: 'grid g2 sec'},
      h('div', {class: 'card'}, h('h2', {}, 'Insights'), h('div', {class: 'sub'}, 'Leituras automáticas do Trello'), blocoInsights()),
      h('div', {class: 'card'}, h('h2', {}, 'Radar Comex'), h('div', {class: 'sub'}, 'Notícias da semana que podem virar pauta ou assunto com o cliente'), radarComex(6))),
    h('div', {class: 'card sec'}, h('h2', {}, 'Fluxo de trabalho'), h('div', {class: 'sub'}, 'Cada etapa tem dono e prazo. Em vermelho, as etapas com cards atrasados.'),
      h('div', {class: 'fluxo'}, fx.map((f) => h('div', {class: 'etapa' + (f.fora_prazo ? ' alerta-e' : '')}, h('span', {class: 'n'}, f.ordem), h('div', {class: 'nome'}, f.etapa),
        h('div', {class: 'qtd num'}, f.agora), h('div', {class: 'p ' + (f.fora_prazo ? 'bad' : 'ok')}, h('b', {}, f.fora_prazo), ' fora do prazo'),
        h('div', {class: 'p'}, f.dono), h('div', {class: 'p'}, 'Prazo: ' + f.prazoTxt))))),
    h('div', {class: 'card sec'}, h('h2', {}, 'Cards fora do prazo'), h('div', {class: 'sub'}, `${fora.length} cards · clique para abrir no Trello`),
      h('div', {class: 'tabela'}, h('table', {}, h('thead', {}, h('tr', {}, ['Dias na etapa', 'Prazo', 'Com quem', 'Cliente', 'Card', 'Etapa'].map((t, i) => h('th', {class: i < 2 ? 'r' : null}, t)))),
        h('tbody', {}, fora.map((c) => h('tr', {}, h('td', {class: 'r num bad'}, c.dias_na_etapa), h('td', {class: 'r num'}, c.prazo_dias), h('td', {}, h('span', {class: 'tag'}, c.dono)),
          h('td', {}, nomeCliente(c.cliente)), h('td', {}, h('a', {href: c.link, target: '_blank', rel: 'noopener'}, c.card)), h('td', {}, c.etapa))))))));
}

// ---------- Painel executivo (só gestão): negócio + entrega, 30 dias × 30 anteriores ----------
function kpiX(rotulo, valor, {nota, delta, bomSeSobe = true, cor, cls} = {}) {
  const d = delta == null || !isFinite(delta) ? null : Math.round(delta);
  const tom = d == null || d === 0 ? 'neutro' : (d > 0) === bomSeSobe ? 'bom' : 'ruim';
  return h('div', {class: 'card kpi kx', style: {'--c': cor || 'var(--line)'}},
    h('div', {class: 'lbl'}, rotulo),
    h('div', {class: 'kx-v'}, h('span', {class: 'val ' + (cls || '')}, valor),
      d == null ? null : h('span', {class: 'delta ' + tom}, ic(d >= 0 ? 'trending-up' : 'trending-down', 13), `${d > 0 ? '+' : ''}${d}%`)),
    nota ? h('div', {class: 'nota'}, nota) : null);
}
function painelExecutivo() {
  const {cp, acoes, itens, hoje} = estado;
  const i30 = L.mais(hoje, -30), i60 = L.mais(hoje, -60);
  const entre = (c, a, b) => c.etapa === 'Postado' && c.data_post && c.data_post > a && c.data_post <= b;
  const ent = cp.filter((c) => L.ehCliente(c.cliente) && entre(c, i30, hoje)).length;
  const entAnt = cp.filter((c) => L.ehCliente(c.cliente) && entre(c, i60, i30)).length;
  const var_ = (a, b) => (b ? 100 * (a - b) / b : null);
  const ind = L.indicadores(cp, itens, hoje);
  // aprovação do cliente: dias entre ir para "Aprovação do Cliente" e chegar em "Aprovado"
  const tempos = (de, ate) => { const ida = {}; const out = [];
    for (const a of [...acoes].sort((x, y) => (x.data < y.data ? -1 : 1))) {
      if (a.para_lista === 'Aprovação do Cliente') ida[a.card_id] = a.data;
      else if (/^Aprovad/.test(a.para_lista || '') && ida[a.card_id] && a.data.slice(0, 10) > de && a.data.slice(0, 10) <= ate) { out.push((new Date(a.data) - new Date(ida[a.card_id])) / 864e5); delete ida[a.card_id]; }
    }
    if (!out.length) return null; out.sort((x, y) => x - y); return out[out.length >> 1]; };
  const aprov = tempos(i30, hoje), aprovAnt = tempos(i60, i30);
  const pe = L.pessoas(acoes, cp, itens, hoje);
  const refacao = pe.flatMap((p) => p.metricas || []).find((m) => /voltaram para ajuste/i.test(m.nome))?.valor ?? null;
  const conc = L.conciliacao(cp, estado.posts, hoje, {dias: 30, inicios: inicios()}).resumo(null);
  const taxaConc = conc.total ? Math.round(100 * conc.conferido / conc.total) : null;
  const iniMes = hoje.slice(0, 8) + '01';
  const ativos = estado.clientes.filter((c) => c.ativo !== false);
  const relEnv = new Set(estado.envios.filter((e) => e.tipo === 'relatorio' && String(e.enviado_em).slice(0, 10) >= iniMes).map((e) => e.cliente)).size;
  // negócio
  const rent = calcRent(); const R = rent.resumo;
  const FM = L.financeiroMes({mes: hoje.slice(0, 7), ...estado.g, contratos: contratosDoMes(hoje.slice(0, 7)), jobs: estado.g.jobs || [], bonus: estado.g.bonus || []});
  const ret = L.retencao({...estado.g, cards: cp, posts: estado.posts, hoje, rent, inicios: inicios()});
  const emRisco = ret.filter((r) => r.nivel === 'Risco');
  const receitaRisco = emRisco.reduce((a, r) => a + r.valor, 0);
  const conc1 = R.maior && R.receita ? Math.round(100 * R.maior.receita / R.receita) : null;
  const semHoras = rent.linhas.filter((l) => l.semHoras).length;
  // decisões
  const dec = [];
  if (emRisco.length) dec.push(['bad', 'shield', `${emRisco.length} ${emRisco.length === 1 ? 'cliente' : 'clientes'} em risco (${brl(receitaRisco)}/mês): ${emRisco.slice(0, 3).map((r) => nomeCliente(r.cliente)).join(', ')}. Marque uma conversa esta semana.`]);
  if (refacao != null && refacao > 25) dec.push(['warn', 'refresh', `${refacao}% das peças de design voltam para ajuste. Cobre briefing completo e aprovação do texto antes da arte.`]);
  if (aprov != null && aprov > 2) dec.push(['warn', 'clock', `O cliente leva ${aprov.toFixed(1)} dias (mediana) para aprovar. Use o link com a regra das 48h úteis.`]);
  if (ind.sem_postar) dec.push(['bad', 'send', `${ind.sem_postar} peças aprovadas e não postadas. Cobrar a Luana hoje.`]);
  if (taxaConc != null && taxaConc < 60) dec.push(['warn', 'check-check', `Só ${taxaConc}% do que o Trello marca como postado aparece no Instagram. Confira a Conciliação.`]);
  if (relEnv < ativos.length && hoje.slice(8, 10) >= '05') dec.push(['warn', 'file-text', `Relatórios do mês: ${relEnv} de ${ativos.length} enviados.`]);
  if (conc1 != null && conc1 >= 30) dec.push(['warn', 'dollar', `${nomeCliente(R.maior.cliente)} é ${conc1}% da receita. Dependência alta de um cliente.`]);
  if (semHoras) dec.push(['cinza', 'dollar', `Suas horas não estão preenchidas em ${semHoras} clientes: a margem desses clientes está otimista.`]);
  const m6 = L.mensal(cp.filter((c) => L.ehCliente(c.cliente)), hoje, 6).concat([{mes: hoje.slice(0, 7), ...Object.fromEntries(L.AREAS.map((a) => [a, cp.filter((c) => c.area === a && c.etapa === 'Postado' && (c.data_post || '').startsWith(hoje.slice(0, 7))).length]))}]);
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const ROTA_DEC = {shield: '#/carteira', refresh: '#/equipe', send: '#/producao', 'check-check': '#/conciliacao', 'file-text': '#/envios', dollar: '#/rentabilidade'};
  const out = [
    faixaFoco({
      titulo: `${dec.length} ${dec.length === 1 ? 'decisão espera' : 'decisões esperam'} por você`,
      calmo: 'Nada pedindo decisão',
      itens: dec.map(([tom, i, t]) => ({tom, icone: i, texto: t, rota: ROTA_DEC[i] || null})),
      tiles: [
        {rotulo: 'Fora do prazo', valor: ind.fora_mzen, tom: ind.fora_mzen ? 'bad' : 'ok'},
        {rotulo: 'Aprovados, falta postar', valor: ind.sem_postar, tom: ind.sem_postar ? 'bad' : 'ok'},
        {rotulo: 'Esperando o cliente', valor: ind.esperando_cliente, tom: ind.esperando_cliente ? 'warn' : 'ok'}]}),
    h('div', {class: 'exec-sec'}, 'Negócio'),
    h('div', {class: 'grid g4'},
      kpiX('Entradas do mês', brl(FM.entradas.receita), {nota: `contratos ${brl(FM.entradas.rContratos)} · jobs ${brl(FM.entradas.rJobs)} · eventos ${brl(FM.entradas.rEventos)}`, cor: 'var(--roxo)'}),
      kpiX('Resultado do mês', brl(FM.resultado), {nota: FM.pct == null ? 'preencha os contratos' : `${FM.pct}% das entradas · ${FM.regra.disponivel > 0 ? 'dá para bônus de até ' + brl(FM.regra.disponivel) : 'sem folga para bônus'}`, cor: FM.resultado >= 0 ? 'var(--ok)' : 'var(--bad)', cls: FM.resultado >= 0 ? '' : 'bad'}),
      kpiX('Receita em risco', brl(receitaRisco), {nota: `${emRisco.length} em risco · ${ret.filter((r) => r.nivel === 'Atenção').length} em atenção`, cor: emRisco.length ? 'var(--bad)' : 'var(--ok)', cls: emRisco.length ? 'bad' : ''}),
      kpiX('Maior cliente', conc1 == null ? '—' : conc1 + '%', {nota: R.maior ? `${nomeCliente(R.maior.cliente)} · da receita total` : 'sem contratos', cor: conc1 >= 30 ? 'var(--warn)' : 'var(--azul)'})),
    h('div', {class: 'exec-sec'}, 'Entrega'),
    h('div', {class: 'grid g6'},
      kpiX('Peças entregues', ent, {delta: var_(ent, entAnt), nota: `${entAnt} nos 30 dias anteriores`, cor: 'var(--azul)'}),
      kpiX('Pontualidade', pct(ind.pontualidade), {nota: `${ind.fora_mzen} cards fora do prazo hoje`, cor: ind.pontualidade >= 80 ? 'var(--ok)' : 'var(--warn)'}),
      kpiX('Refação (design)', refacao == null ? '—' : refacao + '%', {nota: 'peças que voltaram para ajuste · meta até 25%', cor: refacao > 25 ? 'var(--bad)' : 'var(--ok)', cls: refacao > 25 ? 'bad' : ''}),
      kpiX('Aprovação do cliente', aprov == null ? '—' : aprov.toFixed(1) + ' d', {delta: aprov != null && aprovAnt ? var_(aprov, aprovAnt) : null, bomSeSobe: false, nota: 'mediana · meta 2 dias úteis', cor: aprov > 2 ? 'var(--warn)' : 'var(--ok)'}),
      kpiX('Postado de verdade', taxaConc == null ? '—' : taxaConc + '%', {nota: `${conc.conferido} de ${conc.total} cards achados no Instagram`, cor: taxaConc < 60 ? 'var(--bad)' : 'var(--ok)', cls: taxaConc < 60 ? 'bad' : ''}),
      kpiX('Relatórios do mês', `${relEnv}/${ativos.length}`, {nota: 'enviados aos clientes desde o dia 1', cor: relEnv >= ativos.length ? 'var(--ok)' : 'var(--warn)'})),
    h('div', {class: 'grid g2 sec', style: {alignItems: 'start'}},
      dec.length > 3 ? h('div', {class: 'card'}, h('h2', {}, 'As outras decisões'), h('div', {class: 'sub'}, 'Depois das três da faixa, o que os números ainda pedem de você'),
        h('div', {class: 'decisoes'}, dec.slice(3).map(([tom, i, t]) => { const r = ROTA_DEC[i];
          const corpo = [ic(i, 15), h('span', {}, t)];
          return r ? h('a', {class: 'dec ' + tom, href: r}, corpo, ic('arrow-right', 14)) : h('div', {class: 'dec ' + tom}, corpo); }))) : null,
      h('div', {class: 'card'}, h('h2', {}, 'Clientes que pedem atenção'), h('div', {class: 'sub'}, 'Risco de saída, valor do contrato e o motivo principal'),
        h('div', {class: 'tabela'}, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Cliente'), h('th', {}, 'Situação'), h('th', {class: 'r'}, 'Contrato'), h('th', {}, 'Motivo'))),
          h('tbody', {}, ret.slice(0, 7).map((r) => h('tr', {class: 'clica', onclick: () => (location.hash = '#/carteira')},
            h('td', {}, h('b', {}, nomeCliente(r.cliente))), h('td', {}, h('span', {class: 'tag ' + (r.nivel === 'Risco' ? 'bad' : r.nivel === 'Atenção' ? 'warn' : 'ok')}, r.nivel)),
            h('td', {class: 'r num'}, brl(r.valor) + '/mês'), h('td', {class: 'muted', style: {fontSize: '12.5px'}}, r.motivos[0] || '—')))))))),
    h('div', {class: 'grid g2 sec', style: {alignItems: 'start'}},
      h('div', {class: 'card'}, h('h2', {}, 'Entregas por mês'), h('div', {class: 'sub'}, 'Peças postadas · design e vídeo · o mês atual ainda está correndo'),
        h('div', {class: 'legenda-h'}, h('span', {}, h('i', {style: {background: cores.roxo}}), 'Edição de vídeo'), h('span', {}, h('i', {style: {background: cores.ciano}}), 'Design')),
        barras(m6.map((m) => ({x: m.mes, 'Edição de vídeo': m['Edição de vídeo'], Design: m.Design})), {altura: 200, rotulos: (x) => MESES[+x.slice(5, 7) - 1]})),
      h('div', {class: 'card'}, h('h2', {}, 'Margem por cliente'), h('div', {class: 'sub'}, 'Do pior para o melhor · regra da Mzen: mínimo de 40%'),
        h('div', {class: 'margens'}, rent.linhas.filter((l) => l.receita).slice(0, 8).map((l) => h('div', {class: 'mg'},
          h('span', {class: 'mg-n'}, nomeCliente(l.cliente)),
          h('span', {class: 'mg-b'}, h('i', {style: {width: Math.max(2, Math.min(100, l.pct ?? 0)) + '%', background: corSem[L.SEMAFORO(l.pct)]}})),
          h('span', {class: 'mg-v num ' + L.SEMAFORO(l.pct)}, l.pct == null ? '—' : l.pct + '%')))),
        h('a', {class: 'btn sec', href: '#/rentabilidade', style: {marginTop: '10px'}}, 'Abrir rentabilidade', ic('arrow-right', 14)))),
  ];
  return out;
}

function telaEquipe() {
  const {cp, acoes, itens, hoje} = estado;
  const pe = L.pessoas(acoes, cp, itens, hoje);
  const ms = L.mensal(cp, hoje);
  const nomes = {'01': 'jan', '02': 'fev', '03': 'mar', '04': 'abr', '05': 'mai', '06': 'jun', '07': 'jul', '08': 'ago', '09': 'set', '10': 'out', '11': 'nov', '12': 'dez'};
  return casca('Equipe', 'Performance por pessoa nos últimos 30 dias, pelo histórico do Trello', null,
    h('div', {class: 'grid g3'}, pe.map((p) => {
      const max = Math.max(1, ...p.serie.map((s) => s.n));
      return h('div', {class: 'card pessoa', style: {'--c': corPessoa(p)}},
        h('div', {class: 'cab'}, h('div', {class: 'avatar'}, p.pessoa.split(' ').map((x) => x[0]).slice(0, 2).join('')),
          h('div', {}, h('h3', {}, p.pessoa), h('div', {class: 'muted'}, p.papel)),
          (() => { const e = souGestaoReal() && equipeComAcesso().find((x) => (x.nome || '').split(' ')[0].toLowerCase() === p.pessoa.split(' ')[0].toLowerCase());
            return e ? h('button', {class: 'btn sec vc-btn', title: 'Abrir o painel como ' + e.nome, onclick: () => verComoPessoa(e)}, ic('eye', 14), 'Ver como') : null; })()),
        h('div', {class: 'big num'}, p.destaque.valor, h('span', {class: 'muted', style: {fontSize: '15px', fontWeight: 500}}, ' ' + p.destaque.rotulo + ' em 30 dias')),
        h('dl', {class: 'metricas'}, p.metricas.flatMap((m) => [h('dt', {}, m.nome),
          h('dd', {class: 'num ' + (m.valor != null && m.ruim && m.ruim(m.valor) ? 'bad' : '')}, m.valor == null ? '—' : m.valor + (m.unidade === '%' ? '%' : ' ' + m.unidade))])),
        h('div', {class: 'spark'}, p.serie.map((s) => h('div', {title: `${s.n} na semana de ${L.fmtData(s.semana)}`}, h('span', {}, s.n), h('b', {style: {height: Math.max(3, 56 * s.n / max) + 'px'}}), L.fmtData(s.semana)))));
    })),
    h('p', {class: 'muted', style: {fontSize: '13px'}}, 'Quem não move os próprios cards no Trello (como o Leo) não aparece separado. Para entrar na conta, basta mover o card ao começar e ao terminar.'),
    h('div', {class: 'card sec'}, h('h2', {}, 'Entregas postadas por mês'), h('div', {class: 'sub'}, h('span', {class: 'tag', style: {background: cores.roxo, color: '#fff'}}, 'Edição de vídeo'), ' ', h('span', {class: 'tag', style: {background: cores.ciano, color: '#fff'}}, 'Design')),
      barras(ms.map((m) => ({x: m.mes, 'Edição de vídeo': m['Edição de vídeo'], 'Design': m['Design']})), {rotulos: (x) => nomes[x.slice(5)] + '/' + x.slice(2, 4)})));
}

function telaClientes() {
  const {cp, hoje} = estado;
  const saude = L.saudeClientes(cp, hoje);
  const nomes = [...new Set([...estado.clientes.filter((c) => c.ativo !== false).map((c) => c.nome), ...saude.map((s) => s.cliente)])].filter((n) => n !== 'E-MAIL');
  const dados = nomes.map((n) => ({n, s: saude.find((x) => x.cliente === n) || {status: 'Em dia', entregues: 0, abertos: 0, esperando: 0}, cal: estado.calendario.filter((p) => p.cliente === n)}));
  const vista = vistaDe('clientes', 'cards');
  const abrir = (n) => () => (location.hash = '#/cliente/' + encodeURIComponent(n));
  const tagS = (st) => h('span', {class: 'tag ' + (st === 'Crítico' ? 'bad' : st === 'Atenção' ? 'warn' : 'ok')}, st);
  let corpo;
  if (vista === 'lista') {
    corpo = h('div', {class: 'tabela-lista'}, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Cliente'), h('th', {}, 'Saúde'), h('th', {class: 'r'}, 'Entregues'), h('th', {class: 'r'}, 'Em aberto'), h('th', {class: 'r'}, 'Esperando aprovação'), h('th', {class: 'r'}, 'Calendário aprovado'))),
      h('tbody', {}, dados.map(({n, s: x, cal}) => h('tr', {class: 'clica', onclick: abrir(n)}, h('td', {}, h('b', {}, nomeCliente(n))), h('td', {}, tagS(x.status)),
        h('td', {class: 'r'}, x.entregues), h('td', {class: 'r'}, x.abertos), h('td', {class: 'r'}, x.esperando), h('td', {class: 'r'}, cal.length ? `${cal.filter((p) => p.status === 'aprovado').length}/${cal.length}` : '—'))))));
  } else if (vista === 'quadro') {
    corpo = quadro([['Crítico', 'var(--bad)'], ['Atenção', 'var(--warn)'], ['Em dia', 'var(--ok)']].map(([t, cor]) => ({titulo: t, cor, itens: dados.filter((d) => d.s.status === t)})),
      ({n, s: x}) => h('a', {class: 'kb-card', href: '#/cliente/' + encodeURIComponent(n)}, h('div', {class: 't'}, nomeCliente(n)),
        h('div', {class: 'm num'}, `${x.entregues} entregues · ${x.abertos} em aberto · ${x.esperando} esperando`)));
  } else {
    corpo = h('div', {class: 'grid g3'}, dados.map(({n, s: x, cal}) => h('div', {class: 'card cli-card', onclick: abrir(n)},
      h('div', {style: {display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}, h('div', {class: 'nome'}, nomeCliente(n)), tagS(x.status)),
      h('div', {class: 'mini'}, h('span', {}, h('b', {}, x.entregues), ' entregues'), h('span', {}, h('b', {}, x.abertos), ' em aberto'), h('span', {}, h('b', {}, x.esperando), ' esperando aprovação')),
      cal.length ? h('div', {class: 'mini'}, `Calendário: ${cal.filter((p) => p.status === 'aprovado').length}/${cal.length} peças aprovadas`) : null)));
  }
  return casca('Clientes', 'Abra um cliente para ver e enviar o relatório', null,
    h('div', {class: 'vistas-linha'}, alternador('clientes', ['cards', 'lista', 'quadro'], vista), h('span', {class: 'resumo num'}, `${dados.length} clientes · ${dados.filter((d) => d.s.status === 'Crítico').length} críticos`)), corpo);
}

// ---------------- Área do cliente (interna): Visão · Peças · Calendário · Relatório ----------------
let mesCli = null;
function abasCliente(nome, ativa) {
  const n = encodeURIComponent(nome);
  return h('nav', {class: 'fin-abas', 'aria-label': 'Área do cliente'}, [
    ['visao', '#/cliente/' + n, 'Visão', 'layout-dashboard'], ['pecas', '#/cliente/' + n + '/pecas', 'Peças', 'list'],
    ['calendario', '#/calendario/' + n, 'Calendário', 'calendar'], ['relatorio', '#/cliente/' + n + '/relatorio', 'Relatório', 'file-text']]
    .map(([k, href, t, i]) => h('a', {href, class: k === ativa ? 'on' : ''}, ic(i, 15), h('span', {}, t))));
}
const ETAPA = Object.fromEntries(L.ETAPAS_PECA.map((e) => [e.k, e]));
const FINAIS = new Set(['Postada', 'Não vai sair']);
// mês de cada peça: quando saiu / quando vai sair / quando estava prevista
function mesPeca(i) {
  const q = i.ag?.quando ? dataBRT(i.ag.quando) : i.evidencia?.quando || i.card?.evidencia?.quando || i.data || estado.hoje;
  return q.slice(0, 7);
}
function pecasDoMes(nome, mes) {
  const doCli = (estado.pecas || []).filter((i) => i.cliente === nome);
  const atual = estado.hoje.slice(0, 7);
  // no mês atual entram também as pendências de meses anteriores (o que ainda falta fazer)
  return doCli.filter((i) => mesPeca(i) === mes || (mes === atual && mesPeca(i) < mes && !FINAIS.has(i.etapa) && i.etapa !== 'Planejada'));
}
function seletorMes(nome, aba) {
  const atual = estado.hoje.slice(0, 7); mesCli ||= atual;
  const meses = [-3, -2, -1, 0, 1, 2].map((d) => { const [a, m] = atual.split('-').map(Number); const x = new Date(Date.UTC(a, m - 1 + d, 1)); return x.toISOString().slice(0, 7); });
  const nomeMes = (m) => new Date(m + '-15T12:00:00Z').toLocaleDateString('pt-BR', {month: 'long', year: 'numeric'});
  return h('select', {class: 'sel-mes', onchange: (e) => { mesCli = e.target.value; rotear(); }}, meses.map((m) => h('option', {value: m, selected: m === mesCli}, nomeMes(m)[0].toUpperCase() + nomeMes(m).slice(1))));
}
function abrirPecaDoPainel(i) { return i.card ? revisarCard(i.card, i.cal) : abrirPeca(i.cal); }
function itemAgendar(i) { return {ref: i.ref, cliente: i.cliente, titulo: i.titulo, legenda: [i.cal?.legenda, i.cal?.hashtags].filter(Boolean).join('\n\n'), arquivo: i.cal?.link_peca || i.card?.link || ''}; }
async function naoVaiSair(i) {
  const motivo = prompt(`"${String(i.titulo || 'Peça').slice(0, 60)}" não vai ser postada?\nSe quiser, escreva o motivo (ex.: capa de destaque, cliente desistiu):`, '');
  if (motivo === null) return;
  const quem = String(quemSou().nome || '').split(' ')[0];
  const a = i.ag?.status === 'agendado' ? i.ag : null;
  const {error} = a ? await sb.from('agendamentos').update({status: 'descartado', legenda: motivo || a.legenda}).eq('id', a.id)
    : await sb.from('agendamentos').insert({ref: i.ref, cliente: i.cliente, titulo: i.titulo, quando: new Date().toISOString(), status: 'descartado', legenda: motivo || null, criado_por: quem});
  if (error) return toast(error.message);
  await recarregar('Fora da lista de postagens.');
}
// barra do mês: uma faixa por etapa
function barraMes(ps) {
  const ordem = ['Postada', 'Agendada', 'Aprovada sem data', 'Atrasada', 'Com o cliente', 'Ajuste', 'Com a Cilene', 'Em produção', 'Planejada'];
  const tot = ps.filter((i) => i.etapa !== 'Não vai sair').length || 1;
  const conta = ordem.map((k) => [k, ps.filter((i) => i.etapa === k).length]).filter(([, n]) => n);
  return h('div', {}, h('div', {class: 'barra-mes'}, conta.map(([k, n]) => h('i', {title: `${k}: ${n}`, style: {width: (100 * n) / tot + '%', background: ETAPA[k].cor}}))),
    h('div', {class: 'barra-leg'}, conta.map(([k, n]) => h('span', {}, h('i', {style: {background: ETAPA[k].cor}}), `${k} `, h('b', {}, n)))));
}
function cascaCliente(nome, sub, aba, ...conteudo) {
  return casca(nomeCliente(nome), sub, [seletorMes(nome, aba), ...botoesCliente(nome), botaoPortal(nome)], abasCliente(nome, aba), ...conteudo);
}
function telaClienteVisao(nome) {
  mesCli ||= estado.hoje.slice(0, 7);
  const ps = pecasDoMes(nome, mesCli);
  const de = (k) => ps.filter((i) => i.etapa === k);
  const dias = (i) => { const d = i.card?.dias_na_etapa; return d ? ` · a mais antiga há ${d} ${d === 1 ? 'dia' : 'dias'}` : ''; };
  const maisAntiga = (xs) => xs.slice().sort((a, b) => (b.card?.dias_na_etapa || 0) - (a.card?.dias_na_etapa || 0))[0];
  const passo = (k, quem, acao, botao) => { const xs = de(k); if (!xs.length) return null;
    return h('div', {class: 'passo', style: {'--c': ETAPA[k].cor}}, h('div', {class: 'passo-n num'}, xs.length),
      h('div', {class: 'passo-t'}, h('b', {}, `${k}`), h('span', {}, `${quem} · ${acao}${dias(maisAntiga(xs))}`)), botao || null); };
  const irPecas = (txt) => h('a', {class: 'btn sec', href: `#/cliente/${encodeURIComponent(nome)}/pecas`}, txt);
  const passos = [
    passo('Atrasada', 'Mzen', 'passou do horário marcado: postar ou reagendar', irPecas('Ver')),
    passo('Com o cliente', 'Cliente', 'esperando aprovação', h('button', {class: 'btn', onclick: () => gerarLinkCliente(nome)}, ic('link', 14), 'Cobrar')),
    passo('Aprovada sem data', 'Mzen', 'aprovadas, falta dar dia e hora', irPecas('Agendar')),
    passo('Ajuste', 'Produção', 'ajuste pedido, com a Débora ou o editor', irPecas('Ver')),
    passo('Com a Cilene', 'Cilene', 'esperando a sua revisão antes do cliente', h('a', {class: 'btn sec', href: '#/producao/Todos'}, 'Revisar')),
    passo('Em produção', 'Produção', 'na fila ou sendo feitas', irPecas('Ver')),
  ].filter(Boolean);
  const proximas = (estado.pecas || []).filter((i) => i.cliente === nome && i.etapa === 'Agendada').sort((a, b) => a.ag.quando.localeCompare(b.ag.quando)).slice(0, 6);
  const postadas = de('Postada');
  const linhaP = (i, extra) => h('div', {class: 'linha-item clica', onclick: () => abrirPecaDoPainel(i)}, h('span', {class: 'd'}, extra), h('span', {}, i.titulo || 'Peça'));
  return cascaCliente(nome, 'Área do cliente: o mês dele, quem está com a bola e o que vem', 'visao',
    h('div', {class: 'card sec'}, h('h2', {}, `O mês em ${ps.filter((i) => i.etapa !== 'Não vai sair').length} peças`), ps.length ? barraMes(ps) : h('p', {class: 'muted'}, 'Nenhuma peça neste mês.')),
    h('div', {class: 'grid g2 sec'},
      h('div', {class: 'card'}, h('h2', {}, ic('target', 16), 'Próximos passos'), h('div', {class: 'sub'}, 'Quem está com a bola, na ordem do que mais pesa'),
        passos.length ? h('div', {class: 'passos'}, passos) : h('p', {class: 'muted'}, 'Nada pendente neste mês. 🎉')),
      h('div', {class: 'card'}, h('h2', {}, ic('calendar', 16), 'Próximas postagens'),
        proximas.length ? proximas.map((i) => linhaP(i, fmtHora(i.ag.quando))) : h('p', {class: 'muted'}, 'Nada agendado. As aprovadas sem data estão em Peças.'),
        h('h3', {style: {marginTop: '14px'}}, `Postadas no mês (${postadas.length})`),
        postadas.length ? postadas.slice(-5).reverse().map((i) => linhaP(i, L.fmtData(i.evidencia?.quando || i.card?.evidencia?.quando || i.data || ''))) : h('p', {class: 'muted'}, 'Nenhuma ainda.'))));
}
function telaClientePecas(nome) {
  mesCli ||= estado.hoje.slice(0, 7);
  const ps = pecasDoMes(nome, mesCli);
  const ORDEM = ['Atrasada', 'Com o cliente', 'Aprovada sem data', 'Ajuste', 'Agendada', 'Com a Cilene', 'Em produção', 'Planejada', 'Postada', 'Não vai sair'];
  const DICA = {Atrasada: 'Passou do horário: postar ou reagendar', 'Com o cliente': 'Esperando o cliente aprovar', 'Aprovada sem data': 'Aprovadas: falta dar dia e hora',
    Ajuste: 'Cliente pediu ajuste: com a produção', Agendada: 'Com dia e hora para sair', 'Com a Cilene': 'Esperando a sua revisão', 'Em produção': 'Na fila ou sendo feitas',
    Planejada: 'No calendário, ainda sem produção', Postada: 'Já foram ao ar', 'Não vai sair': 'Retiradas da lista'};
  const anterior = (i) => mesPeca(i) < mesCli;
  const linha = (i) => h('div', {class: 'peca-l'},
    h('div', {class: 'peca-i clica', onclick: () => abrirPecaDoPainel(i)},
      h('div', {class: 't'}, i.titulo || 'Peça'),
      h('div', {class: 'a'}, [i.ag?.status === 'agendado' ? fmtHora(i.ag.quando) + ' · ' + i.ag.rede : i.data ? 'Previsto ' + L.fmtData(i.data) : 'Sem data',
        L.formatoPeca && i.card ? L.formatoPeca(i.card) : i.cal?.formato, anterior(i) ? 'de mês anterior' : null,
        i.etapa === 'Postada' && (i.evidencia?.link || i.card?.evidencia?.link) ? null : null].filter(Boolean).join(' · '),
        i.etapa === 'Postada' && (i.evidencia?.link || i.card?.evidencia?.link) ? [' · ', h('a', {href: i.evidencia?.link || i.card.evidencia.link, target: '_blank', rel: 'noopener', onclick: (e) => e.stopPropagation()}, 'ver post')] : null,
        i.etapa === 'Não vai sair' && i.ag?.legenda ? ' · ' + i.ag.legenda : null)),
    ['Aprovada sem data', 'Atrasada', 'Agendada'].includes(i.etapa) ? h('button', {class: 'btn ' + (i.etapa === 'Agendada' ? 'sec' : ''), onclick: () => agendarPeca(itemAgendar(i))}, ic('calendar', 14), i.etapa === 'Aprovada sem data' ? 'Agendar' : 'Mudar') : null,
    ['Aprovada sem data', 'Atrasada', 'Agendada', 'Com o cliente', 'Planejada'].includes(i.etapa) ? h('button', {class: 'btn-ghost', title: 'Não vai ser postada', onclick: () => naoVaiSair(i)}, ic('x', 15)) : null);
  const grupos = ORDEM.map((k) => [k, ps.filter((i) => i.etapa === k).sort((a, b) => (a.data || '9').localeCompare(b.data || '9'))]).filter(([, xs]) => xs.length);
  return cascaCliente(nome, 'Todas as peças do mês, separadas pelo que falta fazer', 'pecas',
    ps.length ? barraMes(ps) : null,
    grupos.length ? grupos.map(([k, xs]) => h('details', {class: 'card sec grupo-peca', open: !FINAIS.has(k) && k !== 'Planejada', style: {'--c': ETAPA[k].cor}},
      h('summary', {}, h('span', {class: 'ponto', style: {background: ETAPA[k].cor}}), h('b', {}, k), h('span', {class: 'num cont'}, xs.length), h('span', {class: 'muted f'}, DICA[k])),
      xs.map(linha))) : h('div', {class: 'card sec'}, h('p', {class: 'muted'}, 'Nenhuma peça neste mês.')));
}

function telaCliente(nome) {
  const {cp, itens, redes, hoje} = estado;
  let dias = 30;
  const periodo = hoje.slice(0, 7);
  const notas = estado.notas.find((n) => n.cliente === nome && n.periodo === periodo) || {cliente: nome, periodo, destaques: '', proximos: ''};
  const conteudo = h('div', {});
  const desenhar = () => {
    const r = L.relatorioCliente(nome, cp, itens, redes, hoje, dias);
    const I = L.insightsCliente({nome, cards: cp, posts: estado.posts || [], metricas: redes, calendario: estado.calendario, hoje, dias});
    const ROT = {bom: ['ok', 'Resultado', 'trending-up'], atencao: ['warn', 'Atenção', 'alert'], ideia: ['ideia', 'Próximo passo', 'sparkles']};
    const maxF = Math.max(1, ...I.porFormato.map((f) => f.media));
    const cal = estado.calendario.filter((p) => p.cliente === nome && p.data >= hoje).slice(0, 8);
    const item = (d, t, s) => h('div', {class: 'linha-item'}, h('span', {class: 'd'}, d), h('span', {}, t), s ? h('span', {class: 's'}, s) : null);
    const proximos = r.proximos.length ? r.proximos : cal.map((p) => ({data_post: p.data, card: p.tema, etapa: p.status === 'aprovado' ? 'Aprovado, falta postar' : 'Aguardando cliente', _cal: p}));
    conteudo.replaceChildren(h('article', {class: 'rel'},
      h('header', {class: 'rel-hero'}, h('div', {class: 'eyebrow'}, 'Relatório de trabalho'), h('h1', {}, nomeCliente(nome)),
        h('div', {class: 'per'}, `${L.fmtData(r.inicio)} a ${L.fmtData(r.fim)} · últimos ${dias} dias`), h('img', {class: 'logo', src: 'assets/logo.png', alt: 'Mzen'})),
      h('div', {class: 'rel-body'},
        h('div', {class: 'rel-resumo'}, 'Neste período a Mzen entregou ', h('b', {}, `${r.entregues.length} peças`), ' para você',
          r.videos ? ` (${r.videos} ${r.videos === 1 ? 'vídeo' : 'vídeos'} e ${r.design} de design)` : '', ' e registrou ', h('b', {}, `${r.acoes.length} ${r.acoes.length === 1 ? 'ação' : 'ações'} de acompanhamento`), '.',
          r.aguardando.length ? [' ', h('b', {}, `${r.aguardando.length} ${r.aguardando.length === 1 ? 'peça está pronta' : 'peças estão prontas'}`), ' esperando a sua aprovação para publicar.'] : ''),
        h('div', {class: 'rel-kpis'}, [[r.entregues.length, 'peças entregues', cores.roxo], [r.producao.length, 'em produção agora', cores.azul],
          [r.aguardando.length, 'esperando sua aprovação', 'var(--warn)'], [r.acoes.length, 'ações da equipe', cores.ciano]].map(([v, l, c]) => h('div', {class: 'k', style: {'--c': c}}, h('div', {class: 'v num'}, v), h('div', {class: 'l'}, l)))),
        I.insights.length ? [h('h3', {}, 'O que os números dizem'), h('div', {class: 'ins-grid'}, I.insights.map((x) => h('div', {class: 'ins ins-' + ROT[x.tipo][0]},
          h('small', {}, ic(ROT[x.tipo][2], 13), ROT[x.tipo][1]), h('b', {}, x.titulo), h('p', {}, x.texto))))]
          : h('div', {class: 'vazio no-print'}, 'Sem dados suficientes para insights neste período. Eles aparecem conforme as redes e as aprovações são registradas.'),
        I.melhores.some((p) => p.interacoes > 0) || I.porFormato.length >= 2 ? h('div', {class: 'rel-2'},
          h('div', {}, h('h3', {}, 'Posts que mais engajaram'), I.melhores.filter((p) => p.interacoes > 0).map((p, k) => h('div', {class: 'linha-item'}, h('span', {class: 'd'}, `${k + 1}º`),
            h('span', {}, p.link ? h('a', {href: p.link, target: '_blank', rel: 'noopener'}, String(p.legenda || p.formato).replace(/\s+/g, ' ').slice(0, 70)) : String(p.legenda || p.formato).slice(0, 70), h('small', {class: 'muted', style: {display: 'block'}}, `${p.formato} · ${L.fmtData(String(p.data).slice(0, 10))}`)),
            h('span', {class: 's num'}, `${p.interacoes} interações`)))),
          h('div', {}, h('h3', {}, 'Engajamento por formato'), I.porFormato.length >= 2 ? I.porFormato.map((f) => h('div', {class: 'fmt-barra'}, h('span', {}, `${f.k} (${f.n})`),
            h('i', {}, h('b', {style: {width: `${Math.max(4, Math.round((100 * f.media) / maxF))}%`}})), h('span', {class: 'num'}, `${Math.round(f.media)} por post`))) : h('div', {class: 'vazio'}, 'Poucos posts para comparar formatos.'))) : null,
        h('h3', {}, 'Destaques do período'),
        h('div', {class: 'notas-edit'}, h('textarea', {id: 'n-dest', placeholder: 'Escreva os destaques do mês para o cliente (resultados, campanhas, conquistas)…'}, notas.destaques || '')),
        h('div', {class: 'rel-2'},
          h('div', {}, h('h3', {}, 'O que foi entregue'), r.formatos.length ? donut(r.formatos) : h('div', {class: 'vazio'}, 'Sem entregas no período.')),
          h('div', {}, h('h3', {}, 'Ritmo semanal'), barras(r.porSemana.map((s) => ({x: s.semana, Entregas: s.n})), {altura: 170, cores: [cores.roxo], rotulos: (x) => 'até ' + L.fmtData(x)}))),
        r.aguardando.length ? [h('h3', {}, 'Esperando a sua aprovação'), r.aguardando.map((c) => item(L.fmtData(c.data_post), L.tituloPeca(c), h('span', {class: 'tag warn'}, c.dias_na_etapa ? `há ${c.dias_na_etapa} ${c.dias_na_etapa === 1 ? 'dia' : 'dias'}` : 'enviado hoje')))] : null,
        h('h3', {}, 'Entregue'), r.entregues.length ? r.entregues.map((c) => item(L.fmtData(c.data_post), L.tituloPeca(c), h('span', {class: 'tag'}, L.formatoPeca(c)))) : h('div', {class: 'vazio'}, 'Nenhuma entrega no período.'),
        h('div', {class: 'rel-2'},
          h('div', {}, h('h3', {}, 'Em produção'), r.producao.length ? r.producao.map((c) => item('', L.tituloPeca(c), h('span', {class: 'tag cinza'}, L.ETAPA_CLIENTE[c.etapa]))) : h('div', {class: 'vazio'}, 'Nada em produção agora.')),
          h('div', {}, h('h3', {}, 'Ações da equipe'), r.acoes.length ? r.acoes.slice(0, 12).map((i) => item(L.fmtData(i.data), i.tarefa)) : h('div', {class: 'vazio'}, 'Sem ações registradas.'))),
        h('h3', {}, 'Próximas publicações'), proximos.length ? proximos.map((c) => item(L.fmtData(c.data_post), L.tituloPeca(c), h('span', {class: 'tag ' + (c._cal?.status === 'aprovado' ? 'ok' : 'cinza')}, c._cal ? (c._cal.status === 'aprovado' ? 'Aprovado' : 'No calendário') : L.ETAPA_CLIENTE[c.etapa])))
          : h('div', {class: 'vazio'}, 'Importe o calendário do cliente para mostrar a programação.'),
        h('h3', {}, 'Resultados nas redes'), r.redes.length ? h('div', {class: 'redes'}, r.redes.slice(0, 6).map((m) => h('div', {class: 'rede'}, h('b', {}, m.rede), h('div', {class: 'muted'}, L.fmtData(m.mes).slice(3)),
          h('div', {}, `${(m.seguidores ?? '—').toLocaleString?.('pt-BR') ?? m.seguidores} seguidores`), h('div', {}, `${(m.alcance ?? '—').toLocaleString?.('pt-BR') ?? '—'} de alcance`), h('div', {}, `${(m.engajamento ?? '—').toLocaleString?.('pt-BR') ?? '—'} interações`))))
          : h('div', {class: 'vazio no-print'}, 'Cadastre os números do mês em Configurações → Resultados nas redes (ou conecte o Instagram).'),
        h('h3', {}, 'Próximos passos'),
        h('div', {class: 'notas-edit'}, h('textarea', {id: 'n-prox', placeholder: 'O que vem a seguir para este cliente…'}, notas.proximos || ''),
          h('div', {class: 'no-print', style: {marginTop: '8px'}}, h('button', {class: 'btn sec', onclick: async () => {
            try { await salvar('relatorio_notas', [{cliente: nome, periodo, destaques: $('#n-dest').value, proximos: $('#n-prox').value}], 'cliente,periodo'); if (!DEMO) toast('Textos salvos.'); } catch (e) { toast('Não salvou: ' + e.message); }
          }}, 'Salvar textos'))),
        h('footer', {class: 'rel-rodape'}, h('span', {}, 'Relatório preparado pela Mzen Marketing com os registros de produção da equipe.'), h('img', {src: 'assets/logo.png', alt: 'Mzen'})))));
  };
  desenhar();
  const sel = h('select', {onchange: (e) => { dias = +e.target.value; desenhar(); }}, [7, 15, 30, 60].map((d) => h('option', {value: d, selected: d === 30}, `Últimos ${d} dias`)));
  return casca(nomeCliente(nome), 'Relatório do cliente', [...botoesCliente(nome), botaoPortal(nome), souGestao() ? h('button', {class: 'btn sec', onclick: () => editarEstrategia(nome)}, ic('target', 14), 'Estratégia') : null, sel,
    h('button', {class: 'btn sec', onclick: () => window.print()}, 'Baixar PDF'),
    h('button', {class: 'btn', onclick: () => modalEnvio(nome, dias)}, 'Enviar por e-mail')], h('div', {}, abasCliente(nome, 'relatorio'), conteudo));
}

// Estratégia do cliente: aparece na aba "Nossa jornada" do portal dele
function editarEstrategia(nome) {
  const cli = estado.clientes.find((c) => c.nome === nome) || {};
  const E = cli.estrategia || {};
  const linhas = (xs, f) => (xs || []).map(f).join('\n');
  const area = (id, rot, ajuda, valor, rows = 4) => h('label', {class: 'est-campo'}, h('b', {}, rot), ajuda ? h('small', {class: 'muted'}, ajuda) : null, h('textarea', {id, rows}, valor || ''));
  const separa = (t) => { const i = t.search(/\s[—–-]\s|:\s/); return i < 0 ? [t.trim(), ''] : [t.slice(0, i).trim(), t.slice(i).replace(/^\s*[—–:-]\s*/, '').trim()]; };
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa', style: {maxWidth: '760px'}},
    h('h2', {}, `Estratégia · ${nomeCliente(nome)}`),
    h('p', {class: 'muted'}, 'Aparece para o cliente na aba "Nossa jornada" da área dele. Uma ideia por linha. Campos vazios não aparecem.'),
    area('e-obj', 'Objetivo', 'Uma ou duas frases: o que queremos alcançar juntos.', E.objetivo, 3),
    h('label', {class: 'est-campo'}, h('b', {}, 'Para quem falamos'), h('input', {id: 'e-pub', value: E.publico || ''})),
    area('e-pil', 'Pilares de conteúdo', 'Uma por linha: Nome — por que existe. O portal conta as peças do calendário de cada pilar.', linhas(E.pilares, (x) => x.porque ? `${x.nome} — ${x.porque}` : x.nome), 6),
    area('e-faz', 'O que estamos fazendo', null, linhas(E.fazendo, (x) => x), 5),
    area('e-prox', 'Próximos passos', 'Uma por linha: Quando — o quê (ex.: Janeiro — Newsletter #2).', linhas(E.proximos, (x) => `${x.quando} — ${x.o_que}`), 4),
    area('e-med', 'Como vamos medir', null, linhas(E.medidas, (x) => x), 3),
    h('div', {class: 'linha'}, h('button', {class: 'btn sec', onclick: () => m.remove()}, 'Cancelar'),
      h('button', {class: 'btn', onclick: async (e) => {
        const v = (id) => m.querySelector('#' + id).value, ls = (id) => v(id).split('\n').map((x) => x.trim()).filter(Boolean);
        const est = {...E, objetivo: v('e-obj').trim(), publico: v('e-pub').trim(),
          pilares: ls('e-pil').map((t) => { const [nome2, porque] = separa(t); return {nome: nome2, porque}; }),
          fazendo: ls('e-faz'), proximos: ls('e-prox').map((t) => { const [quando, o_que] = separa(t); return {quando, o_que}; }), medidas: ls('e-med'),
          atualizado_em: new Date().toISOString()};
        if (DEMO) { toast('Modo demonstração: nada foi salvo.'); return; }
        e.target.disabled = true;
        const {error} = await sb.from('clientes').update({estrategia: est}).eq('nome', nome);
        if (error) { toast('Não salvou: ' + error.message); e.target.disabled = false; return; }
        cli.estrategia = est; toast('Estratégia salva. Já aparece na área do cliente.'); m.remove();
      }}, 'Salvar'))));
  document.body.append(m);
}

function modalEnvio(nome, dias) {
  const cli = estado.clientes.find((c) => c.nome === nome) || {};
  const r = L.relatorioCliente(nome, estado.cp, estado.itens, estado.redes, estado.hoje, dias);
  const notas = {destaques: $('#n-dest')?.value, proximos: $('#n-prox')?.value};
  const prev = h('iframe', {style: {width: '100%', height: '320px', border: '1px solid var(--line)', borderRadius: '10px'}});
  const para = h('input', {value: cli.emails || '', placeholder: 'email@cliente.com.br, outro@cliente.com.br', style: {width: '100%'}});
  const zap = h('input', {type: 'checkbox', checked: !!cli.whatsapp, disabled: !cli.whatsapp});
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa', style: {maxWidth: '720px'}},
    h('h2', {}, `Enviar relatório para ${nomeCliente(nome)}`), h('p', {class: 'muted'}, 'Confira a prévia. Nada sai até você clicar em Aprovar e enviar.'),
    h('label', {}, 'E-mail para', para),
    h('label', {style: {display: 'flex', gap: '8px', alignItems: 'center', margin: '10px 0'}}, zap,
      cli.whatsapp ? `Também mandar o link do relatório por WhatsApp (${cli.whatsapp})` : 'WhatsApp: cadastre o número do cliente em Configurações'),
    prev,
    h('div', {class: 'linha'}, h('button', {class: 'btn sec', onclick: () => m.remove()}, 'Cancelar'),
      h('button', {class: 'btn', onclick: async (e) => {
        e.target.disabled = true;
        try {
          await salvar('relatorio_notas', [{cliente: nome, periodo: estado.hoje.slice(0, 7), ...notas}], 'cliente,periodo');
          const j = await chamarApi('/api/enviar-relatorio', {cliente: nome, para: para.value.split(',').filter((x) => x.trim()), whatsapp: zap.checked, dias, periodo: estado.hoje.slice(0, 7)});
          toast(`Relatório enviado (${j.enviados} ${j.enviados === 1 ? 'envio' : 'envios'}).`); m.remove();
        } catch (err) { toast(err.message); e.target.disabled = false; }
      }}, 'Aprovar e enviar'))));
  document.body.append(m);
  prev.srcdoc = htmlRelatorio(r, {nomeExibicao: cli.nome_exibicao, notas, logoUrl: new URL('assets/logo.png', location.href).href});
}

function telaCalendarios() {
  const porCliente = {};
  for (const p of estado.calendario) (porCliente[p.cliente] ||= []).push(p);
  const input = h('input', {type: 'file', accept: '.xlsx', multiple: true, style: {display: 'none'}, onchange: (e) => importarPlanilhas([...e.target.files])});
  return casca('Calendários', 'Programação de conteúdo e aprovação do cliente', [input, h('button', {class: 'btn', onclick: () => input.click()}, '⬆ Importar planilha (.xlsx)')],
    Object.keys(porCliente).length ? h('div', {class: 'grid g3'}, Object.entries(porCliente).map(([c, ps]) => {
      const cont = (s) => ps.filter((p) => p.status === s).length;
      return h('div', {class: 'card cli-card', onclick: () => (location.hash = '#/calendario/' + encodeURIComponent(c))},
        h('div', {class: 'nome'}, nomeCliente(c)), h('div', {class: 'muted'}, `${L.fmtData(ps.map((p) => p.data).sort()[0])} a ${L.fmtData(ps.map((p) => p.data).sort().at(-1))} · ${ps.length} peças`),
        h('div', {class: 'mini'}, h('span', {class: 'tag ok'}, `${cont('aprovado')} aprovadas`), h('span', {class: 'tag warn'}, `${cont('ajuste')} com ajuste`),
          h('span', {class: 'tag'}, `${cont('enviado')} esperando`), h('span', {class: 'tag cinza'}, `${cont('rascunho')} rascunho`)));
    })) : h('div', {class: 'card vazio'}, 'Nenhum calendário ainda. Importe a planilha do mês (aba "Calendário").'));
}

async function importarPlanilhas(arquivos) {
  try {
    const XLSX = await import('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm');
    let total = 0;
    for (const arq of arquivos) {
      const wb = XLSX.read(await arq.arrayBuffer(), {cellDates: true});
      const aba = wb.SheetNames.find((n) => /^calend[áa]rio$/i.test(n.trim())) || wb.SheetNames[0];
      const linhas = XLSX.utils.sheet_to_json(wb.Sheets[aba], {header: 1, raw: true, defval: null});
      const posts = lerCalendario(linhas, arq.name);
      if (!posts.length) { toast(`Não achei a tabela do calendário em ${arq.name}.`); continue; }
      if (!DEMO) await salvar('calendario', posts.map(({status, ...p}) => p), 'id');
      else estado.calendario.push(...posts);
      total += posts.length;
    }
    if (!DEMO) await carregarDados();
    toast(`${total} peças importadas.`); rotear();
  } catch (e) { toast('Erro ao importar: ' + e.message); }
}
export function lerCalendario(linhas, nomeArquivo) {
  const ih = linhas.findIndex((l) => l && l.some((v) => String(v || '').trim().toLowerCase() === 'data') && l.some((v) => /formato/i.test(String(v || ''))));
  if (ih < 0) return [];
  const cab = linhas[ih].map((v) => String(v || '').trim().toLowerCase());
  const col = (re) => cab.findIndex((v) => re.test(v));
  const ci = {semana: col(/^semana|^week/), data: col(/^data$|^date$/), formato: col(/^formato|^format/), publico: col(/^p[úu]blico|^audience/), pilar: col(/^pilar|^pillar/),
    tema: col(/^tema|^topic/), texto: col(/^texto|copy|script/), legenda: col(/^legenda|caption/), hashtags: col(/^hashtag/), obs: col(/^observa|notes/)};
  const titulo = String(linhas[0]?.[0] || nomeArquivo);
  const cli = clienteDoTitulo(titulo + ' ' + nomeArquivo);
  const out = []; const n = {};
  for (const l of linhas.slice(ih + 1)) {
    let d = l[ci.data];
    if (!d) continue;
    if (d instanceof Date) d = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    else if (typeof d === 'number') d = new Date(Math.round((d - 25569) * 864e5)).toISOString().slice(0, 10);
    else if (/^\d{2}\/\d{2}\/\d{4}/.test(d)) d = `${d.slice(6, 10)}-${d.slice(3, 5)}-${d.slice(0, 2)}`;
    else d = String(d).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    const k = cli + '-' + d; n[k] = (n[k] || 0) + 1;
    const v = (i) => (i >= 0 && l[i] != null ? String(l[i]).trim() : null);
    out.push({id: `${cli}-${d}-${n[k]}`.replace(/[^\w-]/g, ''), cliente: cli, data: d, semana: v(ci.semana), formato: v(ci.formato), publico: v(ci.publico), pilar: v(ci.pilar),
      tema: v(ci.tema), texto: v(ci.texto), legenda: v(ci.legenda), hashtags: v(ci.hashtags), observacoes: v(ci.obs), status: 'rascunho'});
  }
  return out;
}
function clienteDoTitulo(t) {
  const s = t.toUpperCase();
  const conhecido = estado.clientes.map((c) => c.nome).find((n) => s.includes(n) || s.includes((nomeCliente(n) || '').toUpperCase()));
  return conhecido || L.cliente(t.split('|')[0].replace(/\.xlsx$/i, '').replace(/_/g, ' '));
}

function telaCalendario(nome) {
  const etapaDe = new Map((estado.cards || []).map((c) => [c.id, c.etapa]));
  // peça do Trello que já foi ao ar não fica parada em "Pediu ajuste" ou "Esperando o cliente"
  const ps = estado.calendario.filter((p) => p.cliente === nome).sort((a, b) => (a.data < b.data ? -1 : 1))
    .map((p) => (String(p.id).startsWith('tr-') && etapaDe.get(p.id.slice(3)) === 'Postado' && p.status !== 'aprovado' ? {...p, status: 'publicado'} : p));
  const semanas = {};
  for (const p of ps) (semanas[p.semana || 'Semana'] ||= []).push(p);
  const badge = {rascunho: ['cinza', 'Rascunho'], enviado: ['', 'Esperando o cliente'], aprovado: ['ok', 'Aprovado'], ajuste: ['warn', 'Pediu ajuste'], publicado: ['ok', 'Publicado']};
  const diaSem = (d) => ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][L.dia(d).getUTCDay()];
  const vista = vistaDe('calendario', 'quadro');
  const cartao = (p) => h('div', {class: 'post', style: {cursor: 'pointer'}, onclick: (e) => { if (!e.target.closest('details')) abrirPeca(p); }},
    h('div', {class: 'topo-p'}, h('span', {class: 'data num'}, `${L.fmtData(p.data)} · ${diaSem(p.data)}`), h('span', {class: 'tag ' + badge[p.status][0]}, badge[p.status][1])),
    h('div', {class: 'tema'}, p.tema), h('div', {class: 'fmt'}, [p.formato, p.pilar, p.publico].filter(Boolean).join(' · ')),
    p.comentario_cliente ? h('div', {class: 'coment'}, h('b', {}, `${p.decidido_por || 'Cliente'}: `), p.comentario_cliente) : null,
    p.texto ? h('details', {}, h('summary', {}, 'Texto da arte'), h('pre', {}, p.texto)) : null,
    p.legenda ? h('details', {}, h('summary', {}, 'Legenda'), h('pre', {}, p.legenda)) : null,
    p.observacoes ? h('details', {}, h('summary', {}, 'Observações'), h('pre', {}, p.observacoes)) : null);
  let vistaCal;
  if (vista === 'quadro') {
    vistaCal = quadro([['rascunho', 'var(--muted2)'], ['enviado', 'var(--azul)'], ['ajuste', 'var(--warn)'], ['aprovado', 'var(--ok)']].map(([st, cor]) => ({titulo: st === 'aprovado' ? 'Aprovado / postado' : badge[st][1], cor, itens: ps.filter((p) => p.status === st || (st === 'aprovado' && p.status === 'publicado'))})),
      (p) => h('div', {class: 'kb-card', style: {cursor: 'pointer'}, title: 'Abrir a arte', onclick: () => abrirPeca(p)},
        h('div', {class: 'm'}, h('span', {class: 'd'}, `${L.fmtData(p.data)} · ${diaSem(p.data)}`), p.formato ? h('span', {class: 'tag cinza'}, p.formato) : null),
        h('div', {class: 't'}, p.tema || 'Peça'),
        p.status === 'publicado' ? h('div', {class: 'm'}, ic('check-check', 13), 'Já postado') : null,
        p.comentario_cliente && p.status === 'ajuste' ? h('div', {class: 'm', style: {color: 'var(--warn)'}}, ic('message-square', 13), p.comentario_cliente.length > 140 ? p.comentario_cliente.slice(0, 140) + '…' : p.comentario_cliente) : null,
        p.decidido_por ? h('div', {class: 'm'}, ic('check', 13), p.decidido_por) : null));
  } else if (vista === 'lista') {
    vistaCal = h('div', {class: 'tabela-lista'}, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Data'), h('th', {}, 'Peça'), h('th', {}, 'Formato'), h('th', {}, 'Status'), h('th', {}, 'Comentário do cliente'))),
      h('tbody', {}, ps.map((p) => h('tr', {}, h('td', {class: 'num'}, `${L.fmtData(p.data)} ${diaSem(p.data)}`), h('td', {class: 'quebra'}, p.tema), h('td', {}, p.formato || '—'),
        h('td', {}, h('span', {class: 'tag ' + badge[p.status][0]}, badge[p.status][1])), h('td', {class: 'quebra'}, p.comentario_cliente || '—'))))));
  } else {
    vistaCal = Object.entries(semanas).map(([s, lista]) => h('section', {class: 'semana'}, h('h4', {}, s), h('div', {class: 'posts'}, lista.map(cartao))));
  }
  const _abas = abasCliente(nome, 'calendario');
  return casca(`Calendário · ${nomeCliente(nome)}`, `${ps.length} peças · ${ps.filter((p) => p.status === 'aprovado').length} aprovadas`, [
      ...botoesCliente(nome), botaoPortal(nome),
      
      h('button', {class: 'btn', onclick: async (e) => {
        e.target.disabled = true;
        try {
          const j = await chamarApi('/api/link-aprovacao', {cliente: nome, periodo: ps[0]?.data?.slice(0, 7)});
          if (!j.pecas) { toast('Nenhuma peça esperando aprovação. No Trello, mova os cards para "Aprovação do Cliente" e gere de novo.'); e.target.disabled = false; return; }
          await navigator.clipboard.writeText(j.url).catch(() => {});
          const cli = estado.clientes.find((c) => c.nome === nome) || {};
          modalTexto('Link de aprovação', 'O cliente aprova ou pede ajuste em cada peça, sem login. Você recebe um e-mail a cada resposta.', j.url,
            cli.whatsapp ? h('button', {class: 'btn ok', onclick: async (ev) => { ev.target.disabled = true; try { await chamarApi('/api/whatsapp', {cliente: nome}); toast('Enviado no WhatsApp do cliente.'); } catch (err) { toast(err.message); ev.target.disabled = false; } }}, 'Enviar por WhatsApp') : null);
          await carregarDados(); rotear();
        } catch (err) { toast(err.message); e.target.disabled = false; }
      }}, 'Enviar para aprovação')],
    _abas,
    h('div', {class: 'vistas-linha'}, alternador('calendario', ['quadro', 'lista', 'cards'], vista),
      h('span', {class: 'resumo num'}, ['rascunho', 'enviado', 'ajuste', 'aprovado'].map((st) => `${ps.filter((p) => p.status === st).length} ${badge[st][1].toLowerCase()}`).join(' · '))),
    vistaCal);
}
function modalTexto(titulo, texto, valor, extra) {
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa'}, h('h2', {}, titulo), h('p', {class: 'muted'}, texto),
    h('input', {value: valor, readonly: true, style: {width: '100%'}, onclick: (e) => e.target.select()}),
    h('div', {class: 'linha'}, extra, h('button', {class: 'btn', onclick: () => { navigator.clipboard.writeText(valor).catch(() => {}); toast('Link copiado.'); m.remove(); }}, 'Copiar link'))));
  document.body.append(m);
}

function telaEnvios() {
  const {cp, hoje} = estado;
  const saude = L.saudeClientes(cp, hoje);
  const iniMes = hoje.slice(0, 7) + '-01';
  const ativos = estado.clientes.filter((c) => c.ativo !== false);
  const enviadosMes = new Set(estado.envios.filter((e) => e.tipo === 'relatorio' && String(e.enviado_em).slice(0, 10) >= iniMes).map((e) => e.cliente));
  const mesAnt = new Date(Date.UTC(+hoje.slice(0, 4), +hoje.slice(5, 7) - 2, 1)).toLocaleDateString('pt-BR', {month: 'long', timeZone: 'UTC'});
  return casca('Relatórios e envios', 'Todo dia 5 você recebe o aviso: revise e envie o relatório do mês de cada cliente', null,
    h('div', {class: 'card'}, h('h2', {}, `Relatórios de ${mesAnt}: ${enviadosMes.size} de ${ativos.length} enviados`),
      h('div', {class: 'barra-rel'}, h('i', {style: {width: (ativos.length ? 100 * enviadosMes.size / ativos.length : 0) + '%'}})),
      h('div', {class: 'acoes-topo', style: {marginTop: '10px'}}, ativos.map((c) => h('a', {class: 'chip ' + (enviadosMes.has(c.nome) ? 'on' : ''), href: '#/cliente/' + encodeURIComponent(c.nome)},
        h('span', {}, enviadosMes.has(c.nome) ? '✅' : '⏳'), h('b', {}, nomeCliente(c.nome)))))),
    h('div', {class: 'card sec'}, h('h2', {}, 'Relatórios prontos para revisar'), h('div', {class: 'sub'}, 'Abra, escreva os destaques e clique em Enviar por e-mail. Nada sai sem a sua aprovação.'),
      h('div', {class: 'tabela'}, h('table', {}, h('thead', {}, h('tr', {}, ['Cliente', 'Entregues 30d', 'Esperando aprovação', 'E-mail', 'WhatsApp', ''].map((t) => h('th', {}, t)))),
        h('tbody', {}, saude.filter((s) => s.cliente !== 'E-MAIL').map((s) => {
          const c = estado.clientes.find((x) => x.nome === s.cliente);
          return h('tr', {}, h('td', {}, h('b', {}, nomeCliente(s.cliente))), h('td', {class: 'num'}, s.entregues), h('td', {class: 'num'}, s.esperando),
            h('td', {class: c?.emails ? '' : 'muted'}, c?.emails || 'cadastre em Configurações'), h('td', {class: c?.whatsapp ? '' : 'muted'}, c?.whatsapp || '—'), h('td', {}, h('a', {class: 'btn sec', href: '#/cliente/' + encodeURIComponent(s.cliente)}, 'Revisar')));
        }))))));
}

// Avisos que não chegaram (e-mail com erro, aviso de celular sem aparelho ativado): últimos 14 dias, agrupados
let falhasCache = null;
function blocoFalhas() {
  if (!souGestao() || DEMO) return null;
  const box = h('div', {class: 'card sec'}, h('h2', {}, ic('alert', 16), 'Avisos que não chegaram'), h('p', {class: 'muted'}, h('i', {class: 'cata'}), ' Carregando…'));
  const desenhar = (rows) => {
    const g = {};
    for (const r of rows) { const k = `${r.canal}|${r.destino}|${r.erro}`; (g[k] ||= {...r, n: 0}).n++; }
    const lista = Object.values(g).sort((a, b) => (a.em < b.em ? 1 : -1));
    box.replaceChildren(h('h2', {}, ic(lista.length ? 'alert' : 'check', 16), 'Avisos que não chegaram'),
      lista.length ? [h('div', {class: 'sub'}, 'Últimos 14 dias. "Celular" sem aparelho: a pessoa precisa abrir o painel no celular e tocar em "Avisos no celular".'),
        h('div', {class: 'tabela-lista'}, h('table', {}, h('tbody', {}, lista.map((r) => h('tr', {},
          h('td', {}, h('span', {class: 'tag ' + (r.canal === 'email' ? 'bad' : 'warn')}, r.canal === 'email' ? 'E-mail' : 'Celular')),
          h('td', {class: 'quebra'}, h('b', {}, r.destino || '—'), h('small', {class: 'muted', style: {display: 'block'}}, `${r.assunto || ''} · ${r.erro || ''}`)),
          h('td', {class: 'r muted', style: {whiteSpace: 'nowrap'}}, `${r.n}× · último ${new Date(r.em).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'})}`))))))]
      : h('p', {class: 'muted'}, 'Nenhuma falha nos últimos 14 dias.'));
  };
  if (falhasCache) desenhar(falhasCache);
  else sb.from('avisos_falhos').select('*').gte('em', new Date(Date.now() - 14 * 864e5).toISOString()).order('em', {ascending: false}).limit(300)
    .then(({data, error}) => { if (error) return box.replaceChildren(h('h2', {}, 'Avisos que não chegaram'), h('p', {class: 'muted'}, /relation|does not exist/.test(error.message) ? 'Falta rodar o SQL 018.' : error.message)); falhasCache = data || []; desenhar(falhasCache); });
  return box;
}

function telaConfig() {
  const linhas = estado.clientes.map((c) => ({...c}));
  const mes = estado.hoje.slice(0, 7) + '-01';
  const redes = ['Instagram', 'LinkedIn', 'Facebook', 'TikTok'];
  const campos = ['seguidores', 'novos_seguidores', 'alcance', 'engajamento', 'posts'];
  const campo = (c, k, ph, w) => h('input', {value: c[k] || '', placeholder: ph, style: {width: w || '100%'}, oninput: (e) => (c[k] = e.target.value)});
  const tab = h('table', {}, h('thead', {}, h('tr', {}, ['Código (Trello)', 'Nome no relatório', 'Contato', 'E-mails', 'WhatsApp', 'Instagram', 'Pasta no Drive', 'Conta a partir de', 'Ativo'].map((t) => h('th', {}, t)))),
    h('tbody', {}, linhas.map((c) => h('tr', {}, h('td', {}, h('b', {}, c.nome)),
      h('td', {}, campo(c, 'nome_exibicao', '', '160px')), h('td', {}, campo(c, 'contato', 'Nome', '110px')),
      h('td', {}, campo(c, 'emails', 'a@cliente.com, b@cliente.com', '220px')), h('td', {}, campo(c, 'whatsapp', '5511999998888', '140px')),
      h('td', {}, campo(c, 'instagram', '@conta', '130px')),
      h('td', {}, campo(c, 'drive_pasta', 'link da pasta do cliente', '200px')),
      h('td', {}, h('input', {type: 'date', value: c.inicio || '', style: {width: '140px'}, oninput: (e) => (c.inicio = e.target.value || null)})),
      h('td', {}, h('input', {type: 'checkbox', checked: c.ativo !== false, onchange: (e) => (c.ativo = e.target.checked)}))))));
  const selCli = h('select', {}, linhas.map((c) => h('option', {value: c.nome}, nomeCliente(c.nome))));
  const grade = h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Rede'), campos.map((c) => h('th', {}, c.replace('_', ' '))))),
    h('tbody', {}, redes.map((r) => h('tr', {'data-rede': r}, h('td', {}, h('b', {}, r)), campos.map((c) => h('td', {}, h('input', {type: 'number', min: 0, 'data-c': c, style: {width: '110px'}})))))));
  const novaPessoa = {email: '', nome: '', papel: ''};
  const equipeBox = h('div', {class: 'card sec'}, h('h2', {}, 'Equipe com acesso ao painel'), h('div', {class: 'sub'}, 'Quem estiver aqui entra no painel com o próprio e-mail.'),
    h('div', {class: 'acoes-topo'}, h('input', {placeholder: 'e-mail', oninput: (e) => (novaPessoa.email = e.target.value.trim())}),
      h('input', {placeholder: 'nome', oninput: (e) => (novaPessoa.nome = e.target.value)}), h('input', {placeholder: 'função', oninput: (e) => (novaPessoa.papel = e.target.value)}),
      h('button', {class: 'btn', onclick: async () => {
        if (!/^[^@\s]+@[^@\s]+$/.test(novaPessoa.email) || !novaPessoa.nome) return toast('Preencha e-mail e nome.');
        try { await salvar('equipe', [novaPessoa], 'email'); if (!DEMO) toast(`${novaPessoa.nome} pode entrar no painel.`); } catch (e) { toast(e.message); }
      }}, 'Dar acesso')));
  const botaoTrello = souGestao() ? h('button', {class: 'btn', onclick: async (e) => {
    const bt = e.currentTarget; bt.disabled = true;
    const janela = window.open('about:blank', '_blank');
    try { const j = await chamarApi('/api/diag?op=trello-autorizar'); if (janela) janela.location = j.url; else location.href = j.url; }
    catch (err) { janela?.close(); toast(err.message); }
    bt.disabled = false;
  }}, ic('link', 14), 'Ligar escrita no Trello') : null;
  return casca('Configurações', 'Clientes, equipe e resultados das redes', [botaoTrello], blocoFalhas(), equipeBox,
    h('div', {class: 'card'}, h('h2', {}, 'Clientes'), h('div', {class: 'sub'}, 'O código precisa ser igual ao nome usado nos cards do Trello.'), h('div', {class: 'tabela'}, tab),
      h('div', {style: {marginTop: '12px'}}, h('button', {class: 'btn', onclick: async () => { try { await salvar('clientes', linhas, 'nome'); if (!DEMO) toast('Clientes salvos.'); } catch (e) { toast(e.message); } }}, 'Salvar clientes'))),
    h('div', {class: 'card sec'}, h('h2', {}, 'Resultados nas redes do mês'), h('div', {class: 'sub'}, `Preencha os números de ${L.fmtData(mes).slice(3)} enquanto o Instagram não está conectado. Eles aparecem no relatório do cliente.`),
      h('div', {class: 'acoes-topo', style: {marginBottom: '10px'}}, 'Cliente', selCli), h('div', {class: 'tabela'}, grade),
      h('div', {style: {marginTop: '12px'}}, h('button', {class: 'btn', onclick: async () => {
        const ls = [...grade.querySelectorAll('tr[data-rede]')].map((tr) => ({cliente: selCli.value, rede: tr.dataset.rede, mes,
          ...Object.fromEntries([...tr.querySelectorAll('input')].map((i) => [i.dataset.c, i.value === '' ? null : +i.value]))}))
          .filter((l) => campos.some((c) => l[c] != null));
        if (!ls.length) return toast('Preencha ao menos um número.');
        try { await salvar('social_metricas', ls, 'cliente,rede,mes'); if (!DEMO) { toast('Resultados salvos.'); await carregarDados(); } } catch (e) { toast(e.message); }
      }}, 'Salvar resultados'))));
}

// ---------------- insights e radar ----------------
function blocoInsights() {
  const xs = L.insights(estado.cp, estado.acoes, estado.itens, estado.hoje);
  if (!xs.length) return h('p', {class: 'muted'}, 'Ainda sem histórico suficiente.');
  return h('div', {class: 'insights'}, xs.map((i) => h('div', {class: 'insight ' + (i.tom || '')}, h('span', {class: 'ic'}, i.icone), h('div', {}, i.texto))));
}
let cacheNoticias = null;
function radarComex(limite = 8) {
  const box = h('div', {class: 'radar'}, h('p', {class: 'muted'}, h('i', {class: 'cata'}), ' Buscando notícias…'));
  const pinta = (itens) => box.replaceChildren(...(itens.length ? itens.slice(0, limite).map((n) => h('a', {class: 'noticia', href: n.link, target: '_blank', rel: 'noopener'},
    h('span', {class: 'tag'}, n.tema), h('div', {class: 't'}, n.titulo), h('div', {class: 'muted f'}, [n.fonte, n.data ? new Date(n.data).toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit'}) : ''].filter(Boolean).join(' · ')))) :
    [h('p', {class: 'muted'}, 'Nenhuma notícia agora.')]));
  if (cacheNoticias) pinta(cacheNoticias);
  else if (DEMO) pinta([]);
  else fetch('/api/noticias').then((r) => r.json()).then((j) => { cacheNoticias = j.itens || []; pinta(cacheNoticias); }).catch(() => pinta([]));
  return box;
}

// ---------------- Jornada da Luana ----------------
function confete(x = innerWidth / 2, y = innerHeight / 3) {
  const cv = h('canvas', {class: 'confete'}); cv.width = innerWidth; cv.height = innerHeight; document.body.append(cv);
  const ctx = cv.getContext('2d'); const cs = ['#7B2BE9', '#4A78E2', '#2DB7E0', '#F5B301', '#FF5C8A'];
  const ps = Array.from({length: 140}, () => ({x, y, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 13 - 3, r: Math.random() * 6 + 3, c: cs[Math.random() * cs.length | 0], a: Math.random() * 6}));
  let t = 0; (function quadro() {
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (const p of ps) { p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.a += 0.2; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 0.6); ctx.restore(); }
    if (++t < 110) requestAnimationFrame(quadro); else cv.remove();
  })();
}
function flutua(el, texto) {
  const r = el.getBoundingClientRect();
  const f = h('div', {class: 'xp-flutua', style: {left: r.left + r.width / 2 + 'px', top: r.top + 'px'}}, texto); document.body.append(f); setTimeout(() => f.remove(), 1400);
}
const chaveFeitas = () => 'missoes-' + estado.hoje;
const feitasHoje = () => { try { return JSON.parse(localStorage.getItem(chaveFeitas()) || '[]'); } catch { return []; } };

function telaLuana() {
  const {cp, acoes, itens, hoje} = estado;
  const j = L.luana(acoes, cp, itens, hoje, 'Luana Brito', estado.fechamentos);
  const feitas = new Set(feitasHoje());
  const pend = j.missoes.filter((m) => !feitas.has(m.id));
  const atrasados = j.semPostar.filter((c) => c.dias_na_etapa > 1).length;
  const nome = souLuana() ? (quemSou().nome || 'Luana').split(' ')[0] : 'Luana';
  const hora = new Date().getHours();
  const saud = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
  const recados = estado.recados.filter((r) => !r.lido_em && (r.para === 'todos' || /luana/i.test(r.para) || r.para === quemSou().email)).slice(0, 5);
  const pctNivel = Math.round(100 * j.noNivel / j.porNivel);
  const maxDia = Math.max(1, ...j.semana.map((d) => d.xp));
  const DS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

  const marcar = (m, botao) => {
    const f = feitasHoje(); if (!f.includes(m.id)) f.push(m.id); localStorage.setItem(chaveFeitas(), JSON.stringify(f));
    const r = botao.getBoundingClientRect(); confete(r.left + r.width / 2, r.top); flutua(botao, `+${m.xp} XP`);
    const card = botao.closest('.missao'); card.classList.add('concluida');
    setTimeout(() => rotear(), 900);
  };
  const missao = (m) => h('div', {class: 'missao ' + m.nivel},
    h('div', {class: 'mi'}, m.icone),
    h('div', {class: 'mc'},
      h('div', {class: 'mt'}, m.nivel === 'chefao' ? h('span', {class: 'chefe'}, 'ATRASADO') : null, m.cliente ? m.titulo.replace(m.cliente, nomeCliente(m.cliente)) : m.titulo),
      h('div', {class: 'muted'}, m.texto),
      m.cards.length ? h('details', {}, h('summary', {}, `Ver ${m.cards.length} ${m.cards.length === 1 ? 'card' : 'cards'}`),
        h('ul', {}, m.cards.slice(0, 15).map((c) => h('li', {}, h('a', {href: c.link, target: '_blank', rel: 'noopener'}, c.card), h('span', {class: 'muted'}, ` · há ${c.dias_na_etapa} ${c.dias_na_etapa === 1 ? 'dia' : 'dias'}`))))) : null),
    h('div', {class: 'mx'}, h('div', {class: 'xp'}, `+${m.xp} XP`),
      m.mensagem ? h('button', {class: 'btn sec', onclick: () => { const ct = estado.clientes.find((c) => c.nome === m.cliente); const txt = m.mensagem.replace(/^Oi!/, ct?.contato ? `Oi, ${ct.contato.split(' ')[0]}!` : 'Oi!');
        navigator.clipboard.writeText(txt).then(() => toast('Mensagem copiada. Cole no WhatsApp do cliente.')); const n = (ct?.whatsapp || '').replace(/\D/g, ''); if (n) window.open(`https://wa.me/${n}?text=${encodeURIComponent(txt)}`, '_blank'); }}, '💬 Mensagem') : null,
      h('button', {class: 'btn ok', onclick: (e) => marcar(m, e.currentTarget)}, 'Feito ✓')));

  const caixaRecado = !souLuana() ? (() => {
    const ativos = estado.recados.filter((r) => !r.lido_em && (r.para === 'todos' || /luana/i.test(r.para)));
    const t = h('textarea', {placeholder: 'Escreva um recado para a Luana. Ele aparece no topo da tela dela.', rows: 2});
    const subst = h('input', {type: 'checkbox', checked: true});
    const apagar = async (ids) => {
      if (DEMO) { estado.recados = estado.recados.filter((r) => !ids.includes(r.id)); return; }
      const {error} = await sb.from('recados').delete().in('id', ids); if (error) throw error;
    };
    const enviar = async () => {
      if (!t.value.trim()) return toast('Escreva o recado primeiro.');
      try {
        if (subst.checked && ativos.length) await apagar(ativos.map((r) => r.id));
        const novo = {para: 'luana', de: (estado.eu?.nome || 'Cilene').split(' ')[0], texto: t.value.trim()};
        if (DEMO) estado.recados.unshift({id: Date.now(), criado_em: new Date().toISOString(), ...novo}); else await salvar('recados', [novo]);
        toast(subst.checked && ativos.length ? 'Recado trocado. A Luana já vê o novo.' : 'Recado enviado para a tela da Luana.');
        if (!DEMO) await carregarDados(); rotear();
      } catch (e) { toast(e.message); }
    };
    return h('div', {class: 'card sec'}, h('h2', {}, 'Recados para a Luana'),
      ativos.length ? h('div', {class: 'recados-ativos'}, h('div', {class: 'sub'}, ativos.length === 1 ? 'Recado que está na tela dela agora:' : `${ativos.length} recados na tela dela agora:`),
        ativos.map((r) => h('div', {class: 'recado-ativo'}, h('div', {class: 'rt'}, r.texto),
          h('div', {class: 'ra'},
            h('button', {class: 'btn sec', onclick: () => { t.value = r.texto; t.focus(); subst.checked = true; }}, '✏️ Editar'),
            h('button', {class: 'btn sec', onclick: async () => { try { await apagar([r.id]); toast('Recado apagado.'); if (!DEMO) await carregarDados(); rotear(); } catch (e) { toast(e.message); } }}, '🗑 Apagar'))))) : h('div', {class: 'sub'}, 'Nenhum recado na tela dela agora.'),
      t,
      h('div', {class: 'recado-envio'},
        ativos.length ? h('label', {class: 'chk'}, subst, ' Substituir o recado anterior') : null,
        h('button', {class: 'btn', onclick: enviar}, 'Enviar recado')));
  })() : null;

  const paraCilene = souLuana() || DEMO ? (() => {
    const meus = estado.recados.filter((r) => r.para === 'gestao' && dataBRT(r.criado_em) === estado.hoje);
    const t = h('textarea', {rows: 2, placeholder: 'Uma anotação, uma dúvida ou algo que a Cilene precisa saber. Chega na hora para ela.'});
    return h('div', {class: 'card sec'}, h('h2', {}, ic('message-square', 16), 'Recado para a Cilene'),
      meus.length ? h('div', {class: 'recados-ativos'}, meus.map((r) => h('div', {class: 'recado-ativo'}, h('div', {class: 'rt'}, r.texto),
        h('span', {class: 'tag ' + (r.lido_em ? 'ok' : 'cinza')}, r.lido_em ? 'Lido' : 'Enviado ' + new Date(r.criado_em).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'}))))) : null,
      t, h('div', {class: 'recado-envio'}, h('span', {class: 'muted f'}, 'Também pode usar o campo de anotações no fechamento do dia.'),
        h('button', {class: 'btn', onclick: async (e) => {
          const texto = t.value.trim(); if (!texto) return toast('Escreva o recado primeiro.');
          if (DEMO) return toast('Modo demonstração: nada foi enviado.');
          e.currentTarget.disabled = true;
          try { await salvar('recados', [{para: 'gestao', de: (estado.eu?.nome || 'Luana').split(' ')[0], texto}]); chamarApi('/api/diag?op=recado-gestao', {texto}).catch(() => null);
            await recarregar('Recado enviado para a Cilene.'); } catch (err) { toast(err.message); e.currentTarget.disabled = false; }
        }}, ic('send', 14), 'Enviar para a Cilene')));
  })() : null;

  return casca(`${saud}, ${nome}! 👋`, `Sua jornada nos últimos 30 dias · dados do Trello de ${L.fmtData(hoje)}`, [h('button', {class: 'btn sec', onclick: sincronizarAgora}, '↻ Atualizar do Trello')],
    recados.length ? h('div', {class: 'recados'}, recados.map((r) => h('div', {class: 'recado'}, h('span', {class: 'pin'}, '📌'),
      h('div', {}, h('b', {}, `Recado de ${r.de || 'Cilene'}`), h('div', {}, r.texto), h('div', {class: 'muted f'}, new Date(r.criado_em).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'}))),
      souLuana() || DEMO ? h('button', {class: 'btn sec', onclick: async () => { if (DEMO) return toast('Modo demonstração.'); await sb.from('recados').update({lido_em: new Date().toISOString()}).eq('id', r.id); await carregarDados(); rotear(); }}, 'Li ✓') : null))) : null,
    bannerAvisos(),
    blocoFaltaPostar(),
    blocoAprovadosLink(),
    h('div', {class: 'grid g2 luana-topo', style: {alignItems: 'start'}},
      h('div', {class: 'card'}, h('h2', {}, ic('flame', 16), `Urgências e missões de hoje (${pend.length})`), h('div', {class: 'sub'}, 'O que está atrasado vem primeiro. Faça no Trello e clique em Feito. O XP de verdade entra na próxima leitura do Trello.'),
        pend.length ? h('div', {class: 'missoes'}, pend.map(missao)) : h('div', {class: 'vitoria'}, h('div', {class: 'trofeu'}, '🏆'), h('b', {}, 'Todas as missões de hoje concluídas!'), h('div', {class: 'muted'}, 'O feed agradece.')),
        feitas.size ? h('p', {class: 'muted f', style: {marginTop: '10px'}}, `${feitas.size} ${feitas.size === 1 ? 'missão concluída' : 'missões concluídas'} hoje. `, h('a', {href: '#', onclick: (e) => { e.preventDefault(); localStorage.removeItem(chaveFeitas()); rotear(); }}, 'desfazer')) : null),
      h('div', {class: 'card'}, h('h2', {}, ic('history', 16), 'Movimentação no Trello'), j.eventos.length ? h('ul', {class: 'eventos'}, j.eventos.map((e) => h('li', {}, h('span', {class: 'xp'}, '+' + e.xp), e.texto,
          h('span', {class: 'muted f'}, ' · ' + new Date(e.data).toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit'}))))) : h('p', {class: 'muted'}, 'Nada ainda nos últimos 30 dias.'))),
    blocoFechamento(),
    paraCilene,
    h('div', {class: 'hero-game'},
      h('div', {class: 'nivel'}, h('div', {class: 'medalha'}, h('span', {}, j.nivel)), h('div', {},
        h('div', {class: 'nv'}, 'Nível ' + j.nivel), h('div', {class: 'nn'}, j.nomeNivel),
        h('div', {class: 'barra'}, h('i', {style: {'--w': pctNivel + '%'}})),
        h('div', {class: 'muted f'}, j.proxNivel ? `${j.noNivel} / ${j.porNivel} XP para virar ${j.proxNivel}` : 'Nível máximo! 👑'))),
      h('div', {class: 'stat'}, h('div', {class: 'sv'}, '🔥 ' + j.seq), h('div', {class: 'sl'}, j.seq === 1 ? 'dia seguido' : 'dias seguidos')),
      h('div', {class: 'stat'}, h('div', {class: 'sv'}, '⭐ ' + j.xp), h('div', {class: 'sl'}, 'XP em 30 dias')),
      h('div', {class: 'stat'}, h('div', {class: 'sv ' + (atrasados ? 'bad' : 'ok')}, (atrasados ? '⚠️ ' : '✅ ') + atrasados), h('div', {class: 'sl'}, 'aprovados atrasados'))),
    blocoCarteira(),
    blocoConferencia(),
    h('div', {class: 'grid g2 sec', style: {alignItems: 'start'}},
      h('div', {class: 'card'}, h('h2', {}, 'XP da semana'), h('div', {class: 'semana-xp'}, j.semana.map((d, i) => h('div', {class: 'col'},
          h('span', {class: 'n'}, d.xp || ''), h('b', {style: {'--h': Math.max(4, 90 * d.xp / maxDia) + 'px', animationDelay: i * 70 + 'ms'}}), h('span', {}, DS[L.dia(d.dia).getUTCDay()]))))),
      h('div', {class: 'card'}, h('h2', {}, 'Conquistas'), h('div', {class: 'conquistas'}, j.conquistas.map((c) => h('div', {class: 'conq ' + (c.ok ? 'on' : ''), title: c.desc},
          h('div', {class: 'ci'}, c.icone), h('b', {}, c.nome), h('div', {class: 'muted f'}, c.desc)))))),
    h('div', {class: 'card sec'}, h('h2', {}, 'Radar Comex 📡'), h('div', {class: 'sub'}, 'O que está acontecendo no comércio exterior. Bom para pauta e para puxar assunto com o cliente.'), radarComex(10)),
    caixaRecado,
    h('details', {class: 'card sec regras'}, h('summary', {}, 'Como ganho XP?'),
      h('ul', {}, h('li', {}, `+${L.XP.post} XP por post publicado (card em Postados)`), h('li', {}, `+${L.XP.rapido} XP de bônus se postar até 1 dia depois da aprovação`),
        h('li', {}, `+${L.XP.envio} XP por peça enviada para aprovação do cliente`), h('li', {}, `+${L.XP.checklist} XP por item do checklist MZEN concluído`),
        h('li', {}, 'Os níveis sobem com o XP dos últimos 30 dias. Ficar parada faz o nível cair, então mantenha a sequência 🔥'))));
}

function blocoCarteira() {
  const cs = L.carteira(estado.cp, estado.redes, estado.hoje, estado.posts, inicios());
  const emDia = cs.filter((c) => c.status === 'Em dia').length;
  const media = cs.length ? Math.round(cs.reduce((m, c) => m + c.nota, 0) / cs.length) : 0;
  const cor = {'Em dia': 'var(--ok)', 'Atenção': 'var(--warn)', 'Crítico': 'var(--bad)'};
  const fmtN = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR'));
  const varia = (a, b, k) => { if (!a || !b || a[k] == null || !b[k]) return null; const v = Math.round(100 * (a[k] - b[k]) / b[k]); return h('span', {class: v >= 0 ? 'ok' : 'bad'}, ` ${v >= 0 ? '▲' : '▼'}${Math.abs(v)}%`); };
  return h('div', {class: 'card sec'},
    h('div', {class: 'carteira-topo'}, h('div', {}, h('h2', {}, 'Sua carteira de clientes'),
      h('div', {class: 'sub'}, 'Como cada cliente está sendo atendido. A nota cai com aprovado sem postar, peça parada com o cliente e muitos dias sem post.')),
      h('div', {class: 'placar'}, h('div', {}, h('b', {class: 'num'}, `${emDia}/${cs.length}`), h('span', {}, 'clientes em dia')), h('div', {}, h('b', {class: 'num'}, media), h('span', {}, 'nota média')))),
    h('div', {class: 'carteira'}, cs.map((c, i) => h('div', {class: 'cli-saude', style: {'--c': cor[c.status], animationDelay: i * 40 + 'ms'}},
      h('div', {class: 'cab'}, h('div', {}, h('b', {}, nomeCliente(c.cliente)), c.inicio ? h('div', {class: 'muted f'}, `desde ${L.fmtData(c.inicio)}`) : null), h('div', {class: 'nota', title: 'Nota de atendimento (0 a 100)'}, c.nota)),
      h('div', {class: 'barrinha'}, h('i', {style: {'--w': c.nota + '%'}})),
      h('ul', {},
        h('li', {}, h('span', {}, c.ig30 != null ? 'Postados no Trello (30d)' : 'Posts em 30 dias'), h('b', {}, c.p30)),
        c.ig30 != null ? h('li', {}, h('span', {}, 'No ar no Instagram (30d)'), h('b', {class: c.p30 - c.ig30 >= 3 || c.ig30 < 8 ? 'bad' : 'ok'}, c.ig30)) : null,
        h('li', {}, h('span', {}, 'Último post'), h('b', {class: c.semPost > 7 ? 'bad' : ''}, c.ultimo ? (c.semPost === 0 ? 'hoje' : `há ${c.semPost} ${c.semPost === 1 ? 'dia' : 'dias'}`) : '—')),
        h('li', {}, h('span', {}, 'Aprovados sem postar'), h('b', {class: c.atrasoPost ? 'bad' : ''}, c.semPostar)),
        h('li', {}, h('span', {}, 'Esperando o cliente'), h('b', {class: c.maxEsp > 7 ? 'bad' : c.maxEsp > 3 ? 'warn' : ''}, c.esperando ? `${c.esperando} (até ${c.maxEsp}d)` : 0)),
        c.ig ? h('li', {}, h('span', {}, 'Instagram (mês)'), h('b', {}, `${fmtN(c.ig.seguidores)} seg.`, varia(c.ig, c.igAnterior, 'seguidores'))) : null,
        c.ig?.alcance != null ? h('li', {}, h('span', {}, 'Alcance (mês)'), h('b', {}, fmtN(c.ig.alcance), varia(c.ig, c.igAnterior, 'alcance')))
          : c.ig?.engajamento != null ? h('li', {}, h('span', {}, 'Curtidas + coment. (mês)'), h('b', {}, fmtN(c.ig.engajamento), varia(c.ig, c.igAnterior, 'engajamento'))) : null),
      h('div', {class: 'dica'}, '👉 ' + c.dica)))),
    !estado.redes.length ? h('p', {class: 'muted f', style: {marginTop: '10px'}}, 'Os números do Instagram (seguidores e alcance) aparecem aqui assim que as contas forem conectadas no Windsor.') : null);
}

function blocoConferencia() {
  const cf = L.conferencia(estado.cp, estado.posts, estado.hoje, inicios());
  if (!cf.length) return h('div', {class: 'card sec'}, h('h2', {}, 'Trello × Instagram de verdade'), h('p', {class: 'muted'}, 'Aparece assim que os Instagrams dos clientes estiverem conectados no Windsor e o painel atualizar.'));
  const fmtT = (o) => Object.entries(o).map(([k, v]) => `${v} ${k}`).join(' · ') || '—';
  return h('div', {class: 'card sec'}, h('h2', {}, 'Trello × Instagram de verdade (30 dias)'),
    h('div', {class: 'sub'}, 'O Trello mostra o que foi marcado como postado; o Instagram mostra o que de fato foi ao ar no feed (stories não entram). Comparo por dia, porque um carrossel pode ter vários cards de arte. Dia marcado sem post = publicado em outra rede, agendado e não saiu, ou card movido sem postar.'),
    h('div', {class: 'tabela'}, h('table', {}, h('thead', {}, h('tr', {}, ['Cliente', 'Trello (postado)', 'Instagram (no ar)', 'Por semana (4 sem.)', 'Último post', 'Formatos no ar', 'Média curt.+coment.', ''].map((t, i) => h('th', {class: [1, 2, 6].includes(i) ? 'r' : null}, t)))),
      h('tbody', {}, cf.map((c) => {
        const max = Math.max(1, ...c.semanas);
        const linha = h('tr', {class: c.alerta ? 'linha-alerta' : ''},
          h('td', {}, h('b', {}, nomeCliente(c.cliente)), c.inicio ? h('div', {class: 'muted f'}, `conta a partir de ${L.fmtData(c.inicio)}`) : null, c.alerta ? h('div', {class: 'bad f'}, '⚠️ ' + c.alerta) : null),
          h('td', {class: 'r num'}, c.diasTrello, h('div', {class: 'muted f'}, `dias · ${c.trello} cards`)),
          h('td', {class: 'r num ' + (c.dif || c.instagram < 8 ? 'bad' : 'ok')}, h('b', {}, c.instagram), h('div', {class: 'muted f'}, 'posts')),
          h('td', {}, h('div', {class: 'semanas'}, c.semanas.map((n, i) => h('div', {title: `${n} na semana`}, h('i', {style: {height: Math.max(3, 26 * n / max) + 'px'}}), h('span', {}, n))))),
          h('td', {class: 'num ' + (c.diasSem > 3 ? 'bad' : '')}, c.ultimo ? (c.diasSem === 0 ? 'hoje' : `há ${c.diasSem}d`) : '—'),
          h('td', {class: 'f'}, fmtT(c.porTipoIg)), h('td', {class: 'r num'}, c.mediaEngaj ?? '—'),
          h('td', {}, c.posts.length ? h('details', {}, h('summary', {}, 'ver posts'), h('ul', {class: 'lista-posts'}, c.posts.map((p) => h('li', {},
            h('a', {href: p.link, target: '_blank', rel: 'noopener'}, `${L.fmtData(p.data)} · ${p.tipo}`), ' ', h('span', {class: 'muted'}, (p.legenda || '').slice(0, 60)))))) : null));
        return linha;
      })))));
}

// ---------------- Fechamento do dia (Luana) ----------------
const STATUS_CK = [['postado', '✅ Postado'], ['reagendado', '⏭️ Reagendado'], ['nao_saiu', '❌ Não saiu']];
function blocoFechamento() {
  const hoje = estado.hoje;
  const prev = L.previstosDoDia(estado.cp, estado.calendario, estado.posts, hoje);
  const jaFech = estado.fechamentos.find((f) => f.data === hoje && f.pessoa === 'Luana');
  const ck = Object.fromEntries(estado.checkins.filter((c) => c.data === hoje && c.pessoa === 'Luana').map((c) => [c.ref, {...c}]));
  const txt = {feito: jaFech?.feito || '', bloqueios: jaFech?.bloqueios || '', amanha: jaFech?.amanha || '', obs: jaFech?.obs || ''};
  const hora = +new Date().toLocaleString('en-US', {timeZone: 'America/Sao_Paulo', hour: 'numeric', hour12: false});
  const urgente = !jaFech && hora >= 16;
  const item = (i) => {
    const c = (ck[i.ref] ||= {ref: i.ref, cliente: i.cliente, descricao: i.descricao, status: null, link: '', nota: ''});
    const botoes = h('div', {class: 'ck-botoes'}, STATUS_CK.map(([v, t]) => h('button', {class: 'ck ' + (c.status === v ? 'on ' + v : ''), onclick: (e) => {
      c.status = v; e.currentTarget.parentNode.querySelectorAll('.ck').forEach((b) => (b.className = 'ck')); e.currentTarget.className = 'ck on ' + v; }}, t)));
    return h('div', {class: 'ck-item' + (i.atrasado ? ' atrasado' : '')},
      h('div', {class: 'ck-info'}, h('b', {}, nomeCliente(i.cliente)), ' · ', i.formato || '', i.atrasado ? h('span', {class: 'tag bad'}, `atrasado desde ${L.fmtData(i.data)}`) : null,
        h('div', {class: 'muted f'}, i.descricao || '', ' · ', i.etapa), i.ig ? h('div', {class: 'ok f'}, `✓ O Instagram já mostra ${i.ig} ${i.ig === 1 ? 'post' : 'posts'} de hoje desse cliente`) : null),
      botoes,
      h('input', {placeholder: 'link do post ou motivo (se não saiu)', value: c.link || c.nota || '', oninput: (e) => { const v = e.target.value; if (/^https?:/.test(v)) { c.link = v; c.nota = ''; } else { c.nota = v; c.link = ''; } }}));
  };
  const area = (k, t, ph) => h('label', {}, h('span', {}, t), h('textarea', {rows: 2, placeholder: ph, oninput: (e) => (txt[k] = e.target.value)}, txt[k]));
  return h('div', {class: 'card fechamento' + (urgente ? ' urgente' : '') + (jaFech ? ' feito' : '')},
    h('div', {class: 'fech-topo'}, h('div', {}, h('h2', {}, jaFech ? '✅ Dia fechado' : '📋 Fechamento do dia'),
      h('div', {class: 'sub'}, jaFech ? `Enviado às ${new Date(jaFech.enviado_em).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'})}. Pode atualizar e reenviar se mudar algo.`
        : 'Antes de sair (até 17h30): marque o que foi ao ar, o que travou e a prioridade de amanhã. Vai direto para a Cilene. Às 18h45 o painel confere com o Instagram e avisa a Cilene se o dia não foi fechado.')),
      h('div', {class: 'xp'}, '+10 XP')),
    prev.length ? h('div', {class: 'ck-lista'}, prev.map(item)) : h('p', {class: 'muted'}, 'Nada com data de hoje nem aprovado esperando postagem. 👏'),
    h('div', {class: 'form duas', style: {marginTop: '12px'}}, area('feito', 'O que eu fiz hoje', 'ex.: postei Feaduaneiros, cobrei First, mandei 3 peças da Tauri para aprovação'),
      area('bloqueios', 'O que travou / preciso de ajuda', 'ex.: cliente X não responde, vídeo da Ocana ainda na edição'), area('amanha', 'Prioridade de amanhã', 'as 3 coisas mais importantes'),
      area('obs', 'Anotações e observações para a Cilene', 'ex.: a Monnike comentou que quer mudar o tom; ideia de pauta para a Tauri; preciso de uma decisão sobre…')),
    h('div', {style: {marginTop: '12px', display: 'flex', gap: '8px', alignItems: 'center'}},
      h('button', {class: 'btn ok', onclick: async (e) => {
        const faltam = prev.filter((i) => !ck[i.ref]?.status).length;
        if (faltam) { toast(`Marque as ${faltam} peças antes de enviar (postado, reagendado ou não saiu).`); return; }
        if (!txt.feito.trim()) return toast('Escreva rapidinho o que você fez hoje.');
        if (DEMO) return toast('Modo demonstração: nada foi enviado.');
        e.target.disabled = true; e.target.textContent = 'Enviando…';
        try {
          const linhas = Object.values(ck).filter((c) => c.status).map((c) => ({data: hoje, pessoa: 'Luana', ref: c.ref, cliente: c.cliente, descricao: c.descricao, status: c.status, link: c.link || null, nota: c.nota || null}));
          if (linhas.length) await salvar('checkins', linhas, 'data,pessoa,ref');
          await salvar('fechamentos', [{data: hoje, pessoa: 'Luana', feito: txt.feito, bloqueios: txt.bloqueios || null, amanha: txt.amanha || null, obs: txt.obs || null, enviado_em: new Date().toISOString()}], 'data,pessoa');
          await chamarApi('/api/fechamento', {data: hoje, pessoa: 'Luana'});
          confete(); await recarregar('Dia fechado! A Cilene recebeu o seu fechamento. 💜');
        } catch (err) { toast(err.message); e.target.disabled = false; e.target.textContent = 'Enviar fechamento'; }
      }}, jaFech ? 'Reenviar fechamento' : 'Enviar fechamento'),
      urgente ? h('span', {class: 'bad f'}, '⏰ Já passou das 16h e o dia ainda não foi fechado') : null));
}

// Recados da Luana (e da equipe) para a gestão, ainda não lidos
function recadosDaEquipe() {
  if (!souGestao() && !DEMO) return null;
  const novos = estado.recados.filter((r) => r.para === 'gestao' && !r.lido_em);
  if (!novos.length) return null;
  return h('div', {class: 'card recados-gestao'}, h('h2', {}, ic('message-square', 16), `Recados da equipe (${novos.length})`),
    novos.map((r) => h('div', {class: 'rg'}, avatar(r.de || 'Equipe'), h('div', {class: 'rg-t'}, h('div', {}, h('b', {}, r.de || 'Equipe'), h('span', {class: 'muted f num'}, ' · ' + new Date(r.criado_em).toLocaleString('pt-BR', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}))), h('div', {}, r.texto)),
      h('button', {class: 'btn sec', onclick: async () => { if (DEMO) return toast('Modo demonstração.'); await sb.from('recados').update({lido_em: new Date().toISOString()}).eq('id', r.id); await recarregar(); }}, ic('check', 14), 'Li'))));
}

// Resumo do dia: tudo que aconteceu num dia, em linguagem simples
let diaResumo = null;
function resumoDoDia() {
  const hoje = estado.hoje; const d = diaResumo || hoje;
  const [linha] = L.diario(estado.fechamentos, estado.checkins, estado.posts, estado.cp, estado.calendario, d, 1);
  const f = estado.fechamentos.find((x) => x.data === d && x.pessoa === 'Luana');
  const ck = estado.checkins.filter((x) => x.data === d && x.pessoa === 'Luana');
  const prevHoje = d === hoje ? L.previstosDoDia(estado.cp, estado.calendario, estado.posts, hoje) : null;
  const previstos = prevHoje ? prevHoje.length : linha?.previstos || 0;
  const grupo = (teste) => { const v = new Map(); for (const a of estado.acoes.filter((a) => a.data && dataBRT(a.data) === d && teste(a))) v.set(a.card_id, a); return [...v.values()]; };
  const mov = [
    ['Novas demandas', 'plus', grupo((a) => a.tipo === 'criar' || (a.para_lista === 'Demandas' && a.de_lista !== 'Demandas'))],
    ['Foram para o cliente aprovar', 'send', grupo((a) => a.para_lista === 'Aprovação do Cliente')],
    ['Cliente aprovou', 'circle-check', grupo((a) => /^Aprovad/.test(a.para_lista || ''))],
    ['Voltaram para ajuste', 'refresh', grupo((a) => /^Ajustes/.test(a.para_lista || ''))],
    ['Agendadas', 'calendar', grupo((a) => a.para_lista === 'Agendado')],
    ['Marcadas como postadas', 'check-check', grupo((a) => /^Postados/.test(a.para_lista || ''))]];
  const resp = estado.calendario.filter((p) => p.decidido_em && dataBRT(p.decidido_em) === d);
  const recs = estado.recados.filter((r) => r.para === 'gestao' && dataBRT(r.criado_em) === d);
  const ds = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][L.dia(d).getUTCDay()];
  const ir = (n) => { let x = L.mais(d, n); while ([0, 6].includes(L.dia(x).getUTCDay())) x = L.mais(x, n); if (x > hoje) return; diaResumo = x === hoje ? null : x; rotear(); };
  const pill = f ? h('span', {class: 'tag ok'}, ic('check', 12), `Dia fechado às ${new Date(f.enviado_em).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'})}`)
    : d === hoje ? h('span', {class: 'tag warn'}, ic('clock', 12), 'Ainda não fechou o dia') : h('span', {class: 'tag bad'}, ic('circle-x', 12), 'Não fechou o dia');
  const st = (n, t, cls) => h('div', {class: 'rs-n ' + (cls || '')}, h('b', {class: 'num'}, n), h('span', {}, t));
  const frase = [];
  if (linha) {
    frase.push(`${previstos} ${previstos === 1 ? 'peça prevista' : 'peças previstas'} para o dia`);
    if (ck.length) frase.push(`a Luana marcou ${linha.postadosDeclarados} como postadas${linha.reagendados ? `, ${linha.reagendados} reagendadas` : ''}${linha.naoSaiu ? ` e ${linha.naoSaiu} que não saíram` : ''}`);
    frase.push(linha.noAr ? `o Instagram mostra ${linha.noAr} ${linha.noAr === 1 ? 'post' : 'posts'} no ar (${linha.clientesNoAr.map(nomeCliente).join(', ')})` : 'o Instagram ainda não mostra posts do dia');
  }
  return h('div', {class: 'card resumo-dia'},
    h('div', {class: 'rs-topo'},
      h('div', {class: 'rs-nav'}, h('button', {class: 'ic-btn', title: 'Dia anterior', onclick: () => ir(-1)}, ic('chevron-left')),
        h('div', {}, h('h2', {}, d === hoje ? 'Resumo de hoje' : `Resumo de ${ds}`), h('div', {class: 'muted f num'}, `${ds}, ${L.fmtData(d)}`)),
        h('button', {class: 'ic-btn', title: 'Próximo dia', disabled: d >= hoje, onclick: () => ir(1)}, ic('chevron-right'))),
      pill),
    frase.length ? h('p', {class: 'rs-frase'}, frase.join('; ') + '.') : null,
    h('div', {class: 'rs-nums'}, st(previstos, 'previstas'), st(linha?.postadosDeclarados || 0, 'postadas', 'ok'), st(linha?.reagendados || 0, 'reagendadas', 'warn'), st(linha?.naoSaiu || 0, 'não saíram', linha?.naoSaiu ? 'bad' : ''), st(linha?.noAr || 0, 'no ar no Instagram')),
    f?.obs || recs.length ? h('div', {class: 'rs-obs'}, h('div', {class: 'rs-l'}, ic('message-square', 14), 'Anotações da Luana para você'),
      f?.obs ? h('p', {}, f.obs) : null, recs.map((r) => h('p', {}, h('span', {class: 'muted num'}, new Date(r.criado_em).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'}) + ' · '), r.texto))) : null,
    f ? h('div', {class: 'rs-txt'},
      h('div', {}, h('div', {class: 'rs-l'}, 'O que ela fez'), h('p', {}, f.feito || '—')),
      h('div', {}, h('div', {class: 'rs-l'}, 'O que travou'), h('p', {}, f.bloqueios || '—')),
      h('div', {}, h('div', {class: 'rs-l'}, 'Prioridade do dia seguinte'), h('p', {}, f.amanha || '—'))) : null,
    h('div', {class: 'rs-l', style: {marginTop: '12px'}}, 'Movimento no Trello'),
    h('div', {class: 'rs-mov'}, mov.map(([t, i, lista]) => h('details', {class: 'rs-m' + (lista.length ? '' : ' zero')},
      h('summary', {}, ic(i, 14), h('span', {}, t), h('b', {class: 'num'}, lista.length)),
      lista.length ? h('ul', {}, lista.slice(0, 15).map((a) => h('li', {}, a.card_nome || 'card', h('span', {class: 'muted'}, ' · ' + (a.pessoa || '')))) ) : null))),
    resp.length ? [h('div', {class: 'rs-l', style: {marginTop: '12px'}}, 'Respostas dos clientes no link'),
      h('div', {class: 'rs-mov'}, [...new Set(resp.map((p) => p.cliente))].map((c) => { const r = resp.filter((p) => p.cliente === c);
        return h('div', {class: 'rs-m'}, h('div', {class: 'rs-cli'}, h('b', {}, nomeCliente(c)), h('span', {class: 'muted'}, ` · ${r.filter((p) => p.status === 'aprovado').length} aprovadas · ${r.filter((p) => p.status === 'ajuste').length} com ajuste`))); }))] : null,
    ck.length ? h('details', {class: 'rs-ck'}, h('summary', {}, `Peça a peça (${ck.length})`), h('ul', {}, ck.map((c) => h('li', {}, (STATUS_CK.find(([v]) => v === c.status) || [, c.status])[1], ' · ', nomeCliente(c.cliente || ''), ' · ', c.descricao || '', c.nota ? ` (${c.nota})` : '', c.link ? [' · ', h('a', {href: c.link, target: '_blank', rel: 'noopener'}, 'ver post')] : null)))) : null);
}

function telaDiario() {
  const INICIO = '2026-12-03'; // dia em que o fechamento passou a existir
  const dias = L.diario(estado.fechamentos, estado.checkins, estado.posts, estado.cp, estado.calendario, estado.hoje, 21).filter((d) => DEMO || d.data >= INICIO);
  const fechados = dias.filter((d) => d.fechamento).length;
  const prev = L.previstosDoDia(estado.cp, estado.calendario, estado.posts, estado.hoje);
  return casca('Resumo do dia', 'O que aconteceu em cada dia: o que a Luana fez, o que andou no Trello e o que foi ao ar', [h('a', {class: 'btn sec', href: '#/luana'}, 'Ver a tela da Luana')],
    recadosDaEquipe(), resumoDoDia(),
    h('div', {class: 'grid g4 sec'},
      kpi('Dias fechados', `${fechados}/${dias.length}`, 'dias úteis desde que o fechamento começou', 'var(--grad)', fechados < dias.length ? 'warn' : 'ok'),
      kpi('Hoje', prev.length, prev.filter((i) => i.atrasado).length + ' atrasados de outros dias', 'var(--warn)'),
      kpi('Declarou "não saiu"', dias.reduce((a, d) => a + d.naoSaiu, 0), 'peças nas últimas 3 semanas', 'var(--bad)'),
      kpi('Posts no ar (Instagram)', dias.reduce((a, d) => a + d.noAr, 0), 'nos clientes conectados, mesmo período', 'var(--ok)')),
    h('div', {class: 'card sec'}, h('h2', {}, 'Últimas 3 semanas'), h('div', {class: 'sub'}, 'Dia sem fechamento = vermelho. Você também recebe isso por e-mail todo dia útil às 18h45.'),
      h('div', {class: 'diario'}, dias.map((d) => h('div', {class: 'dia-linha ' + (d.fechamento ? 'ok' : d.data === estado.hoje ? 'hoje' : 'falta')},
        h('div', {class: 'dl-data'}, h('b', {}, L.fmtData(d.data)), h('span', {}, ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][L.dia(d.data).getUTCDay()])),
        h('div', {class: 'dl-st'}, d.fechamento ? `✅ fechado às ${new Date(d.fechamento.enviado_em).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'})}` : d.data === estado.hoje ? '⏳ ainda não fechou' : '❌ não fechou'),
        h('div', {class: 'dl-num'}, h('span', {}, `${d.previstos} previstos`), h('span', {}, `${d.postadosDeclarados} declarados postados`), d.naoSaiu ? h('span', {class: 'bad'}, `${d.naoSaiu} não saíram`) : null,
          h('span', {class: d.noAr ? 'ok' : 'muted'}, `${d.noAr} no ar no Instagram${d.clientesNoAr.length ? ' (' + d.clientesNoAr.map(nomeCliente).join(', ') + ')' : ''}`)),
        d.fechamento ? h('details', {class: 'dl-txt'}, h('summary', {}, 'ver o que ela escreveu'),
          h('p', {}, h('b', {}, 'Fiz: '), d.fechamento.feito || '—'), d.fechamento.bloqueios ? h('p', {}, h('b', {}, 'Travou: '), d.fechamento.bloqueios) : null, d.fechamento.amanha ? h('p', {}, h('b', {}, 'Amanhã: '), d.fechamento.amanha) : null,
          d.checkins.length ? h('ul', {}, d.checkins.map((c) => h('li', {}, (STATUS_CK.find(([v]) => v === c.status) || [, c.status])[1], ' · ', nomeCliente(c.cliente || ''), ' · ', c.descricao || '', c.nota ? ` (${c.nota})` : '', c.link ? [' · ', h('a', {href: c.link, target: '_blank', rel: 'noopener'}, 'link')] : null))) : null) : null)))),
    blocoConferencia());
}

// ---------------- Conciliação Trello × Instagram ----------------
const ST_CONC = {
  conferido: ['ok', '✅ Conferido', 'Card postado e o post está no Instagram'],
  postado_sem_post: ['bad', '❓ Postado sem post', 'Card em Postados, mas o post não aparece no Instagram'],
  aprovado_nao_saiu: ['bad', '❌ Aprovado e não saiu', 'Cliente aprovou e não foi ao ar'],
  no_ar_sem_mover: ['warn', '↪️ No ar, card parado', 'O post saiu, mas o card não foi movido'],
  post_sem_card: ['warn', '➕ Post sem card', 'Saiu no Instagram sem card com data no Trello'],
  stories: ['cinza', '👁️ Stories', 'Não aparece nos dados do Instagram'],
  agendado: ['', '🗓️ Agendado', 'Agendado para frente'],
};
let filtroConc = {cliente: '', status: '', dias: 30};
function telaConciliacao() {
  const r = L.conciliacao(estado.cp, estado.posts, estado.hoje, {dias: filtroConc.dias, inicios: inicios()});
  const R = r.resumo(filtroConc.cliente || null);
  const taxa = R.total ? Math.round(100 * R.conferido / R.total) : null;
  const itens = r.itens.filter((x) => (!filtroConc.cliente || x.cliente === filtroConc.cliente) && (!filtroConc.status || x.status === filtroConc.status));
  const chip = (st, n) => h('button', {class: 'chip ' + (filtroConc.status === st ? 'on' : ''), onclick: () => { filtroConc.status = filtroConc.status === st ? '' : st; rotear(); }},
    h('span', {class: 'tag ' + ST_CONC[st][0]}, ST_CONC[st][1]), h('b', {}, n));
  const porCli = r.clientes.map((c) => ({c, ...r.resumo(c)})).sort((a, b) => (b.postado_sem_post + b.aprovado_nao_saiu) - (a.postado_sem_post + a.aprovado_nao_saiu));
  return casca('Conciliação Trello × Instagram', `Card a card: o que o Trello diz × o que foi ao ar · últimos ${filtroConc.dias} dias`, [
      h('select', {onchange: (e) => { filtroConc.dias = +e.target.value; rotear(); }}, [15, 30, 60].map((d) => h('option', {value: d, selected: d === filtroConc.dias}, `${d} dias`))),
      h('select', {onchange: (e) => { filtroConc.cliente = e.target.value; rotear(); }}, h('option', {value: ''}, 'Todos os clientes'), r.clientes.map((c) => h('option', {value: c, selected: c === filtroConc.cliente}, nomeCliente(c)))),
      h('button', {class: 'btn sec', onclick: sincronizarAgora}, '↻ Atualizar')],
    h('div', {class: 'grid g4'},
      kpi('Conciliado', taxa == null ? '—' : taxa + '%', `${R.conferido} de ${R.total} cards batem com um post`, 'var(--grad)', taxa != null && taxa < 70 ? 'warn' : 'ok'),
      kpi('Postado sem post', R.postado_sem_post, 'marcados como postados que não achei no ar', 'var(--bad)', R.postado_sem_post ? 'bad' : ''),
      kpi('Aprovado e não saiu', R.aprovado_nao_saiu, 'o cliente aprovou e não foi ao ar', 'var(--bad)', R.aprovado_nao_saiu ? 'bad' : ''),
      kpi('Post sem card', R.post_sem_card, 'saiu no Instagram fora do Trello', 'var(--warn)', R.post_sem_card ? 'warn' : '')),
    !filtroConc.cliente ? h('div', {class: 'card sec'}, h('h2', {}, 'Por cliente'), h('div', {class: 'tabela'}, h('table', {}, h('thead', {}, h('tr', {}, ['Cliente', 'Conferidos', 'Postado sem post', 'Aprovado e não saiu', 'No ar, card parado', 'Post sem card', 'Stories'].map((t, i) => h('th', {class: i ? 'r' : null}, t)))),
      h('tbody', {}, porCli.map((x) => h('tr', {class: 'clica', onclick: () => { filtroConc.cliente = x.c; rotear(); }}, h('td', {}, h('b', {}, nomeCliente(x.c))),
        h('td', {class: 'r num ok'}, x.conferido), h('td', {class: 'r num ' + (x.postado_sem_post ? 'bad' : '')}, x.postado_sem_post), h('td', {class: 'r num ' + (x.aprovado_nao_saiu ? 'bad' : '')}, x.aprovado_nao_saiu),
        h('td', {class: 'r num'}, x.no_ar_sem_mover), h('td', {class: 'r num'}, x.post_sem_card), h('td', {class: 'r num muted'}, x.stories))))))) : null,
    h('div', {class: 'card sec'}, h('h2', {}, filtroConc.cliente ? nomeCliente(filtroConc.cliente) : 'Card a card'),
      h('div', {class: 'chips'}, Object.keys(ST_CONC).filter((st) => st !== 'agendado' || R.agendado).map((st) => chip(st, st === 'aprovado_nao_saiu' ? R.aprovado_nao_saiu : R[st] ?? 0)),
        filtroConc.status || filtroConc.cliente ? h('button', {class: 'link', onclick: () => { filtroConc = {...filtroConc, cliente: '', status: ''}; rotear(); }}, 'limpar filtros') : null),
      h('div', {class: 'tabela'}, h('table', {}, h('thead', {}, h('tr', {}, ['Data', 'Cliente', 'No Trello', 'No Instagram', 'Situação', 'O que fazer'].map((t) => h('th', {}, t)))),
        h('tbody', {}, itens.slice(0, 300).map((x) => h('tr', {class: ST_CONC[x.status][0] === 'bad' ? 'linha-alerta' : ''},
          h('td', {class: 'num'}, L.fmtData(x.data)), h('td', {}, nomeCliente(x.cliente)),
          h('td', {}, x.card ? [h('a', {href: x.card.link, target: '_blank', rel: 'noopener'}, x.titulo || x.card.card), h('div', {class: 'muted f'}, `${x.formato} · ${x.card.etapa}`)] : h('span', {class: 'muted'}, '—')),
          h('td', {}, x.post ? [h('a', {href: x.post.link, target: '_blank', rel: 'noopener'}, `${L.fmtData(x.post.data)} · ${x.post.tipo}`), h('div', {class: 'muted f'}, (x.post.legenda || '').slice(0, 70)),
            x.confianca ? h('div', {class: 'f muted'}, `casou por ${x.motivo} · ${x.confianca}%`) : null] : h('span', {class: 'muted'}, '—')),
          h('td', {}, h('span', {class: 'tag ' + ST_CONC[x.status][0], title: ST_CONC[x.status][2]}, ST_CONC[x.status][1])),
          h('td', {class: 'f'}, x.acao || '')))))),
      h('p', {class: 'muted f', style: {marginTop: '8px'}}, 'Como casa: mesmo cliente, data igual ou até 3 dias de diferença, mesmo formato e palavras do nome do card na legenda. Vários cards de arte do mesmo dia podem casar com um carrossel. Stories não aparecem nos dados do Instagram. Clientes sem Instagram conectado no Windsor não entram.')));
}

// ---------------- Nova demanda (briefing padrão) ----------------
const QUADROS = {Design: 'https://trello.com/b/UDMjk2MJ', 'Edição de vídeo': 'https://trello.com/b/0p3cFTU9/editor'};
// Entrega padrão da arte: 2 dias úteis antes da postagem
function entregaPadrao(data) {
  if (!data) return '';
  const d = new Date(data + 'T12:00:00Z'); let n = 0;
  while (n < 2) { d.setUTCDate(d.getUTCDate() - 1); if (d.getUTCDay() % 6) n++; }
  return d.toISOString().slice(0, 10);
}
function telaBriefing() {
  const b = (() => { try { return JSON.parse(localStorage.getItem('briefing-rascunho') || '{}'); } catch { return {}; } })();
  const guarda = () => { try { localStorage.setItem('briefing-rascunho', JSON.stringify(b)); } catch {} atualiza(); };
  const previa = h('pre', {class: 'previa-brief'});
  const nomeCard = h('code', {});
  const faltam = h('div', {class: 'bad f'});
  const obrig = [['cliente', 'cliente'], ['formato', 'formato'], ['data', 'data'], ['titulo', 'título'], ['texto', 'texto da arte ou roteiro'], ['legenda', 'legenda']];
  function atualiza() {
    previa.textContent = L.MODELO_BRIEFING({...b, cliente: b.cliente ? nomeCliente(b.cliente) : ''});
    nomeCard.textContent = `${b.data ? L.fmtData(b.data) : 'DD/MM'} ${b.cliente || 'CLIENTE'}${b.titulo ? ' - ' + b.titulo : ''}`;
    const f = obrig.filter(([k]) => !String(b[k] || '').trim()).map(([, t]) => t);
    faltam.textContent = f.length ? 'Falta: ' + f.join(', ') : '';
  }
  const campo = (k, t, attrs = {}) => h('label', {}, h('span', {}, t), attrs.area
    ? h('textarea', {rows: attrs.area, placeholder: attrs.ph || '', oninput: (e) => { b[k] = e.target.value; guarda(); }}, b[k] || '')
    : h('input', {type: attrs.type || 'text', value: b[k] || '', placeholder: attrs.ph || '', oninput: (e) => { b[k] = e.target.value; guarda(); }}));
  const area = () => (/v[ií]deo|reels/i.test(b.formato || '') ? 'Edição de vídeo' : 'Design');
  const copiar = (txt, msg) => navigator.clipboard.writeText(txt).then(() => toast(msg));
  const pronto = () => obrig.every(([k]) => String(b[k] || '').trim());
  const semBrief = estado.cp.filter((c) => c.aberto && ['Na fila', 'Em produção'].includes(c.etapa) && c.briefing_ok === false && L.ehCliente(c.cliente));
  atualiza();
  return casca('Nova demanda', 'Briefing padrão: a peça só entra na fila da Débora ou do editor com tudo preenchido', null,
    h('div', {class: 'grid g2', style: {alignItems: 'start'}},
      h('div', {class: 'card'}, h('h2', {}, 'Preencha'),
        h('div', {class: 'form'},
          h('label', {}, h('span', {}, 'Cliente'), h('select', {onchange: (e) => { b.cliente = e.target.value; guarda(); }}, h('option', {value: ''}, '—'),
            estado.clientes.filter((c) => c.ativo !== false).map((c) => h('option', {value: c.nome, selected: c.nome === b.cliente}, nomeCliente(c.nome))))),
          h('div', {class: 'form duas'},
            h('label', {}, h('span', {}, 'Formato'), h('select', {onchange: (e) => { b.formato = e.target.value; guarda(); }}, ['', 'Post estático', 'Carrossel', 'Reels', 'Vídeo', 'Stories', 'E-mail', 'LinkedIn'].map((f) => h('option', {value: f, selected: f === (b.formato || '')}, f || '—')))),
            campo('data', 'Data de postagem', {type: 'date'})),
          h('div', {class: 'form duas'},
            campo('entrega', 'Entrega da arte (prazo no Trello)', {type: 'date'}),
            h('label', {class: 'check', style: {alignSelf: 'end', display: 'flex', flexDirection: 'row', gap: '8px', alignItems: 'center', paddingBottom: '8px'}}, h('input', {type: 'checkbox', style: {width: 'auto'}, checked: b.espelhar !== false, onchange: (e) => { b.espelhar = e.target.checked; guarda(); }}),
              h('span', {}, 'Criar também no Trello do cliente (título, datas e legenda)'))),
          campo('titulo', 'Título (vira o nome do card)', {ph: 'ex.: DUIMP: o sistema muda, a responsabilidade técnica fica'}),
          campo('objetivo', 'Objetivo da peça', {ph: 'ex.: educar sobre a DUIMP e gerar autoridade'}),
          campo('texto', 'Texto da arte / roteiro (final, revisado)', {area: 6, ph: 'Card 1: ...\nCard 2: ...'}),
          campo('legenda', 'Legenda (final)', {area: 4}),
          campo('referencia', 'Referência (link)', {ph: 'https://...'}), campo('obs', 'Observações para a Débora / editor', {area: 2})),
        h('div', {style: {display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px', alignItems: 'center'}},
          h('button', {class: 'btn', onclick: async (e) => {
            if (!pronto()) return toast(faltam.textContent);
            const bt = e.currentTarget; bt.disabled = true;
            try {
              const entrega = b.entrega || entregaPadrao(b.data);
              const temQuadro = !!estado.clientes.find((c) => c.nome === b.cliente)?.trello_quadro;
              const j = await chamarApi('/api/diag?op=trello-card', {area: area(), nome: nomeCard.textContent, desc: L.MODELO_BRIEFING({...b, entrega, cliente: nomeCliente(b.cliente)}),
                entrega, cliente: b.cliente, espelhar: b.espelhar !== false && temQuadro, titulo: b.titulo, formato: b.formato, data: b.data, legenda: b.legenda});
              localStorage.removeItem('briefing-rascunho'); rotear();
              const cl = j.cliente;
              modalTexto('Card criado no Trello', `Entrou na lista "${j.lista}" do quadro ${area() === 'Design' ? 'da Débora' : 'do editor'}, com o briefing completo e entrega em ${L.fmtData(entrega)}.`
                + (cl?.url ? ` No Trello de ${nomeCliente(b.cliente)} entrou em "${cl.lista}" (título, datas e legenda): quando o arquivo chegar, anexe lá.` : cl?.erro ? ` Não criei no Trello do cliente: ${cl.erro}` : b.espelhar !== false && !temQuadro ? ' Este cliente não tem quadro no Trello cadastrado.' : ''),
                j.url, cl?.url ? h('a', {class: 'btn sec', href: cl.url, target: '_blank', rel: 'noopener'}, ic('external-link', 14), 'Card do cliente') : null);
            } catch (err) { toast(/TOKEN_ESCRITA|chave de escrita/i.test(err.message) ? 'Para criar direto, falta ligar a chave de escrita do Trello. Por enquanto, use "Copiar descrição".' : err.message); bt.disabled = false; }
          }}, ic('plus', 14), 'Criar card no Trello'),
          h('span', {class: 'muted f'}, 'ou'),
          h('button', {class: 'btn sec', onclick: () => { if (!pronto()) return toast(faltam.textContent); copiar(L.MODELO_BRIEFING({...b, cliente: nomeCliente(b.cliente)}), 'Descrição copiada. Cole na descrição do card.'); }}, ic('copy', 14), 'Copiar descrição'),
          h('button', {class: 'btn sec', onclick: () => copiar(nomeCard.textContent, 'Nome do card copiado.')}, 'Copiar nome'),
          h('a', {class: 'btn sec', target: '_blank', rel: 'noopener', onclick: (e) => { e.currentTarget.href = QUADROS[area()]; }, href: QUADROS.Design}, ic('external-link', 14), 'Abrir quadro'),
          h('button', {class: 'link', onclick: () => { if (confirm('Limpar o formulário?')) { localStorage.removeItem('briefing-rascunho'); rotear(); } }}, 'limpar'),
          faltam)),
      h('div', {}, h('div', {class: 'card'}, h('h2', {}, 'Como vai ficar no Trello'), h('div', {class: 'sub'}, 'Nome do card: ', nomeCard), previa,
          h('p', {class: 'muted f'}, 'Regra: card sem briefing completo não entra em produção. O painel marca os cards da fila que estão sem título ou sem texto.')),
        h('div', {class: 'card sec'}, h('h2', {}, `Na fila sem briefing completo (${semBrief.length})`),
          semBrief.length ? h('ul', {class: 'lista-g'}, semBrief.slice(0, 20).map((c) => h('li', {}, h('a', {href: c.link, target: '_blank', rel: 'noopener'}, `${nomeCliente(c.cliente)} · ${c.card}`), h('span', {class: 'muted f'}, c.area)))) : h('p', {class: 'muted'}, 'Tudo com briefing. 👏')))));
}

// ---------------- Programação da semana ----------------
// ---------------- Produção: espelho dos quadros da Débora e do editor ----------------
const cacheArte = new Map();
async function urlArte(card, anexo, w = 1600) {
  const k = `${card}|${anexo}|${w}`; if (cacheArte.has(k)) return cacheArte.get(k);
  const p = fetch(`/api/diag?op=anexo&c=${card}&a=${anexo}&w=${w}`, {headers: {Authorization: `Bearer ${sessao.access_token}`}})
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('arte indisponível')))).then((b) => URL.createObjectURL(b));
  cacheArte.set(k, p); p.catch(() => cacheArte.delete(k)); return p;
}
async function anexosCard(card) {
  if (DEMO) return {anexos: [], link_peca: null};
  const r = await fetch(`/api/diag?op=anexos&c=${card}`, {headers: {Authorization: `Bearer ${sessao.access_token}`}}); return r.json();
}
const imgArte = (card, anexo, w, cls) => { const img = h('img', {class: cls, alt: '', loading: 'lazy'}); urlArte(card, anexo, w).then((u) => (img.src = u)).catch(() => img.replaceWith(h('div', {class: 'arte-falha'}, ic('image-off', 18)))); return img; };
// Abre a arte de um card para revisar, com as ações da etapa
// Peça do calendário: abre a arte (card do Trello) ou o link da peça, com a legenda para copiar e agendar
function abrirPeca(p) {
  const cardId = String(p.id).startsWith('tr-') ? p.id.slice(3) : null;
  const card = cardId && (estado.cp || estado.cards || []).find((c) => c.id === cardId);
  if (cardId) return revisarCard(card || {id: cardId, cliente: p.cliente, card: p.tema, etapa: p.status === 'aprovado' ? 'Aprovado, falta postar' : '', link: `https://trello.com/c/${cardId}`}, p);
  const copiar = (t, msg) => navigator.clipboard.writeText(t).then(() => toast(msg)).catch(() => prompt('Copie:', t));
  const leg = [p.legenda, p.hashtags].filter(Boolean).join('\n\n');
  // peça sem card próprio (artigo, calendário importado): acha o card do Trello pelo título
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^\W*t[ií]tulo\W*/, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const alvo = norm(p.tema).slice(0, 35);
  const noTrello = alvo.length > 12 && (estado.cards || []).find((c) => c.cliente === p.cliente && norm(c.titulo || c.card).includes(alvo));
  const bloco = (titulo, txt) => h('details', {open: txt.length < 600}, h('summary', {}, titulo), h('pre', {style: {whiteSpace: 'pre-wrap', wordBreak: 'break-word'}}, txt));
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa rv'},
    h('div', {class: 'rv-cab'}, h('div', {}, h('div', {class: 'muted f'}, `${nomeCliente(p.cliente)} · ${p.formato || 'Peça'} · ${L.fmtData(p.data)}`), h('h2', {}, p.tema || 'Peça')),
      h('button', {class: 'ic-btn', onclick: () => m.remove()}, ic('x'))),
    p.decidido_por ? h('p', {class: 'muted'}, ic('check', 13), ' ', p.decidido_por) : null,
    h('div', {class: 'rv-acoes'},
      p.link_peca ? h('a', {class: 'btn', href: p.link_peca, target: '_blank', rel: 'noopener'}, ic('external-link', 14), 'Abrir a arte') : null,
      p.texto ? h('button', {class: p.link_peca ? 'btn sec' : 'btn', onclick: () => copiar(p.texto, 'Texto copiado.')}, ic('copy', 14), 'Copiar texto') : null,
      leg ? h('button', {class: 'btn sec', onclick: () => copiar(leg, 'Legenda copiada.')}, ic('copy', 14), 'Copiar legenda') : null,
      noTrello?.link ? h('a', {class: 'btn sec', href: noTrello.link, target: '_blank', rel: 'noopener', title: `No Trello: ${noTrello.etapa}`}, ic('external-link', 14), `Trello · ${noTrello.etapa}`) : h('span', {class: 'muted f'}, 'Sem card no Trello'),
      !p.link_peca && !p.texto ? h('div', {class: 'dec warn'}, ic('image-off', 15), h('span', {}, 'Esta peça não tem arte nem texto anexado.')) : null),
    p.texto ? bloco('Texto', p.texto) : null,
    leg ? bloco('Legenda', leg) : null));
  document.body.append(m);
}
async function revisarCard(c, peca) {
  const corpo = h('div', {class: 'rv-arte'}, h('p', {class: 'muted'}, h('i', {class: 'cata'}), ' Carregando a arte…'));
  const coment = h('textarea', {rows: 3, placeholder: 'O que a Débora precisa ajustar?'});
  const acoes = h('div', {class: 'rv-acoes'});
  const fechar = () => m.remove();
  const faz = c.area === 'Edição de vídeo' ? 'o editor' : 'a Débora';
  const notaLuana = h('textarea', {rows: 2, placeholder: 'Recado para a Luana (opcional). Ex.: não postar, a First vai divulgar internamente'});
  const mover = async (para, bt, extra = {}) => {
    if (para === 'ajuste' && !coment.value.trim()) { coment.focus(); return toast('Escreva o ajuste que você quer.'); }
    bt.disabled = true;
    try { const j = await chamarApi('/api/diag?op=mover-card', {card: c.id, para, comentario: para === 'aprovado' ? notaLuana.value.trim() : coment.value.trim(), ...extra});
      fechar(); await recarregar(para === 'cliente' ? `Enviado para "Aprovação do Cliente"${j.espelho ? ' e copiado para o Trello do cliente' : ''}. Agora dá para gerar o link para ${nomeCliente(c.cliente)}.`
        : para === 'aprovado' ? 'Aprovada. A Luana foi avisada no celular e no Trello.' : `Voltou para ${faz}, com o ajuste no card.`);
    } catch (e) { toast(/TOKEN_ESCRITA|escrita/i.test(e.message) ? 'Falta a chave de escrita do Trello.' : e.message); bt.disabled = false; }
  };
  if (peca?.status === 'ajuste') {
    const pedido = peca.comentario_cliente || '';
    acoes.append(h('div', {class: 'dec warn', style: {width: '100%'}}, ic('message-square', 15), h('span', {}, h('b', {}, `${peca.decidido_por || 'Cliente'} pediu ajuste: `), pedido.length > 400 ? pedido.slice(0, 400) + '…' : pedido)));
    if (c.etapa === 'Ajustes' || c.etapa === 'Em produção') acoes.append(h('div', {class: 'dec', style: {width: '100%'}}, ic('clock', 15),
      h('span', {}, `O ajuste já está com ${faz} (Trello: ${c.etapa}). Quando ${faz === 'a Débora' ? 'ela' : 'ele'} anexar a nova arte, use "Aprovar e mandar para o cliente": vai como nova versão, no mesmo link.`)));
    else if (c.etapa !== 'Postado') {
      const txt = h('textarea', {rows: 3}, pedido);
      acoes.append(h('details', {class: 'rv-ajuste', open: true}, h('summary', {class: 'btn warn'}, ic('refresh', 14), `Passar o ajuste para ${faz}`), txt,
        h('button', {class: 'btn warn', onclick: async (e) => {
          const bt = e.currentTarget; if (!txt.value.trim()) return toast('Escreva o ajuste.'); bt.disabled = true;
          try { await chamarApi('/api/diag?op=mover-card', {card: c.id, para: 'ajuste', comentario: txt.value.trim(), doCliente: true}); fechar(); await recarregar(`Ajuste enviado para ${faz}. Quando voltar, mande a nova versão para o cliente.`); }
          catch (err) { toast(err.message); bt.disabled = false; } }}, ic('send', 14), `Mandar só o ajuste para ${faz}`)));
    }
  }
  if (c.etapa === 'Aprovação interna' || c.etapa === 'Ajustes' || c.etapa === 'Na fila' || c.etapa === 'Em produção') acoes.append(
    h('button', {class: 'btn ok', onclick: (e) => mover('cliente', e.currentTarget)}, ic('send', 14), 'Aprovar e mandar para o cliente'),
    h('details', {class: 'rv-ajuste'}, h('summary', {class: 'btn sec'}, ic('pencil', 14), 'Pedir ajuste'), coment,
      h('button', {class: 'btn warn', onclick: (e) => mover('ajuste', e.currentTarget)}, ic('refresh', 14), 'Devolver para a Débora com este ajuste')));
  if (c.etapa === 'Aguardando cliente') {
    coment.placeholder = `O que ${nomeCliente(c.cliente)} pediu para mudar?`;
    acoes.append(
      h('details', {class: 'rv-ajuste', open: true}, h('summary', {class: 'btn ok'}, ic('check', 14), 'Cliente aprovou'), notaLuana,
        h('button', {class: 'btn ok', onclick: (e) => mover('aprovado', e.currentTarget)}, ic('send', 14), 'Marcar aprovada e avisar a Luana')),
      h('details', {class: 'rv-ajuste'}, h('summary', {class: 'btn sec'}, ic('pencil', 14), 'Cliente pediu ajuste'), coment,
        h('button', {class: 'btn warn', onclick: (e) => mover('ajuste', e.currentTarget, {doCliente: true})}, ic('refresh', 14), `Devolver para ${faz} com o pedido do cliente`)),
      h('button', {class: 'btn sec', onclick: () => { fechar(); gerarLinkCliente(c.cliente); }}, ic('link', 14), `Link de aprovação · ${nomeCliente(c.cliente)}`));
  }
  const drive = estado.clientes.find((x) => x.nome === c.cliente)?.drive_pasta;
  if (drive) acoes.append(h('a', {class: 'btn sec', href: drive, target: '_blank', rel: 'noopener'}, ic('external-link', 14), 'Drive do cliente'));
  if (peca?.legenda) acoes.append(h('button', {class: 'btn sec', onclick: () => navigator.clipboard.writeText([peca.legenda, peca.hashtags].filter(Boolean).join('\n\n')).then(() => toast('Legenda copiada.')).catch(() => {})}, ic('copy', 14), 'Copiar legenda'));
  if (c.etapa === 'Aprovado, falta postar' || (peca && peca.status === 'aprovado')) acoes.append(h('button', {class: 'btn', onclick: () => { fechar(); agendarPeca({ref: c.id, cliente: c.cliente, titulo: L.tituloPeca ? L.tituloPeca(c) : c.card, legenda: peca?.legenda || '', arquivo: c.link || ''}); }}, ic('calendar', 14), 'Agendar postagem'));
  if (c.etapa === 'Aprovado, falta postar' || (peca && peca.status === 'aprovado')) acoes.append(h('button', {class: 'btn ok', onclick: async (e) => {
    e.currentTarget.disabled = true;
    try { await chamarApi('/api/diag?op=mover-card', {card: c.id, para: 'postado'}); fechar(); await recarregar('Marcada como postada e movida para Postados no Trello.'); }
    catch (err) { toast(err.message); e.currentTarget.disabled = false; } }}, ic('check-check', 14), 'Já agendei / postei'));
  acoes.append(c.link ? h('a', {class: 'btn sec', href: c.link, target: '_blank', rel: 'noopener'}, ic('external-link', 14), 'Abrir no Trello') : null);
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && fechar()}, h('div', {class: 'caixa rv'},
    h('div', {class: 'rv-cab'}, h('div', {}, h('div', {class: 'muted f'}, `${nomeCliente(c.cliente)} · ${c.formato || c.tipo || c.area} · ${c.etapa}`), h('h2', {}, L.tituloPeca ? L.tituloPeca(c) : c.card)),
      h('button', {class: 'ic-btn', onclick: fechar}, ic('x'))),
    corpo, acoes));
  document.body.append(m);
  try {
    const j = await anexosCard(c.id);
    const imgs = (j.anexos || []).filter((a) => a.tipo === 'imagem');
    const outros = (j.anexos || []).filter((a) => a.tipo !== 'imagem');
    const drive = (j.link_peca || '').match(/drive\.google\.com\/file\/d\/([\w-]+)/);
    corpo.replaceChildren(...[
      imgs.length ? h('div', {class: 'rv-galeria'}, imgs.map((a) => h('figure', {}, imgArte(c.id, a.id, 1600), h('figcaption', {}, a.nome)))) : null,
      drive ? h('iframe', {class: 'rv-drive', src: `https://drive.google.com/file/d/${drive[1]}/preview`, allow: 'autoplay'}) : null,
      outros.map((a) => h('button', {class: 'btn sec', onclick: async () => { try { window.open(await urlArte(c.id, a.id), '_blank'); } catch { toast(a.grande ? 'Arquivo grande demais: abra no Trello.' : 'Não consegui abrir.'); } }}, ic(a.tipo === 'video' ? 'video' : 'file-text', 14), a.nome)),
      j.link_peca && !drive ? h('a', {class: 'btn sec', href: j.link_peca, target: '_blank', rel: 'noopener'}, ic('external-link', 14), 'Abrir a arte') : null,
      !imgs.length && !drive && !outros.length && !j.link_peca ? h('div', {class: 'dec warn'}, ic('image-off', 15), h('span', {}, 'Nenhuma arte anexada neste card ainda.')) : null].flat().filter(Boolean));
  } catch { corpo.replaceChildren(h('p', {class: 'bad'}, 'Não consegui carregar a arte.')); }
}
// O cliente aprovou várias peças de uma vez (ex.: um kit de vídeos): marca todas e avisa a Luana
function aprovarVarias(lista) {
  const marcadas = new Set();
  let nota = '';
  const porCli = {};
  for (const c of lista) (porCli[c.cliente] ||= []).push(c);
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa', style: {maxWidth: '640px'}},
    h('h2', {}, 'O cliente aprovou'), h('p', {class: 'muted'}, 'Marque as peças aprovadas. Elas vão para "Aprovado pelo cliente" no Trello, a cópia do cliente anda junto e a Luana é avisada.'),
    h('div', {class: 'vid-fechar'}, Object.entries(porCli).map(([cl, cs]) => [h('div', {class: 'exec-sec', style: {padding: '8px 10px 0'}}, nomeCliente(cl)),
      cs.map((c) => h('label', {class: 'vid-chk'}, h('input', {type: 'checkbox', onchange: (e) => { e.target.checked ? marcadas.add(c.id) : marcadas.delete(c.id); }}),
        h('span', {}, L.tituloPeca ? L.tituloPeca(c) : c.card, h('small', {class: 'muted'}, ` · ${c.area === 'Design' ? 'design' : 'vídeo'}`)), h('span', {})))])),
    h('div', {class: 'form'}, h('label', {}, h('span', {}, 'Recado para a Luana (opcional)'), h('input', {placeholder: 'ex.: postar a partir de amanhã', oninput: (e) => (nota = e.target.value)}))),
    h('div', {class: 'linha', style: {display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '12px'}},
      h('button', {class: 'btn sec', onclick: () => m.remove()}, 'Cancelar'),
      h('button', {class: 'btn ok', onclick: async (e) => {
        if (!marcadas.size) return toast('Marque ao menos uma peça.');
        const bt = e.currentTarget; bt.disabled = true; let ok = 0;
        for (const id of marcadas) { bt.textContent = `Aprovando ${ok + 1} de ${marcadas.size}…`;
          try { await chamarApi('/api/diag?op=mover-card', {card: id, para: 'aprovado', comentario: nota}); ok++; } catch (err) { toast(err.message); } }
        m.remove(); await recarregar(`${ok} ${ok === 1 ? 'peça aprovada' : 'peças aprovadas'}. A Luana foi avisada.`); }}, ic('check-check', 14), 'Marcar aprovadas'))));
  document.body.append(m);
}
// Gera o link do cliente e oferece copiar ou abrir no WhatsApp
// Links já enviados do cliente: copiar de novo ou desativar (o cliente passa a ver "link desativado")
function linksAtivos(cliente) {
  const box = h('div', {class: 'links-ativos'}, h('small', {class: 'muted'}, 'Carregando links já enviados…'));
  if (DEMO) { box.replaceChildren(); return box; }
  chamarApi('/api/diag?op=links', {cliente}).then((j) => {
    if (!j.links?.length) return box.replaceChildren();
    box.replaceChildren(h('div', {class: 'exec-sec'}, 'Links ativos deste cliente'), j.links.map((l) => h('div', {class: 'la-i'},
      h('span', {}, h('b', {}, l.titulo || (l.ids ? 'Link separado' : 'Link do cliente')), h('small', {class: 'muted'}, ` · desde ${new Date(l.criado_em).toLocaleDateString('pt-BR')}${l.ids ? ` · ${l.ids} ${l.ids === 1 ? 'peça' : 'peças'}` : ''}`)),
      h('button', {class: 'btn sec', onclick: async () => { try { await navigator.clipboard.writeText(l.url); toast('Link copiado.'); } catch { prompt('Copie o link:', l.url); } }}, ic('copy', 14), 'Copiar'),
      h('button', {class: 'btn sec', onclick: async (e) => {
        if (!confirm('Desativar este link? Quem abrir vai ver "link desativado". Se for o link geral, o próximo "Gerar link" cria um novo.')) return;
        e.currentTarget.disabled = true;
        try { await chamarApi('/api/diag?op=link-desativar', {token: l.token}); e.target.closest('.la-i').remove(); toast('Link desativado.'); } catch (err) { toast(err.message); }
      }}, 'Desativar'))));
  }).catch(() => box.replaceChildren());
  return box;
}

// Antes de gerar: link geral ou só de algumas peças (sem criar cliente novo), e se vale a aprovação automática
function gerarLinkCliente(cliente) {
  const pecas = (estado.calendario || []).filter((p) => p.cliente === cliente && !p.grupo && ['rascunho', 'enviado'].includes(p.status))
    .sort((a, b) => (a.data || '').localeCompare(b.data || ''));
  let modo = 'geral';
  const marcadas = new Set();
  const auto = h('input', {type: 'checkbox', checked: true});
  const titulo = h('input', {placeholder: 'Título que o cliente vê, ex.: Artigo LinkedIn · Raposo', style: {width: '100%'}});
  const lista = h('div', {class: 'esp-lista', style: {display: 'none'}}, pecas.length ? pecas.map((p) => h('label', {class: 'esp-i'},
    h('input', {type: 'checkbox', onchange: (e) => (e.target.checked ? marcadas.add(p.id) : marcadas.delete(p.id))}),
    h('span', {}, p.tema || 'Peça', h('small', {class: 'muted'}, ` · ${p.data ? L.fmtData(p.data) : ''} ${p.formato || ''}`)))) : h('p', {class: 'muted'}, 'Nenhuma peça do calendário em preparação. Importe a planilha primeiro.'));
  const extra = h('div', {style: {display: 'none'}}, h('label', {class: 'est-campo'}, h('b', {}, 'Título do link'), titulo), lista);
  const opc = (v, t, sub) => h('label', {class: 'opc-link'}, h('input', {type: 'radio', name: 'modo-link', value: v, checked: v === 'geral',
    onchange: () => { modo = v; extra.style.display = v === 'pecas' ? '' : 'none'; lista.style.display = v === 'pecas' ? '' : 'none'; }}), h('span', {}, h('b', {}, t), h('small', {class: 'muted', style: {display: 'block'}}, sub)));
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa', style: {maxWidth: '600px'}},
    h('h2', {}, `Link de aprovação · ${nomeCliente(cliente)}`),
    opc('geral', 'Link do cliente', 'Todas as peças em preparação e as do Trello esperando aprovação. É o link de sempre.'),
    opc('pecas', 'Link separado de algumas peças', 'Para mandar a outra pessoa (ex.: um artigo para cada presidente). Não cria cliente novo e não aparece no link geral.'),
    extra,
    h('label', {class: 'opc-link', style: {marginTop: '10px'}}, auto, h('span', {}, h('b', {}, 'Aprovação automática em 48h úteis'),
      h('small', {class: 'muted', style: {display: 'block'}}, 'Sem resposta em 48h úteis, a peça conta como aprovada. Desmarque para conteúdo assinado por alguém (artigos, falas).'))),
    linksAtivos(cliente),
    h('div', {class: 'linha'}, h('button', {class: 'btn sec', onclick: () => m.remove()}, 'Cancelar'),
      h('button', {class: 'btn', onclick: async (e) => {
        if (modo === 'pecas' && !marcadas.size) return toast('Marque pelo menos uma peça.');
        e.currentTarget.disabled = true;
        const corpo = {cliente, automatica: auto.checked, ...(modo === 'pecas' ? {ids: [...marcadas], titulo: titulo.value.trim() || null} : {})};
        m.remove(); await gerarLinkReal(cliente, corpo);
      }}, 'Gerar link'))));
  document.body.append(m);
}
async function gerarLinkReal(cliente, corpo) {
  try {
    const j = await chamarApi('/api/link-aprovacao', corpo);
    if (corpo.ids) { const ids = new Set(corpo.ids); for (const p of estado.calendario) if (ids.has(p.id)) { p.grupo = corpo.titulo || 'Link separado'; if (p.status === 'rascunho') p.status = 'enviado'; } }
    if (!j.pecas) return toast(`Nenhuma peça da ${nomeCliente(cliente)} esperando aprovação.`);
    const cli = estado.clientes.find((x) => x.nome === cliente);
    const texto = `Olá! Tem ${j.pecas} ${j.pecas === 1 ? 'peça' : 'peças'} da ${nomeCliente(cliente)} esperando a sua aprovação.${corpo.automatica !== false ? ' Sem resposta em 48h úteis, seguem aprovadas.' : ''}\n\nÉ só abrir o link abaixo, ver as artes e aprovar ou pedir ajuste:\n\n${j.url}`;
    const zap = String(cli?.whatsapp || '').replace(/\D/g, '');
    modalTexto(`Link de aprovação · ${nomeCliente(cliente)}`, `${j.pecas} ${j.pecas === 1 ? 'peça' : 'peças'} no link.${j.semLink ? ` Atenção: ${j.semLink} sem arte para o cliente ver.` : ''} Revise a mensagem e envie.`, texto,
      zap ? h('a', {class: 'btn sec', href: `https://wa.me/${zap.length <= 11 ? '55' + zap : zap}?text=${encodeURIComponent(texto)}`, target: '_blank', rel: 'noopener'}, ic('message', 14), 'Abrir no WhatsApp') : null);
  } catch (e) { toast(e.message); }
}
async function espelharCliente(cliente, quadro, bt) {
  bt.disabled = true;
  let pv;
  try { pv = await chamarApi('/api/diag?op=espelho-previa', {cliente}); } catch (e) { bt.disabled = false; return toast(e.message); }
  bt.disabled = false;
  const marcados = new Set(pv.cards.filter((c) => !c.noQuadro).map((c) => c.id));
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa', style: {maxWidth: '560px'}},
    h('h2', {}, `Espelhar no Trello da ${nomeCliente(cliente)}`),
    h('p', {class: 'muted', style: {margin: '4px 0 12px'}}, 'As marcadas vão para "Para aprovação" no quadro do cliente, com as artes. Quando ele mover para Aprovados ou para Alteração, o card da Débora anda junto.'),
    h('div', {class: 'esp-lista'}, pv.cards.map((c) => h('label', {class: 'esp-i' + (c.noQuadro ? ' feito' : '')},
      h('input', {type: 'checkbox', checked: !c.noQuadro, disabled: c.noQuadro, onchange: (e) => (e.target.checked ? marcados.add(c.id) : marcados.delete(c.id))}),
      h('span', {}, c.titulo || c.nome, h('small', {class: 'muted'}, c.noQuadro ? ' · já está no quadro do cliente' : c.desde ? ` · desde ${L.fmtData(c.desde)}` : ''))))),
    h('div', {style: {display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '14px', flexWrap: 'wrap'}},
      h('a', {class: 'btn sec', href: `https://trello.com/b/${quadro}`, target: '_blank', rel: 'noopener'}, ic('external-link', 14), 'Abrir o quadro do cliente'),
      h('button', {class: 'btn', onclick: async (e) => {
        if (!marcados.size) return toast('Marque pelo menos uma peça.');
        e.currentTarget.disabled = true;
        try { const j = await chamarApi('/api/diag?op=espelhar', {cliente, cards: [...marcados]}); m.remove();
          toast(`${j.copiados} ${j.copiados === 1 ? 'peça copiada' : 'peças copiadas'} para "${j.lista}" no Trello da ${nomeCliente(cliente)}.${j.ja ? ` ${j.ja} já estavam lá e foram ligadas.` : ''}`);
        } catch (err) { toast(err.message); e.currentTarget.disabled = false; }
      }}, ic('copy', 14), 'Copiar as marcadas'))));
  document.body.append(m);
}
let quadroProd = 'Design';
// Limpeza: cards parados há mais de 30 dias na mesma etapa. Não contam nos atrasos; aqui dá para abrir ou arquivar no Trello.
let verEsquecidos = false;
// Cards que já foram ao ar (há post no Instagram ou a Luana registrou no fechamento) mas continuam em "Aprovado" no Trello
function blocoTrelloDesatualizado() {
  const lista = estado.cp.filter((c) => c.trello_desatualizado).sort((a, b) => a.data_post.localeCompare(b.data_post));
  if (!lista.length) return null;
  const mover = async (c, bt) => {
    bt.disabled = true;
    try { await chamarApi('/api/diag?op=mover-card', {card: c.id, para: 'postado'}); c.trello_desatualizado = false; toast('Movido para Postados no Trello.'); rotear(); }
    catch (e) { bt.disabled = false; toast(e.message); }
  };
  return h('div', {class: 'card sec esquecidos'},
    h('div', {class: 'esq-cab'}, h('div', {}, h('h2', {}, ic('check-check', 16), `Já foram ao ar, mas o Trello não sabe (${lista.length})`),
      h('div', {class: 'sub'}, 'O painel achou o post no Instagram do cliente ou o registro no fechamento da Luana, então já conta como postado. Falta só mover o card no Trello.'))),
    lista.map((c) => h('div', {class: 'sug'}, h('div', {}, h('b', {}, `${nomeCliente(c.cliente)} · ${L.fmtData(c.data_post)}`),
      h('div', {class: 'muted f'}, c.evidencia.fonte === 'instagram' ? `post no Instagram em ${L.fmtData(c.evidencia.quando)}` : `a Luana registrou no fechamento de ${L.fmtData(c.evidencia.quando)} (no Instagram deste cliente o painel não lê)`)),
      h('div', {style: {display: 'flex', gap: '6px', alignItems: 'center'}}, c.evidencia.link ? h('a', {class: 'link', href: c.evidencia.link, target: '_blank', rel: 'noopener'}, 'ver post') : null,
        c.link ? h('a', {class: 'link', href: c.link, target: '_blank', rel: 'noopener'}, 'card') : null,
        h('button', {class: 'btn sec pq', onclick: (e) => mover(c, e.currentTarget)}, 'Mover para Postados')))));
}
function blocoEsquecidos() {
  const lista = estado.cp.filter((c) => c.esquecido && L.ehCliente(c.cliente)).sort((a, b) => (b.dias_na_etapa || 0) - (a.dias_na_etapa || 0));
  if (!lista.length) return null;
  const arquivar = async (c, bt) => {
    if (!confirm(`Arquivar no Trello o card "${L.tituloPeca ? L.tituloPeca(c) : c.card}" (${nomeCliente(c.cliente)})? Dá para desarquivar no próprio Trello.`)) return;
    bt.disabled = true;
    try { await chamarApi('/api/diag?op=arquivar-card', {card: c.id}); c.aberto = false; c.esquecido = false; toast('Card arquivado no Trello.'); rotear(); }
    catch (e) { bt.disabled = false; toast(e.message); }
  };
  return h('div', {class: 'card sec esquecidos'},
    h('div', {class: 'esq-cab'}, h('div', {}, h('h2', {}, ic('archive', 16), `Cards esquecidos no Trello (${lista.length})`),
      h('div', {class: 'sub'}, 'Parados há mais de 30 dias na mesma etapa, ou com a data do post vencida há mais de 3 semanas esperando o cliente. Não entram na contagem de atrasos. Se já saiu, mova no Trello; se não vai sair, arquive; se ainda vai, mude a data no nome do card.')),
      h('button', {class: 'btn sec', onclick: () => { verEsquecidos = !verEsquecidos; rotear(); }}, verEsquecidos ? 'Esconder' : 'Ver a lista')),
    verEsquecidos ? h('div', {class: 'tabela-lista'}, h('table', {}, h('tbody', {}, lista.map((c) => h('tr', {},
      h('td', {}, h('b', {}, nomeCliente(c.cliente)), h('small', {class: 'muted', style: {display: 'block'}}, `${c.etapa} · há ${c.dias_na_etapa} dias`)),
      h('td', {class: 'quebra'}, L.tituloPeca ? L.tituloPeca(c) : c.card, c.data_post ? h('small', {class: 'muted', style: {display: 'block'}}, `postagem marcada para ${L.fmtData(c.data_post)}`) : null),
      h('td', {class: 'r', style: {whiteSpace: 'nowrap'}}, c.link ? h('a', {class: 'btn sec', href: c.link, target: '_blank', rel: 'noopener'}, ic('external-link', 14), 'Trello') : null, ' ',
        souGestao() ? h('button', {class: 'btn sec', onclick: (e) => arquivar(c, e.currentTarget)}, ic('archive', 14), 'Arquivar') : null)))))) : null);
}

// ---------------- Postagens: aprovado → agendado → postado ----------------
const fmtHora = (iso) => new Date(iso).toLocaleString('pt-BR', {timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
function agendarPeca(item, ag) {
  const a = ag || (estado.agendamentos || []).find((x) => x.ref === item.ref && x.status === 'agendado') || {};
  const local = a.quando ? new Date(new Date(a.quando).getTime() - 3 * 3600e3).toISOString() : '';
  const dia = h('input', {type: 'date', value: local.slice(0, 10) || estado.hoje});
  const hora = h('input', {type: 'time', value: local.slice(11, 16) || '11:30'});
  const rede = h('select', {}, ['Instagram', 'Instagram (Stories)', 'LinkedIn', 'Facebook', 'TikTok', 'E-mail', 'Site'].map((r) => h('option', {selected: (a.rede || 'Instagram') === r}, r)));
  const leg = h('textarea', {rows: 6, placeholder: 'Legenda final, como vai ao ar'}, a.legenda ?? item.legenda ?? '');
  const arq = h('input', {type: 'url', placeholder: 'Link do arquivo final (Drive, Trello…)', value: a.arquivo ?? item.arquivo ?? ''});
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa'},
    h('h2', {}, a.id ? 'Mudar agendamento' : 'Agendar postagem'), h('p', {class: 'muted'}, `${nomeCliente(item.cliente)} · ${item.titulo || ''}`),
    h('div', {class: 'form duas'}, h('label', {}, 'Dia', dia), h('label', {}, 'Hora', hora)),
    h('div', {class: 'form'}, h('label', {}, 'Rede', rede), h('label', {}, 'Legenda final', leg), h('label', {}, 'Arquivo final', arq)),
    h('p', {class: 'muted f'}, 'No horário, o painel avisa no celular quem posta. A peça fica em "Postagens" até ser marcada como postada.'),
    h('div', {class: 'rv-acoes'},
      a.id ? h('button', {class: 'btn sec', onclick: async () => { await sb.from('agendamentos').update({status: 'cancelado'}).eq('id', a.id); m.remove(); await recarregar('Agendamento cancelado.'); }}, 'Cancelar agendamento') : null,
      h('button', {class: 'btn', onclick: async (e) => {
        if (!dia.value || !hora.value) return toast('Escolha dia e hora.');
        const quando = new Date(`${dia.value}T${hora.value}:00-03:00`).toISOString();
        if (new Date(quando) < Date.now() - 5 * 60e3) return toast('Esse horário já passou.');
        e.currentTarget.disabled = true;
        const linha = {ref: item.ref, cliente: item.cliente, titulo: item.titulo, rede: rede.value, quando, legenda: leg.value.trim() || null, arquivo: arq.value.trim() || null, status: 'agendado', avisado: false, criado_por: String(quemSou().nome || '').split(' ')[0]};
        const {error} = a.id ? await sb.from('agendamentos').update(linha).eq('id', a.id) : await sb.from('agendamentos').insert(linha);
        if (error) { toast(error.message); e.currentTarget.disabled = false; return; }
        m.remove(); await recarregar(`Agendado para ${fmtHora(quando)}.`);
      }}, ic('calendar', 14), 'Salvar agendamento'))));
  document.body.append(m);
}
function telaPostagens() {
  const ags = (estado.agendamentos || []).filter((a) => a.status !== 'cancelado');
  // tudo vem do status único da peça (calendário + Trello + agendamento + o que foi ao ar)
  const recente = (i) => i.card || !i.data || i.data >= L.mais(estado.hoje, -21);
  const semData = (estado.pecas || []).filter((i) => i.etapa === 'Aprovada sem data' && recente(i)).sort((a, b) => (a.data || '9').localeCompare(b.data || '9'));
  const agendados = (estado.pecas || []).filter((i) => i.etapa === 'Agendada' || i.etapa === 'Atrasada').sort((a, b) => a.ag.quando.localeCompare(b.ag.quando));
  const agDe = (ref) => (estado.pecas || []).find((i) => i.ref === ref)?.ag?.status === 'agendado' ? estado.pecas.find((i) => i.ref === ref).ag : null;
  const abrir = (i) => (i.card ? revisarCard(i.card, i.cal) : abrirPeca(i.cal));
  const postado = async (i, bt) => {
    bt.disabled = true;
    try {
      if (i.card) await chamarApi('/api/diag?op=mover-card', {card: i.ref, para: 'postado'});
      const a = agDe(i.ref); if (a) await sb.from('agendamentos').update({status: 'postado'}).eq('id', a.id);
      else await sb.from('agendamentos').insert({ref: i.ref, cliente: i.cliente, titulo: i.titulo, quando: new Date().toISOString(), status: 'postado', criado_por: String(quemSou().nome || '').split(' ')[0]});
      await recarregar('Marcada como postada.');
    } catch (e) { toast(e.message); bt.disabled = false; }
  };
  const linha = (i) => { const a = agDe(i.ref); const atrasado = i.etapa === 'Atrasada';
    const item = {ref: i.ref, cliente: i.cliente, titulo: i.titulo, legenda: [i.cal?.legenda, i.cal?.hashtags].filter(Boolean).join('\n\n'), arquivo: i.cal?.link_peca || i.card?.link || ''};
    return h('div', {class: 'alerta', style: {alignItems: 'center'}},
      h('span', {class: 'ponto', style: {background: a ? (atrasado ? 'var(--bad)' : 'var(--ok)') : 'var(--warn)'}}),
      h('div', {style: {flex: 1, cursor: 'pointer'}, onclick: () => abrir(i)},
        h('div', {class: 't'}, h('b', {}, nomeCliente(i.cliente)), ' · ', i.titulo || 'Peça'),
        h('div', {class: 'a'}, a ? `${atrasado ? 'Passou do horário: ' : ''}${fmtHora(a.quando)} · ${a.rede}${a.legenda ? '' : ' · sem legenda'}${a.arquivo ? '' : ' · sem arquivo'}`
          : `Sem dia e hora${i.data ? ' · previsto ' + L.fmtData(i.data) : ''}${i.card?.etapa === 'Aguardando cliente' ? ' · aprovada pelo link (Trello ainda em Aguardando)' : ''}`)),
      h('button', {class: 'btn ' + (a ? 'sec' : ''), onclick: () => agendarPeca(item)}, ic('calendar', 14), a ? 'Mudar' : 'Agendar'),
      h('button', {class: 'btn ok', onclick: (e) => postado(i, e.currentTarget)}, ic('check-check', 14), 'Postado'),
      h('button', {class: 'btn-ghost', title: 'Não vai ser postada (ex.: capa de destaque, cliente desistiu)', onclick: () => naoVaiSair(i)}, ic('x', 15))); };
  const proximos = ags.filter((a) => a.status === 'postado').sort((a, b) => b.quando.localeCompare(a.quando)).slice(0, 8);
  return casca('Postagens', 'Tudo que o cliente aprovou: dê dia, hora e legenda final, e marque quando for ao ar', [
      h('button', {class: 'btn sec', onclick: sincronizarAgora}, '↻ Atualizar do Trello')],
    h('div', {class: 'grid g2 sec'},
      h('div', {class: 'card'}, h('h2', {}, ic('alert', 16), `Aprovadas sem dia e hora (${semData.length})`), h('div', {class: 'sub'}, 'Clique na peça para ver a arte; "Agendar" define dia, hora, rede e legenda final'),
        semData.length ? h('div', {}, semData.map(linha)) : h('p', {class: 'muted'}, 'Nada aprovado esperando data. 🎉')),
      h('div', {class: 'card'}, h('h2', {}, ic('calendar', 16), `Agendadas (${agendados.length})`), h('div', {class: 'sub'}, 'Na hora marcada o painel avisa no celular. Depois de postar, clique em "Postado"'),
        agendados.length ? h('div', {}, agendados.map(linha)) : h('p', {class: 'muted'}, 'Nenhuma postagem agendada.'))),
    proximos.length ? h('div', {class: 'card sec'}, h('h2', {}, 'Postadas recentemente'), h('div', {}, proximos.map((a) => h('div', {class: 'alerta'}, h('span', {class: 'ponto', style: {background: 'var(--muted2)'}}),
      h('div', {}, h('div', {class: 't'}, h('b', {}, nomeCliente(a.cliente)), ' · ', a.titulo || ''), h('div', {class: 'a'}, `${fmtHora(a.quando)}${a.rede ? ' · ' + a.rede : ''}`)))))) : null);
}

function telaProducao() {
  const COLS = [['Na fila', 'var(--muted2)'], ['Em produção', 'var(--azul)'], ['Ajustes', 'var(--warn)'], ['Aprovação interna', 'var(--roxo)'], ['Aguardando cliente', 'var(--ciano)'], ['Aprovado, falta postar', 'var(--ok)'], ['Agendado', 'var(--ok)']];
  const cards = estado.cp.filter((c) => L.ehCliente(c.cliente) && (quadroProd === 'Todos' || c.area === quadroProd) && COLS.some(([e]) => e === c.etapa));
  const revisar = cards.filter((c) => c.etapa === 'Aprovação interna').sort((a, b) => (a.desde || '').localeCompare(b.desde || ''));
  const esperando = [...new Set(cards.filter((c) => c.etapa === 'Aguardando cliente').map((c) => c.cliente))];
  const capa = (c) => { const box = h('div', {class: 'rv-capa'}, ic('image', 20));
    if (!DEMO) anexosCard(c.id).then((j) => { const a = (j.anexos || []).find((x) => x.tipo === 'imagem'); if (a) box.replaceChildren(imgArte(c.id, a.id, 600)); else if ((j.anexos || []).length || j.link_peca) box.replaceChildren(ic('video', 20)); }).catch(() => null);
    return box; };
  const cartao = (c) => h('div', {class: 'kb-card', onclick: () => revisarCard(c)},
    h('div', {class: 'm'}, h('b', {}, nomeCliente(c.cliente)), c.data_post ? h('span', {class: 'd'}, L.fmtData(c.data_post)) : null, c.atrasado ? h('span', {class: 'tag bad'}, 'atrasado') : null),
    h('div', {class: 't'}, L.tituloPeca ? L.tituloPeca(c) : c.card),
    h('div', {class: 'm'}, h('span', {class: 'tag cinza'}, c.formato || c.tipo || c.area), c.dias_na_etapa ? h('span', {class: 'd'}, `${c.dias_na_etapa}d nesta etapa`) : null));
  return casca('Produção', 'O que está nos quadros da Débora e do editor, sem abrir o Trello', [
      h('div', {class: 'vistas'}, ['Design', 'Edição de vídeo', 'Todos'].map((q) => h('button', {class: q === quadroProd ? 'on' : null, onclick: () => { quadroProd = q; rotear(); }}, h('span', {}, q === 'Design' ? 'Débora (design)' : q === 'Edição de vídeo' ? 'Editor (vídeo)' : 'Todos')))),
      h('button', {class: 'btn sec', onclick: sincronizarAgora}, '↻ Atualizar do Trello')],
    blocoTrelloDesatualizado(),
    blocoEsquecidos(),
    revisar.length ? h('div', {class: 'card rv-fila'}, h('h2', {}, ic('eye', 16), `Para você revisar (${revisar.length})`),
      h('div', {class: 'sub'}, 'Prontas na "Aprovação interna". Abra, veja a arte e mande para o cliente ou devolva com o ajuste.'),
      h('div', {class: 'rv-grid'}, revisar.map((c) => h('button', {class: 'rv-item', onclick: () => revisarCard(c)}, capa(c),
        h('div', {class: 'rv-info'}, h('b', {}, nomeCliente(c.cliente)), h('span', {}, L.tituloPeca ? L.tituloPeca(c) : c.card), h('small', {class: 'muted num'}, `${c.formato || c.area}${c.data_post ? ' · posta ' + L.fmtData(c.data_post) : ''}`)))))) :
      h('div', {class: 'card rv-fila'}, h('h2', {}, ic('circle-check', 16), 'Nada esperando a sua revisão'), h('div', {class: 'sub'}, 'Quando a Débora ou o editor colocarem uma peça em "Aprovação interna", ela aparece aqui.')),
    esperando.length ? h('div', {class: 'card sec'}, h('h2', {}, ic('link', 16), 'Prontas para o cliente aprovar'),
      h('button', {class: 'btn ok', style: {float: 'right', marginTop: '-34px'}, onclick: () => aprovarVarias(estado.cp.filter((c) => L.ehCliente(c.cliente) && c.etapa === 'Aguardando cliente'))}, ic('check-check', 14), 'Cliente aprovou várias'), h('div', {class: 'sub'}, 'Clientes com peças em "Aprovação do Cliente". Gere o link e mande pelo WhatsApp.'),
      h('div', {class: 'rv-links'}, esperando.map((cl) => { const q = estado.clientes.find((x) => x.nome === cl)?.trello_quadro;
        return h('div', {class: 'rv-cli'}, h('b', {}, `${nomeCliente(cl)} · ${cards.filter((c) => c.cliente === cl && c.etapa === 'Aguardando cliente').length}`),
          h('button', {class: 'btn sec', onclick: () => gerarLinkCliente(cl)}, ic('link', 14), 'Link de aprovação'),
          q ? h('button', {class: 'btn sec', onclick: (e) => espelharCliente(cl, q, e.currentTarget)}, ic('copy', 14), 'Espelhar no Trello do cliente') : null); }))) : null,
    h('div', {class: 'sec'}, quadro(COLS.map(([t, cor]) => ({titulo: t, cor, itens: cards.filter((c) => c.etapa === t).sort((a, b) => (a.data_post || '9').localeCompare(b.data_post || '9'))})), cartao)));
}

// ---------------- Linha do tempo: cada peça como barra, uma linha por pessoa ----------------
let linhaIni = null, linhaDias = 14, linhaCli = '', linhaMes = null;
const linhaAbertos = new Set();
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const ETAPA_COR = {'Na fila': 'fila', 'Em produção': 'prod', 'Ajustes': 'ajuste', 'Aprovação interna': 'interna', 'Aguardando cliente': 'cliente',
  'Aprovado, falta postar': 'ok', 'Agendado': 'ok', 'Postado': 'ok'};
const LEGENDA_LINHA = [['fila', 'Na fila'], ['prod', 'Em produção'], ['ajuste', 'Em ajuste'], ['interna', 'Sua revisão'], ['cliente', 'Com o cliente'], ['ok', 'Aprovado / agendado']];
const somaDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const segundaDe = (iso) => { const d = new Date(iso + 'T12:00:00'); return somaDias(iso, -((d.getDay() + 6) % 7)); };
const entreDias = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);

// Arrastar e soltar no calendário: muda a data de postagem (o "DD/MM" do nome do card no Trello)
const arrastavel = (c) => (c.etapa === 'Postado' ? {} : {draggable: 'true', ondragstart: (e) => { e.dataTransfer.setData('text/plain', c.id); e.dataTransfer.effectAllowed = 'move'; e.currentTarget.classList.add('arrastando'); },
  ondragend: (e) => e.currentTarget.classList.remove('arrastando')});
const alvoData = (d) => ({
  ondragover: (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; e.currentTarget.classList.add('drop'); },
  ondragleave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('drop'); },
  ondrop: (e) => { e.preventDefault(); e.currentTarget.classList.remove('drop'); moverData(e.dataTransfer.getData('text/plain'), d); }});
async function moverData(id, data) {
  const c = estado.cp.find((x) => x.id === id);
  if (!c || c.data_post === data) return;
  const antes = c.data_post, nomeAntes = c.card;
  c.data_post = data; rotear();
  if (DEMO) return toast(`Modo demonstração: ${L.fmtData(data)} não foi salvo no Trello.`);
  try {
    const j = await chamarApi('/api/diag?op=mudar-data', {card: id, data});
    c.card = j.nome || c.card;
    const cru = estado.cards.find((x) => x.id === id); if (cru) { cru.data_post = data; cru.card = c.card; }
    toast(`Data mudada para ${L.fmtData(data)} no Trello.`);
  } catch (err) { c.data_post = antes; c.card = nomeAntes; rotear(); toast('Não mudou a data: ' + err.message); }
}

function telaLinha() {
  const hoje = estado.hoje || new Date().toISOString().slice(0, 10);
  linhaIni ||= segundaDe(hoje);
  const ini = linhaIni, n = linhaDias, fim = somaDias(ini, n - 1);
  const dias = Array.from({length: n}, (_, i) => somaDias(ini, i));
  const doCli = (c) => L.ehCliente(c.cliente) && (!linhaCli || c.cliente === linhaCli);
  const pecas = estado.cp.filter((c) => doCli(c) && ETAPA_COR[c.etapa] && c.etapa !== 'Postado');
  // a barra vai de quando a peça entrou na etapa até a data de postagem (sem data: até hoje)
  const faixa = (c) => { let a = c.desde || c.data_post || hoje, b = c.data_post || hoje; if (b < a) [a, b] = [b, a]; return [a, b]; };
  const noPeriodo = (c) => { const [a, b] = faixa(c); return b >= ini && a <= fim; };
  const pistas = (lista) => { const fins = []; return lista.sort((x, y) => faixa(x)[0].localeCompare(faixa(y)[0])).map((c) => {
    const [a, b] = faixa(c); const ca = Math.max(0, entreDias(ini, a)), cb = Math.min(n - 1, entreDias(ini, b));
    let p = fins.findIndex((f) => f < ca); if (p < 0) { p = fins.length; fins.push(cb); } else fins[p] = cb;
    return {c, ca, cb, p}; }); };
  const agendados = (d) => estado.cp.filter((c) => doCli(c) && ['Aprovado, falta postar', 'Agendado', 'Postado'].includes(c.etapa) && c.data_post === d);
  const pessoas = [
    {nome: 'Débora', papel: 'Design', area: 'Design'},
    {nome: 'Editor', papel: 'Edição de vídeo', area: 'Edição de vídeo'}].map((x) => {
      const minhas = pecas.filter((c) => c.area === x.area && !['Aprovado, falta postar', 'Agendado'].includes(c.etapa));
      const barras = pistas(minhas.filter(noPeriodo));
      const ajuste = minhas.filter((c) => c.etapa === 'Ajustes').length;
      return {...x, barras, pistasN: Math.max(1, ...barras.map((b) => b.p + 1)), carga: `${minhas.length} ${minhas.length === 1 ? 'peça' : 'peças'}${ajuste ? ` · ${ajuste} em ajuste` : ''}`, alerta: ajuste > 0}; });
  const grade = `var(--lnq) repeat(${n}, minmax(${n > 14 ? 30 : 52}px, 1fr))`;
  const fds = (d) => [0, 6].includes(new Date(d + 'T12:00:00').getDay());
  const celulas = (span) => dias.map((d, i) => h('div', {class: 'ln-cel' + (fds(d) ? ' fds' : '') + (d === hoje ? ' hoje' : ''), style: {gridColumn: i + 2, gridRow: `1 / span ${span}`}}));
  const barra = ({c, ca, cb, p}) => h('button', {class: 'ln-bar ln-' + ETAPA_COR[c.etapa], style: {gridColumn: `${ca + 2} / ${cb + 3}`, gridRow: p + 1},
      title: `${nomeCliente(c.cliente)} · ${L.tituloPeca ? L.tituloPeca(c) : c.card} · ${c.etapa}${c.data_post ? ' · posta ' + L.fmtData(c.data_post) : ''}`, onclick: () => revisarCard(c)},
    h('b', {}, nomeCliente(c.cliente)), h('span', {}, L.tituloPeca ? L.tituloPeca(c) : c.card));
  const linhaPessoa = (x) => h('div', {class: 'ln-row', style: {gridTemplateColumns: grade}},
    h('div', {class: 'ln-quem', style: {gridRow: `1 / span ${x.pistasN}`}}, avatar(x.nome), h('div', {}, h('b', {}, x.nome), h('small', {}, x.papel), h('small', {class: x.alerta ? 'warn' : 'ok'}, x.carga))),
    ...celulas(x.pistasN), ...x.barras.map(barra));
  const luana = (() => { const bs = dias.map((d, i) => ({d, i, q: agendados(d).length})).filter((x) => x.q);
    return h('div', {class: 'ln-row', style: {gridTemplateColumns: grade}},
      h('div', {class: 'ln-quem'}, avatar('Luana'), h('div', {}, h('b', {}, 'Luana'), h('small', {}, 'Social media'), h('small', {class: 'ok'}, `${bs.reduce((s, x) => s + x.q, 0)} posts no período`))),
      ...celulas(1), ...bs.map((x) => h('div', {class: 'ln-bar ln-ok', style: {gridColumn: `${x.i + 2} / ${x.i + 3}`, gridRow: 1}, title: agendados(x.d).map((c) => nomeCliente(c.cliente)).join(', ')},
        h('b', {class: 'num'}, x.q), h('span', {}, x.q === 1 ? 'post' : 'posts')))); })();
  // Semana: uma coluna por dia, com os cards da peça empilhados (dia da postagem)
  if (n === 7) {
    const diaDe = (c) => c.data_post || (c.etapa !== 'Postado' ? hoje : null);
    const todas = estado.cp.filter((c) => doCli(c) && ETAPA_COR[c.etapa]);
    const ordem = Object.keys(ETAPA_COR);
    const doDia = (d) => todas.filter((c) => diaDe(c) === d).sort((x, y) => ordem.indexOf(x.etapa) - ordem.indexOf(y.etapa));
    const cartao = (c) => h('button', {class: 'sw-card ln-' + ETAPA_COR[c.etapa], onclick: () => revisarCard(c), title: c.data_post ? 'Arraste para outro dia para mudar a data' : 'Sem data de postagem no Trello', ...arrastavel(c)},
      h('b', {}, nomeCliente(c.cliente)), h('span', {class: 'sw-t'}, L.tituloPeca ? L.tituloPeca(c) : c.card),
      h('span', {class: 'sw-p'}, h('i', {class: 'mc-quem'}, c.area === 'Edição de vídeo' ? 'E' : 'D'), c.etapa === 'Aprovação interna' ? 'Sua revisão' : c.etapa));
    const total = dias.reduce((s2, d) => s2 + doDia(d).length, 0);
    const clientesS = [...new Set(estado.cp.filter((c) => L.ehCliente(c.cliente)).map((c) => c.cliente))].sort();
    return casca('Linha do tempo', 'Semana: cada peça aparece no dia da postagem. Sem data de postagem, fica no dia de hoje.', [
        h('select', {class: 'ln-sel', 'aria-label': 'Cliente', onchange: (e) => { linhaCli = e.target.value; rotear(); }},
          h('option', {value: ''}, 'Todos os clientes'), clientesS.map((c) => h('option', {value: c, selected: c === linhaCli || null}, nomeCliente(c)))),
        h('button', {class: 'btn sec', onclick: sincronizarAgora}, ic('refresh', 14), 'Atualizar do Trello')],
      h('div', {class: 'ln-barra'},
        h('div', {class: 'ln-vistas', role: 'group', 'aria-label': 'Período'}, [[7, 'Semana'], [14, '2 semanas'], [28, 'Mês']].map(([q, t]) => h('button', {class: q === linhaDias ? 'on' : null, 'aria-pressed': String(q === linhaDias), onclick: () => { linhaDias = q; rotear(); }}, t))),
        h('div', {class: 'ln-nav'}, h('button', {'aria-label': 'Semana anterior', onclick: () => { linhaIni = somaDias(linhaIni, -7); rotear(); }}, ic('chevron-left', 16)),
          h('b', {class: 'num'}, `${L.fmtData(ini)} a ${L.fmtData(fim)}`), h('button', {'aria-label': 'Próxima semana', onclick: () => { linhaIni = somaDias(linhaIni, 7); rotear(); }}, ic('chevron-right', 16)),
          ini !== segundaDe(hoje) ? h('button', {class: 'ln-hojebtn', onclick: () => { linhaIni = segundaDe(hoje); rotear(); }}, 'Hoje') : null),
        h('span', {class: 'muted', style: {fontSize: '13px'}}, `${total} ${total === 1 ? 'peça' : 'peças'} na semana`)),
      h('div', {class: 'sw'}, dias.map((d) => { const l = doDia(d), sem = new Date(d + 'T12:00:00').getDay();
        return h('section', {class: 'sw-dia' + (d === hoje ? ' hoje' : '') + ([0, 6].includes(sem) ? ' fds' : '') + (l.length ? '' : ' vaz'), ...alvoData(d)},
          h('header', {}, h('span', {}, ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][sem]), h('b', {class: 'num'}, d.slice(8)), l.length ? h('small', {}, l.length) : null),
          h('div', {class: 'sw-lista'}, l.length ? l.map(cartao) : h('p', {class: 'sw-nada'}, 'Nada para este dia'))); })),
      h('div', {class: 'ln-leg'}, LEGENDA_LINHA.map(([k, t]) => h('span', {}, h('i', {class: 'ln-' + k}), t)), h('span', {}, h('i', {class: 'mc-quem'}, 'D'), 'Débora'), h('span', {}, h('i', {class: 'mc-quem'}, 'E'), 'Editor')));
  }
  // Mês: calendário mensal (semanas em linhas), cada peça no dia da postagem
  if (n === 28) {
    linhaMes ||= hoje.slice(0, 8) + '01';
    const m0 = linhaMes, ano = +m0.slice(0, 4), mes = +m0.slice(5, 7);
    const ultimo = new Date(ano, mes, 0).getDate();
    const gIni = segundaDe(m0), gFim = somaDias(segundaDe(somaDias(m0, ultimo - 1)), 6);
    const dl = Array.from({length: entreDias(gIni, gFim) + 1}, (_, i) => somaDias(gIni, i));
    const diaDe = (c) => c.data_post || (c.etapa !== 'Postado' ? hoje : null);
    const todas = estado.cp.filter((c) => doCli(c) && ETAPA_COR[c.etapa]);
    const porDia = {}; for (const c of todas) { const d = diaDe(c); if (d && d >= gIni && d <= gFim) (porDia[d] ||= []).push(c); }
    const ordem = Object.keys(ETAPA_COR);
    const chip = (c) => h('button', {class: 'mc-chip ln-' + ETAPA_COR[c.etapa], title: `${nomeCliente(c.cliente)} · ${L.tituloPeca ? L.tituloPeca(c) : c.card} · ${c.etapa}${c.data_post ? '' : ' · sem data de postagem'}`, onclick: () => revisarCard(c), ...arrastavel(c)},
      h('i', {class: 'mc-quem'}, c.area === 'Edição de vídeo' ? 'E' : 'D'), h('b', {}, nomeCliente(c.cliente)), h('span', {}, L.tituloPeca ? L.tituloPeca(c) : c.card));
    const celula = (d) => { const l = (porDia[d] || []).sort((x, y) => ordem.indexOf(x.etapa) - ordem.indexOf(y.etapa)); const aberto = linhaAbertos.has(d);
      const fora = d.slice(0, 7) !== m0.slice(0, 7), sem = new Date(d + 'T12:00:00').getDay();
      return h('div', {class: 'mc-dia' + (fora ? ' fora' : '') + ([0, 6].includes(sem) ? ' fds' : '') + (d === hoje ? ' hoje' : '') + (l.length ? '' : ' vaz'), ...alvoData(d)},
        h('div', {class: 'mc-num'}, h('b', {class: 'num'}, d.slice(8)), h('small', {}, ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][sem]), l.length ? h('small', {class: 'mc-q'}, l.length) : null),
        ...(aberto ? l : l.slice(0, 4)).map(chip),
        l.length > 4 ? h('button', {class: 'mc-mais', onclick: () => { aberto ? linhaAbertos.delete(d) : linhaAbertos.add(d); rotear(); }}, aberto ? 'mostrar menos' : `+${l.length - 4} mais`) : null); };
    const moverMes = (k) => { const d = new Date(ano, mes - 1 + k, 1); linhaMes = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; rotear(); };
    const clientesM = [...new Set(estado.cp.filter((c) => L.ehCliente(c.cliente)).map((c) => c.cliente))].sort();
    const noMes = todas.filter((c) => (diaDe(c) || '').slice(0, 7) === m0.slice(0, 7)).length;
    return casca('Linha do tempo', 'Mês: cada peça aparece no dia da postagem. Sem data de postagem, fica no dia de hoje.', [
        h('select', {class: 'ln-sel', 'aria-label': 'Cliente', onchange: (e) => { linhaCli = e.target.value; rotear(); }},
          h('option', {value: ''}, 'Todos os clientes'), clientesM.map((c) => h('option', {value: c, selected: c === linhaCli || null}, nomeCliente(c)))),
        h('button', {class: 'btn sec', onclick: sincronizarAgora}, ic('refresh', 14), 'Atualizar do Trello')],
      h('div', {class: 'ln-barra'},
        h('div', {class: 'ln-vistas', role: 'group', 'aria-label': 'Período'}, [[7, 'Semana'], [14, '2 semanas'], [28, 'Mês']].map(([q, t]) => h('button', {class: q === linhaDias ? 'on' : null, 'aria-pressed': String(q === linhaDias), onclick: () => { linhaDias = q; rotear(); }}, t))),
        h('div', {class: 'ln-nav'}, h('button', {'aria-label': 'Mês anterior', onclick: () => moverMes(-1)}, ic('chevron-left', 16)),
          h('b', {}, `${MESES[mes - 1][0].toUpperCase() + MESES[mes - 1].slice(1)} ${ano}`), h('button', {'aria-label': 'Próximo mês', onclick: () => moverMes(1)}, ic('chevron-right', 16)),
          m0.slice(0, 7) !== hoje.slice(0, 7) ? h('button', {class: 'ln-hojebtn', onclick: () => { linhaMes = null; rotear(); }}, 'Hoje') : null),
        h('span', {class: 'muted', style: {fontSize: '13px'}}, `${noMes} ${noMes === 1 ? 'peça' : 'peças'} no mês`)),
      h('div', {class: 'card mc'}, h('div', {class: 'mc-cab'}, ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((t) => h('div', {}, t))),
        h('div', {class: 'mc-grade'}, dl.map(celula))),
      h('div', {class: 'ln-leg'}, LEGENDA_LINHA.map(([k, t]) => h('span', {}, h('i', {class: 'ln-' + k}), t)), h('span', {}, h('i', {class: 'mc-quem'}, 'D'), 'Débora'), h('span', {}, h('i', {class: 'mc-quem'}, 'E'), 'Editor')));
  }
  const vazio = pessoas.every((x) => !x.barras.length) && !luana.querySelector('.ln-bar');
  const mover = (k) => { linhaIni = somaDias(linhaIni, k * (linhaDias === 28 ? 28 : 7)); rotear(); };
  const clientes = [...new Set(estado.cp.filter((c) => L.ehCliente(c.cliente)).map((c) => c.cliente))].sort();
  const posHoje = entreDias(ini, hoje);
  return casca('Linha do tempo', 'Cada barra é uma peça, do dia em que entrou na etapa até a data de postagem', [
      h('select', {class: 'ln-sel', 'aria-label': 'Cliente', onchange: (e) => { linhaCli = e.target.value; rotear(); }},
        h('option', {value: ''}, 'Todos os clientes'), clientes.map((c) => h('option', {value: c, selected: c === linhaCli || null}, nomeCliente(c)))),
      h('button', {class: 'btn sec', onclick: sincronizarAgora}, ic('refresh', 14), 'Atualizar do Trello')],
    h('div', {class: 'ln-barra'},
      h('div', {class: 'ln-vistas', role: 'group', 'aria-label': 'Período'}, [[7, 'Semana'], [14, '2 semanas'], [28, 'Mês']].map(([q, t]) => h('button', {class: q === linhaDias ? 'on' : null, 'aria-pressed': String(q === linhaDias), onclick: () => { linhaDias = q; rotear(); }}, t))),
      h('div', {class: 'ln-nav'}, h('button', {'aria-label': 'Período anterior', onclick: () => mover(-1)}, ic('chevron-left', 16)),
        h('b', {class: 'num'}, `${L.fmtData(ini)} a ${L.fmtData(fim)}`), h('button', {'aria-label': 'Próximo período', onclick: () => mover(1)}, ic('chevron-right', 16)),
        ini !== segundaDe(hoje) ? h('button', {class: 'ln-hojebtn', onclick: () => { linhaIni = segundaDe(hoje); rotear(); }}, 'Hoje') : null)),
    h('div', {class: 'card ln'}, h('div', {class: 'ln-in', style: {minWidth: `calc(var(--lnq) + ${n * (n > 14 ? 30 : 52)}px)`}},
      h('div', {class: 'ln-cab', style: {gridTemplateColumns: grade}}, h('div', {class: 'ln-quem-cab'}, 'Pessoa'),
        dias.map((d) => h('div', {class: 'ln-dia' + (fds(d) ? ' fds' : '') + (d === hoje ? ' hoje' : '')}, h('b', {class: 'num'}, d.slice(8)), h('small', {}, 'DSTQQSS'[new Date(d + 'T12:00:00').getDay()])))),
      ...pessoas.map(linhaPessoa), luana,
      posHoje >= 0 && posHoje < n ? h('div', {class: 'ln-hoje', style: {left: `calc(var(--lnq) + (100% - var(--lnq)) * ${(posHoje + 0.5) / n})`}}) : null),
      vazio ? h('div', {class: 'vazio', style: {margin: '16px'}}, 'Nenhuma peça neste período.') : null),
    h('div', {class: 'ln-leg'}, LEGENDA_LINHA.map(([k, t]) => h('span', {}, h('i', {class: 'ln-' + k}), t)), h('span', {class: 'ln-leg-hoje'}, h('i', {}), 'Hoje')));
}

// Respostas do cliente pelo link de aprovação que não têm card no Trello (artigos, e-mails, calendário importado):
// a Luana vê aqui o que foi aprovado ou pediu ajuste, copia o texto e marca como publicado.
// Falta postar: aprovado pelo cliente, com data de hoje ou já passada (até 30 dias; mais velho vai para a limpeza)
function blocoFaltaPostar() {
  const hoje = estado.hoje, desde = L.mais(hoje, -30);
  const lista = estado.cp.filter((c) => c.etapa === 'Aprovado, falta postar' && c.data_post && c.data_post <= hoje && c.data_post >= desde && L.ehCliente(c.cliente))
    .sort((a, b) => a.data_post.localeCompare(b.data_post));
  if (!lista.length) return null;
  const atras = lista.filter((c) => c.data_post < hoje).length;
  return h('div', {class: 'card sec falta-postar'},
    h('h2', {}, ic('alert', 16), `Falta postar (${lista.length})`),
    h('div', {class: 'sub'}, `Já aprovado pelo cliente.${atras ? ` ${atras} com a data já passada.` : ''} Agende ou publique hoje e mova o card no Trello.`),
    h('div', {class: 'tabela-lista'}, h('table', {}, h('tbody', {}, lista.map((c) => h('tr', {},
      h('td', {class: 'num ' + (c.data_post < hoje ? 'bad' : '')}, L.fmtData(c.data_post), c.data_post < hoje ? h('small', {style: {display: 'block'}}, (() => { const n = Math.round((new Date(hoje + 'T12:00:00') - new Date(c.data_post + 'T12:00:00')) / 864e5); return n === 1 ? 'há 1 dia' : `há ${n} dias`; })()) : h('small', {style: {display: 'block'}}, 'hoje')),
      h('td', {class: 'quebra'}, h('b', {}, nomeCliente(c.cliente)), ' · ', L.tituloPeca ? L.tituloPeca(c) : c.card),
      h('td', {class: 'r'}, c.link ? h('a', {class: 'btn sec', href: c.link, target: '_blank', rel: 'noopener'}, ic('external-link', 14), 'Abrir no Trello') : null)))))));
}

function blocoAprovadosLink() {
  const corte = new Date(Date.now() - 21 * 864e5).toISOString();
  const ORD = {ajuste: 0, aprovado: 1, publicado: 2};
  const lista = (estado.calendario || []).filter((p) => ['aprovado', 'ajuste', 'publicado'].includes(p.status) && !String(p.id).startsWith('tr-') && (p.decidido_em || '') >= corte)
    .sort((a, b) => ORD[a.status] - ORD[b.status] || (a.data || '').localeCompare(b.data || ''));
  if (!lista.length) return null;
  const tacita = (p) => /autom[áa]tica/i.test(p.decidido_por || '');
  const verTexto = (p) => {
    const t = [p.texto, p.legenda && '\n' + p.legenda, p.hashtags && '\n' + p.hashtags].filter(Boolean).join('\n');
    const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa', style: {maxWidth: '760px'}},
      h('h2', {}, p.tema || 'Peça'), h('p', {class: 'muted'}, `${nomeCliente(p.cliente)} · ${p.formato || ''}`),
      p.status === 'ajuste' && p.comentario_cliente ? h('div', {class: 'alerta-aj'}, h('b', {}, 'Ajuste pedido: '), p.comentario_cliente) : null,
      h('pre', {class: 'texto-peca'}, t || 'Sem texto cadastrado.'),
      h('div', {class: 'linha'}, h('button', {class: 'btn sec', onclick: () => m.remove()}, 'Fechar'),
        t ? h('button', {class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(t); toast('Texto copiado.'); } catch { toast('Não deu para copiar: selecione o texto.'); } }}, ic('copy', 14), 'Copiar texto') : null)));
    document.body.append(m);
  };
  // Depois do ajuste: a Luana coloca o texto corrigido (e a arte nova, se mudou) e a peça volta para o cliente aprovar pelo mesmo link
  const novaVersao = (p) => {
    const texto = h('textarea', {rows: 14, style: {width: '100%', fontFamily: 'inherit', fontSize: '14px', lineHeight: '1.5'}}, p.texto || '');
    const leg = p.legenda != null || !/artigo/i.test(p.formato || '') ? h('textarea', {rows: 4, style: {width: '100%', fontFamily: 'inherit'}}, p.legenda || '') : null;
    const arte = h('input', {type: 'url', value: p.link_peca || '', placeholder: 'Link da arte nova (Drive, Canva...), se mudou', style: {width: '100%'}});
    const salvarB = h('button', {class: 'btn', onclick: async () => {
      if (!texto.value.trim()) return toast('O texto não pode ficar vazio.');
      if (texto.value.trim() === (p.texto || '').trim() && arte.value.trim() === (p.link_peca || '') && (!leg || leg.value === (p.legenda || ''))) return toast('Nada mudou: cole o texto com o ajuste feito.');
      if (DEMO) return toast('Modo demonstração: nada foi salvo.');
      salvarB.disabled = true; salvarB.textContent = 'Enviando...';
      const mud = {texto: texto.value.trim(), link_peca: arte.value.trim() || null, status: 'enviado', versao: (p.versao || 1) + 1, ajuste_anterior: p.comentario_cliente || null,
        comentario_cliente: null, decidido_em: null, decidido_por: null};
      if (leg) mud.legenda = leg.value.trim() || null;
      const {error} = await sb.from('calendario').update(mud).eq('id', p.id);
      if (error) { salvarB.disabled = false; salvarB.textContent = 'Enviar nova versão'; return toast('Não salvou: ' + error.message); }
      Object.assign(p, mud); m.remove();
      // acha o link em que esta peça está (link separado com ela, ou o link geral do cliente)
      let url = null;
      try { const j = await chamarApi('/api/diag?op=links', {cliente: p.cliente}); const l = j.links.find((x) => x.idsLista?.includes(p.id)) || (!p.grupo && j.links.find((x) => !x.idsLista)); url = l?.url || null; } catch {}
      const msg = `Olá! Fiz o ajuste que você pediu em "${p.tema || 'sua peça'}". É só abrir o link abaixo para ver a nova versão e aprovar:\n\n${url || '(gere um link em Clientes → Gerar link)'}`;
      const m2 = h('div', {class: 'modal', onclick: (e) => e.target === m2 && m2.remove()}, h('div', {class: 'caixa'},
        h('h2', {}, 'Nova versão enviada'), h('p', {class: 'muted'}, url ? 'A peça já aparece de novo no link para o cliente aprovar, marcada como "Nova versão". Mande esta mensagem para ele:' : 'A peça voltou para aprovação, mas não achei um link ativo com ela. Gere um link para o cliente.'),
        h('pre', {class: 'texto-peca', style: {whiteSpace: 'pre-wrap'}}, msg),
        h('div', {class: 'linha'}, h('button', {class: 'btn sec', onclick: () => m2.remove()}, 'Fechar'),
          h('button', {class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(msg); toast('Mensagem copiada.'); } catch { toast('Selecione e copie o texto.'); } }}, ic('copy', 14), 'Copiar mensagem'))));
      document.body.append(m2); rotear();
    }}, ic('send', 14), 'Enviar nova versão');
    const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa', style: {maxWidth: '760px'}},
      h('h2', {}, `Nova versão: ${p.tema || 'peça'}`), h('p', {class: 'muted'}, `${nomeCliente(p.cliente)} · ${p.formato || ''}`),
      p.comentario_cliente ? h('div', {class: 'alerta-aj'}, h('b', {}, 'O que o cliente pediu: '), p.comentario_cliente) : null,
      h('label', {class: 'campo'}, h('span', {}, 'Texto com o ajuste feito'), texto),
      leg ? h('label', {class: 'campo'}, h('span', {}, 'Legenda'), leg) : null,
      h('label', {class: 'campo'}, h('span', {}, 'Arte (opcional)'), arte),
      h('p', {class: 'muted f'}, 'Ao enviar, a peça volta para "Aguardando aprovação" no mesmo link, com o aviso de nova versão e o pedido do cliente.'),
      h('div', {class: 'linha'}, h('button', {class: 'btn sec', onclick: () => m.remove()}, 'Cancelar'), salvarB)));
    document.body.append(m);
  };
  // marca ou desmarca como publicado; a peça continua na lista (só muda a etiqueta)
  const publicar = async (p, bt, novo) => {
    if (novo === 'publicado' && !confirm(`Marcar "${p.tema || 'esta peça'}" como publicada?`)) return;
    if (DEMO) return toast('Modo demonstração: nada foi salvo.');
    bt.disabled = true;
    const {error} = await sb.from('calendario').update({status: novo}).eq('id', p.id);
    if (error) { bt.disabled = false; return toast('Não salvou: ' + error.message); }
    p.status = novo; toast(novo === 'publicado' ? 'Marcado como publicado.' : 'Voltou para aprovado.'); rotear();
  };
  const pend = lista.filter((p) => p.status !== 'publicado').length;
  return h('div', {class: 'card sec aprov-link'},
    h('h2', {}, ic('check-check', 16), `Respostas dos clientes para dar andamento (${pend})`),
    h('div', {class: 'sub'}, 'Aprovações e ajustes feitos pelo link que não estão no Trello. Pediu ajuste: faça a correção e clique em "Enviar nova versão". Aprovado: publique e marque como publicado.'),
    h('div', {class: 'tabela-lista'}, h('table', {}, h('tbody', {}, lista.map((p) => h('tr', {},
      h('td', {}, h('span', {class: 'tag ' + (p.status === 'ajuste' ? 'warn' : p.status === 'publicado' ? 'cinza' : 'ok')}, p.status === 'ajuste' ? 'Pediu ajuste' : p.status === 'publicado' ? 'Publicado' : tacita(p) ? 'Aprovado (sem resposta)' : 'Aprovado')),
      h('td', {class: 'quebra'}, h('b', {}, p.tema || 'Peça'), h('small', {class: 'muted', style: {display: 'block'}},
        `${nomeCliente(p.cliente)} · ${p.decidido_por || ''} em ${new Date(p.decidido_em).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'})}`),
        p.status === 'ajuste' && p.comentario_cliente ? h('small', {class: 'aj', style: {display: 'block'}}, '“' + p.comentario_cliente + '”') : null),
      h('td', {class: 'r', style: {whiteSpace: 'nowrap'}}, h('button', {class: 'btn sec', onclick: () => verTexto(p)}, ic('eye', 14), 'Ver texto'), ' ',
        p.status === 'ajuste' ? h('button', {class: 'btn', onclick: () => novaVersao(p)}, ic('send', 14), 'Enviar nova versão') :
        p.status === 'aprovado' ? h('button', {class: 'btn', onclick: (e) => publicar(p, e.currentTarget, 'publicado')}, ic('check', 14), 'Marcar publicado')
          : p.status === 'publicado' ? h('button', {class: 'btn sec', title: 'Voltar para aprovado', onclick: (e) => publicar(p, e.currentTarget, 'aprovado')}, ic('refresh', 14), 'Desfazer') : null)))))));
}

function telaSemana() {
  const {cp, hoje} = estado;
  const ativos = estado.clientes.filter((c) => c.ativo !== false);
  const progs = ativos.map((c) => ({c, p: L.programacaoSemana(c.nome, cp, estado.calendario, hoje, {contato: c.contato, nomeExibicao: c.nome_exibicao})}));
  const com = progs.filter((x) => x.p.itens.length), sem = progs.filter((x) => !x.p.itens.length);
  const ex = progs[0]?.p;
  return casca('Programação da semana', ex ? `Semana de ${L.fmtData(ex.ini)} a ${L.fmtData(ex.fim)} · mensagem pronta para cada cliente` : '', null,
    h('p', {class: 'muted'}, 'Revise o texto e clique em "Abrir no WhatsApp": a conversa abre com a mensagem pronta, é só apertar enviar. Os posts vêm do calendário importado ou, se não houver, dos cards do Trello com data na semana.'),
    h('div', {class: 'grid g2'}, com.map(({c, p}) => {
      const txt = h('textarea', {rows: Math.min(16, p.itens.length + 8)}, p.texto);
      const num = (c.whatsapp || '').replace(/\D/g, '');
      return h('div', {class: 'card'}, h('h2', {}, nomeCliente(c.nome)), h('div', {class: 'sub'}, `${p.itens.length} ${p.itens.length === 1 ? 'post' : 'posts'} · ${c.contato || 'sem contato cadastrado'}`), txt,
        h('div', {class: 'linha', style: {marginTop: '10px', gap: '8px', display: 'flex', flexWrap: 'wrap'}},
          num ? h('a', {class: 'btn ok', target: '_blank', rel: 'noopener', href: `https://wa.me/${num}`, onclick: (e) => { e.currentTarget.href = `https://wa.me/${num}?text=${encodeURIComponent(txt.value)}`; }}, 'Abrir no WhatsApp')
            : h('a', {class: 'btn sec', href: '#/config'}, 'Cadastrar WhatsApp do cliente'),
          h('button', {class: 'btn sec', onclick: () => { navigator.clipboard.writeText(txt.value).then(() => toast('Mensagem copiada.')); }}, 'Copiar texto'),
          h('button', {class: 'btn sec', onclick: async () => {
            if (DEMO) return toast('Modo demonstração.');
            try { const r = await chamarApi('/api/link-aprovacao', {cliente: c.nome, periodo: `Semana de ${L.fmtData(p.ini)}`});
              if (!r.pecas) return toast(`Nenhuma peça da ${nomeCliente(c.nome)} esperando aprovação. No Trello, mova os cards para "Aprovação do Cliente" e gere de novo.`);
              txt.value = txt.value.replace(/\n\nPara aprovar as peças[\s\S]*$/, '') + `\n\nPara aprovar as peças (sem resposta em 48h úteis, seguem aprovadas), é só abrir o link abaixo:\n\n${r.url}`;
              toast(`Link incluído: ${r.pecas} ${r.pecas === 1 ? 'peça' : 'peças'} para aprovar.` + (r.semLink ? ` Atenção: ${r.semLink} sem arte para o cliente ver (anexe a imagem no card ou cole o link do Drive).` : '')); } catch (e) { toast(e.message); }
          }}, '🔗 Incluir link de aprovação')));
    })),
    sem.length ? h('p', {class: 'muted sec'}, 'Sem posts nesta semana: ' + sem.map((x) => nomeCliente(x.c.nome)).join(', ') + '.') : null);
}

// =================== GESTÃO (só a Cilene vê) ===================
const brl = (v) => (v == null || isNaN(v) ? '—' : Number(v).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL', maximumFractionDigits: 0}));
const corSem = {ok: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--bad)', cinza: '#B4B1C3'};
const corRisco = {'Risco': 'var(--bad)', 'Atenção': 'var(--warn)', 'Saudável': 'var(--ok)'};
const calcRent = () => L.rentabilidade({...estado.g, cards: estado.cp, hoje: estado.hoje});
async function recarregar(msg) { if (msg && !DEMO) toast(msg); if (!DEMO) await carregarDados(); rotear(); }

function modalForm(titulo, campos, aoSalvar) {
  const vals = {};
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa', style: {maxWidth: '520px'}}, h('h2', {}, titulo),
    h('div', {class: 'form'}, campos.map((c) => {
      vals[c.k] = c.v ?? '';
      const el = c.opcoes ? h('select', {onchange: (e) => (vals[c.k] = e.target.value)}, c.opcoes.map(([v, t]) => h('option', {value: v, selected: String(v) === String(c.v ?? '')}, t)))
        : c.tipo === 'area' ? h('textarea', {rows: 3, oninput: (e) => (vals[c.k] = e.target.value)}, c.v || '')
        : h('input', {type: c.tipo || 'text', value: c.v ?? '', placeholder: c.ph || '', oninput: (e) => (vals[c.k] = e.target.value)});
      return h('label', {}, h('span', {}, c.t), el);
    })),
    h('div', {class: 'linha', style: {display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '12px'}},
      h('button', {class: 'btn sec', onclick: () => m.remove()}, 'Cancelar'),
      h('button', {class: 'btn', onclick: async () => { try { await aoSalvar(vals); m.remove(); } catch (e) { toast(e.message); } }}, 'Salvar'))));
  document.body.append(m);
}
const num = (v) => (v === '' || v == null ? null : +String(v).replace(',', '.'));

// ---------- Financeiro: o mês inteiro num lugar só, e quanto dá para dar de bônus ----------
let mesFin = null;
const nomeMes = (m) => { const [a, mm] = m.split('-'); return ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'][+mm - 1] + ' de ' + a; };
const somaMes = (m, n) => { const d = new Date(m + '-01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
// ---------- Caixa da Mzen: reserva separada mês a mês (parametros caixa_AAAA-MM) ----------
function caixaMzen(mes) {
  const p = estado.g.parametros || {};
  const meses = Object.keys(p).filter((k) => /^caixa_\d{4}-\d{2}$/.test(k)).sort();
  const total = (+p.caixa_inicial || 0) + meses.filter((k) => k.slice(6) <= mes).reduce((t, k) => t + (+p[k] || 0), 0);
  return {mes: +p['caixa_' + mes] || 0, total, inicial: +p.caixa_inicial || 0, historico: meses.map((k) => [k.slice(6), +p[k] || 0]).filter(([, v]) => v)};
}
function blocoCaixa(F, S, cx) {
  const custoMes = S.impostos + S.equipe + S.fixas + S.extras;
  const meta = Math.round((3 * custoMes) / 1000) * 1000;
  const avulsos = (F.entradas.jobs || []).concat(F.entradas.eventos || []).reduce((t, j) => t + (+j.lucro || ((+j.valor || 0) - (+j.custo || 0))), 0);
  const sug20 = Math.max(0, Math.floor((F.resultado * 0.2) / 100) * 100);
  const sugAv = Math.max(0, Math.floor(avulsos / 100) * 100);
  const pctMeta = meta ? Math.min(100, Math.round((100 * cx.total) / meta)) : 0;
  const meses = custoMes ? cx.total / custoMes : 0;
  const salvarCx = async (valor) => {
    const v = Math.max(0, Math.round(+valor || 0));
    try { await salvar('parametros', [{chave: 'caixa_' + mesFin, valor: v}], 'chave'); await recarregar(v ? `Reserva de ${brl(v)} registrada em ${nomeMes(mesFin).toLowerCase()}.` : 'Reserva do mês zerada.'); }
    catch (e) { toast('Não salvou: ' + e.message); }
  };
  const campo = h('input', {type: 'number', min: '0', step: '100', value: cx.mes || '', placeholder: 'R$ deste mês', class: 'cx-in', 'aria-label': 'Valor da reserva deste mês'});
  return h('div', {class: 'card sec caixa-mzen'},
    h('div', {class: 'cx-cab'}, h('div', {}, h('h2', {}, ic('shield', 16), 'Caixa da Mzen'),
      h('div', {class: 'sub'}, 'Uma reserva para meses fracos, atraso de cliente e oportunidades. O valor é decidido mês a mês; o que você separar sai da sobra, não do bônus.')),
      h('div', {class: 'cx-tot'}, h('small', {}, 'Guardado até agora'), h('b', {class: 'num'}, brl(cx.total)), h('span', {}, custoMes ? `cobre ${meses.toFixed(1).replace('.', ',')} ${meses >= 0.95 && meses < 1.05 ? 'mês' : 'meses'} de custos` : ''))),
    h('div', {class: 'cx-meta'}, h('div', {class: 'cx-barra'}, h('i', {style: {width: pctMeta + '%'}})),
      h('span', {}, `Meta: 3 meses de custos da operação (${brl(meta)}) · ${pctMeta}%`)),
    h('div', {class: 'cx-mes'},
      h('div', {}, h('b', {}, `Quanto separar em ${nomeMes(mesFin).toLowerCase()}`),
        h('div', {class: 'cx-sug'},
          sug20 ? h('button', {class: 'chip', onclick: () => { campo.value = sug20; }}, `20% do resultado · ${brl(sug20)}`) : null,
          sugAv ? h('button', {class: 'chip', onclick: () => { campo.value = sugAv; }}, `Lucro dos jobs avulsos · ${brl(sugAv)}`) : null,
          sug20 && sugAv ? h('button', {class: 'chip', onclick: () => { campo.value = Math.max(sug20, sugAv); }}, `O maior dos dois · ${brl(Math.max(sug20, sugAv))}`) : null)),
      h('div', {class: 'cx-acao'}, campo, h('button', {class: 'btn', onclick: () => salvarCx(campo.value)}, cx.mes ? 'Atualizar' : 'Separar'))),
    cx.historico.length ? h('div', {class: 'cx-hist'}, cx.historico.slice(-6).map(([m, v]) => h('span', {}, `${nomeMes(m).split(' ')[0].slice(0, 3)}/${m.slice(2, 4)} `, h('b', {class: 'num'}, brl(v))))) : null);
}

function telaFinanceiro() {
  const g = estado.g; mesFin ||= estado.hoje.slice(0, 7);
  const F = L.financeiroMes({mes: mesFin, ...g, contratos: contratosDoMes(mesFin), despesas: g.despesas, jobs: g.jobs || [], bonus: g.bonus || []});
  const vidFin = porVideo().map((c) => [c, receitaVideo(c, mesFin)]).filter(([, r]) => r && r.valor);
  const E = F.entradas, S = F.saidas, Rg = F.regra;
  const cx = caixaMzen(mesFin);
  const pessoas = [...new Set([...g.fornecedores.filter((f) => f.ativo !== false).map((f) => f.nome), ...estado.equipe.map((e) => (e.nome || '').split(' ')[0]).filter(Boolean)])];
  const clientes = [['', '—'], ...estado.clientes.map((c) => [c.nome, c.nome_exibicao || c.nome])];
  const STJ = [['proposta', 'Proposta'], ['fechado', 'Fechado'], ['entregue', 'Entregue (a receber)'], ['recebido', 'Recebido'], ['perdido', 'Perdido']];
  const editarJob = (j) => modalForm(j ? 'Editar job' : 'Novo job avulso', [
    {k: 'descricao', t: 'O que é o job', v: j?.descricao, ph: 'ex.: vídeo institucional, site, campanha'},
    {k: 'cliente', t: 'Cliente', v: j?.cliente || '', opcoes: clientes},
    {k: 'fechado_por', t: 'Quem fechou', v: j?.fechado_por || '', opcoes: [['', '—'], ...pessoas.map((p) => [p, p])]},
    {k: 'data', t: 'Mês em que conta (data do job)', v: j?.data || estado.hoje, tipo: 'date'},
    {k: 'valor', t: 'Valor cobrado (R$)', v: j?.valor, tipo: 'number'},
    {k: 'custo', t: 'Custo direto (R$): freela, impressão, mídia', v: j?.custo ?? 0, tipo: 'number'},
    {k: 'status', t: 'Situação', v: j?.status || 'fechado', opcoes: STJ},
    {k: 'recebe_em', t: 'Recebe em', v: j?.recebe_em || '', tipo: 'date'},
    {k: 'observacoes', t: 'Observações', v: j?.observacoes, tipo: 'area'}],
    async (v) => {
      if (!v.descricao) throw new Error('Diga o que é o job.');
      const linha = {descricao: v.descricao, cliente: v.cliente || null, fechado_por: v.fechado_por || null, data: v.data || estado.hoje, valor: num(v.valor) || 0, custo: num(v.custo) || 0,
        status: v.status, recebe_em: v.recebe_em || null, observacoes: v.observacoes || null};
      if (DEMO) { if (j) Object.assign(j, linha); else g.jobs.push({id: Date.now(), ...linha}); return rotear(); }
      if (j) { const {error} = await sb.from('jobs').update(linha).eq('id', j.id); if (error) throw error; } else await salvar('jobs', [linha]);
      mesFin = String(linha.data).slice(0, 7); await recarregar('Job salvo.');
    });
  const darBonus = (pre) => modalForm('Registrar bônus', [
    {k: 'pessoa', t: 'Para quem', v: pre?.pessoa || '', opcoes: [['', '—'], ...pessoas.map((p) => [p, p])]},
    {k: 'valor', t: 'Valor (R$)', v: pre?.valor, tipo: 'number'},
    {k: 'motivo', t: 'Motivo', v: pre?.motivo || '', ph: 'ex.: fechou o job X'},
    {k: 'status', t: 'Situação', v: 'aprovado', opcoes: [['aprovado', 'Aprovado (vai pagar)'], ['pago', 'Já pago']]}],
    async (v) => {
      if (!v.pessoa || !num(v.valor)) throw new Error('Escolha a pessoa e o valor.');
      const linha = {pessoa: v.pessoa, mes: mesFin, valor: num(v.valor), motivo: v.motivo || null, job_id: pre?.job_id || null, status: v.status};
      if (DEMO) { g.bonus.push({id: Date.now(), ...linha}); return rotear(); }
      await salvar('bonus', [linha]); await recarregar('Bônus registrado.');
    });
  const mudarBonus = async (b, status) => { if (DEMO) { b.status = status; return rotear(); } const {error} = await sb.from('bonus').update({status}).eq('id', b.id); if (error) return toast(error.message); await recarregar(); };
  const apagarBonus = async (b) => { if (DEMO) { g.bonus.splice(g.bonus.indexOf(b), 1); return rotear(); } const {error} = await sb.from('bonus').delete().eq('id', b.id); if (error) return toast(error.message); await recarregar('Bônus removido.'); };
  const regras = () => modalForm('Regras de bônus', [
    {k: 'comissao_job_pct', t: 'Comissão de quem fecha um job avulso (% do lucro do job)', v: Rg.comissaoPct, tipo: 'number'},
    {k: 'lucro_minimo_pct', t: 'Lucro que fica na empresa antes de qualquer bônus (% da receita do mês)', v: Rg.minimoPct, tipo: 'number'},
    {k: 'fundo_bonus_pct', t: 'Parte do que passar do lucro mínimo que pode virar bônus (%)', v: Rg.fundoPct, tipo: 'number'}],
    async (v) => {
      const linhas = ['comissao_job_pct', 'lucro_minimo_pct', 'fundo_bonus_pct'].map((k) => ({chave: k, valor: num(v[k])}));
      if (DEMO) { linhas.forEach((l) => (g.parametros[l.chave] = l.valor)); return rotear(); }
      await salvar('parametros', linhas, 'chave'); await recarregar('Regras salvas.');
    });
  const linhaV = (rot, v, cls = '', sub) => h('div', {class: 'fl ' + cls}, h('span', {}, rot, sub ? h('small', {}, sub) : null), h('b', {class: 'num'}, brl(v)));
  const veredito = F.antesBonus <= Rg.minimo
    ? ['bad', 'circle-x', 'Este mês não dá para dar bônus', `O resultado antes de bônus (${brl(F.antesBonus)}) não passa do lucro mínimo que fica na empresa (${brl(Rg.minimo)}, ${Rg.minimoPct}% da receita).`]
    : Rg.disponivel > 0
      ? ['ok', 'circle-check', `Dá para dar até ${brl(Rg.disponivel)} de bônus este mês`, `Passou ${brl(Rg.excedente)} do lucro mínimo; ${Rg.fundoPct}% disso (${brl(Rg.fundo)}) é o fundo de bônus${S.bonus ? `, e ${brl(S.bonus)} já foram dados` : ''}.`]
      : ['warn', 'alert', 'O fundo de bônus do mês já foi usado', `Fundo de ${brl(Rg.fundo)}, já dado ${brl(S.bonus)}.`];
  return casca('Financeiro', 'Tudo que entra e sai no mês, num lugar só, e quanto dá para dar de bônus', [botaoOlho(),
      h('button', {class: 'btn sec', onclick: regras}, ic('settings', 14), 'Regras de bônus'),
      h('button', {class: 'btn', onclick: () => editarJob(null)}, ic('plus', 14), 'Novo job')],
    h('div', {class: 'vistas-linha'},
      h('div', {class: 'mes-nav'}, h('button', {class: 'ic-btn', 'aria-label': 'Mês anterior', onclick: () => { mesFin = somaMes(mesFin, -1); rotear(); }}, ic('chevron-left')),
        h('b', {}, nomeMes(mesFin)), h('button', {class: 'ic-btn', 'aria-label': 'Próximo mês', onclick: () => { mesFin = somaMes(mesFin, 1); rotear(); }}, ic('chevron-right'))),
      h('span', {class: 'resumo'}, 'Contratos ativos + jobs avulsos + eventos da Produtora do mês')),
    h('div', {class: 'grid g4'},
      kpiX('Entradas do mês', brl(E.receita), {nota: `contratos ${brl(E.rContratos)} · jobs ${brl(E.rJobs)} · eventos ${brl(E.rEventos)}`, cor: 'var(--azul)'}),
      kpiX('Saídas do mês', brl(S.impostos + S.equipe + S.fixas + S.extras + S.custoJobs + S.custoEventos + S.bonus), {nota: 'equipe, fixas, impostos, custos diretos e bônus', cor: 'var(--muted2)'}),
      kpiX('Resultado', brl(F.resultado), {nota: F.pct == null ? '—' : `${F.pct}% das entradas · antes da sua retirada`, cor: F.resultado >= 0 ? 'var(--ok)' : 'var(--bad)', cls: F.resultado >= 0 ? '' : 'bad'}),
      kpiX('Fundo de bônus livre', brl(Rg.disponivel), {nota: `regra: ${Rg.fundoPct}% do que passa de ${Rg.minimoPct}% de lucro`, cor: Rg.disponivel > 0 ? 'var(--roxo)' : 'var(--line)'})),
    h('div', {class: 'grid g2 sec', style: {alignItems: 'start'}},
      h('div', {class: 'card'}, h('h2', {}, 'Posso dar bônus?'),
        h('div', {class: 'dec veredito ' + veredito[0]}, ic(veredito[1], 18), h('div', {}, h('b', {}, veredito[2]), h('div', {}, veredito[3]))),
        F.sugestoes.length ? [h('div', {class: 'exec-sec'}, 'Comissões sugeridas por job fechado'),
          F.sugestoes.map((x) => h('div', {class: 'sug'}, h('div', {}, h('b', {}, x.pessoa), ` fechou "${x.job.descricao}"`, h('div', {class: 'muted f'}, `lucro do job ${brl(x.job.lucro)} · ${Rg.comissaoPct}% = ${brl(x.valor)}`,
              x.valor > Rg.disponivel ? ' · passa do fundo livre do mês' : '')),
            h('button', {class: 'btn sec', onclick: () => darBonus({pessoa: x.pessoa, valor: x.valor, motivo: `Comissão: ${x.job.descricao}`, job_id: x.job.id})}, 'Registrar')))] : null,
        h('div', {class: 'exec-sec'}, 'Bônus deste mês'),
        F.bonusMes.length || (g.bonus || []).some((b) => b.mes === mesFin) ? h('div', {class: 'lista-bonus'}, (g.bonus || []).filter((b) => b.mes === mesFin).map((b) => h('div', {class: 'sug'},
          h('div', {}, h('b', {}, b.pessoa), ' · ', h('span', {class: 'num'}, brl(b.valor)), h('div', {class: 'muted f'}, b.motivo || '—')),
          h('span', {class: 'tag ' + (b.status === 'pago' ? 'ok' : 'warn')}, b.status === 'pago' ? 'Pago' : 'A pagar'),
          b.status !== 'pago' ? h('button', {class: 'btn sec', onclick: () => mudarBonus(b, 'pago')}, 'Marcar pago') : null,
          h('button', {class: 'ic-btn', title: 'Remover', onclick: () => apagarBonus(b)}, ic('trash', 15))))) : h('p', {class: 'muted'}, 'Nenhum bônus registrado neste mês.'),
        h('button', {class: 'btn sec', style: {marginTop: '8px'}, onclick: () => darBonus(null)}, ic('plus', 14), 'Registrar bônus')),
      h('div', {class: 'card'}, h('h2', {}, 'Conta do mês'), h('div', {class: 'sub'}, 'De cima para baixo: o que entra, o que sai e o que sobra'),
        h('div', {class: 'fluxo-fin'},
          linhaV('Contratos recorrentes', E.rContratos, 'ent', `${E.contratos.length} clientes` + vidFin.map(([c, r]) => ` · ${nomeCliente(c)} por vídeo: ${r.previsao ? 'previsão das notas' : 'notas recebidas no mês'} ${brl(r.valor)}`).join('')),
          linhaV('Jobs avulsos', E.rJobs, 'ent', `${E.jobs.length} no mês`),
          linhaV('Eventos da Produtora', E.rEventos, 'ent', `${E.eventos.length} no mês`),
          linhaV('Entradas', E.receita, 'tot'),
          linhaV('Impostos', -S.impostos, 'sai', `${g.parametros.aliquota_simples ?? 0}% do Simples`),
          linhaV('Equipe e fornecedores', -S.equipe, 'sai'),
          linhaV('Despesas fixas', -S.fixas, 'sai'),
          linhaV('Custos extras de clientes', -S.extras, 'sai'),
          linhaV('Custos diretos de jobs e eventos', -(S.custoJobs + S.custoEventos), 'sai'),
          linhaV('Resultado antes de bônus', F.antesBonus, 'tot'),
          linhaV('Bônus do mês', -S.bonus, 'sai'),
          linhaV('Resultado do mês', F.resultado, 'tot fim ' + (F.resultado >= 0 ? 'ok' : 'bad')),
          cx.mes ? linhaV('Reserva para o caixa da Mzen', -cx.mes, 'sai') : null,
          cx.mes ? linhaV('Sobra para a sua retirada', F.resultado - cx.mes, 'tot fim ' + (F.resultado - cx.mes >= 0 ? 'ok' : 'bad')) : null))),
    blocoCaixa(F, S, cx),
    h('div', {class: 'card sec'}, h('h2', {}, 'Jobs avulsos'), h('div', {class: 'sub'}, 'Trabalhos fora do contrato mensal: quem fechou, quanto entra e quanto sobra'),
      h('div', {class: 'tabela'}, h('table', {}, h('thead', {}, h('tr', {}, ['Data', 'Job', 'Cliente', 'Quem fechou', 'Valor', 'Custo', 'Lucro', 'Situação', ''].map((t, i) => h('th', {class: i >= 4 && i <= 6 ? 'r' : null}, t)))),
        h('tbody', {}, (g.jobs || []).filter((j) => String(j.data).slice(0, 7) === mesFin).sort((a, b) => (a.data < b.data ? 1 : -1)).map((j) => {
          const luc = (+j.valor || 0) - (+j.custo || 0) - (+j.valor || 0) * (g.parametros.aliquota_simples ?? 0) / 100;
          return h('tr', {class: 'clica', onclick: () => editarJob(j)}, h('td', {class: 'num'}, L.fmtData(j.data)), h('td', {}, j.descricao), h('td', {}, j.cliente ? nomeCliente(j.cliente) : '—'),
            h('td', {}, j.fechado_por || '—'), h('td', {class: 'r num'}, brl(j.valor)), h('td', {class: 'r num'}, brl(j.custo)), h('td', {class: 'r num ' + (luc >= 0 ? 'ok' : 'bad')}, brl(luc)),
            h('td', {}, h('span', {class: 'tag ' + (j.status === 'recebido' ? 'ok' : j.status === 'perdido' ? 'cinza' : j.status === 'proposta' ? '' : 'warn')}, (STJ.find(([v]) => v === j.status) || [, j.status])[1])),
            h('td', {}, ic('pencil', 14)));
        })))),
      (g.jobs || []).some((j) => String(j.data).slice(0, 7) === mesFin) ? null : h('p', {class: 'muted', style: {marginTop: '8px'}}, 'Nenhum job avulso neste mês. Clique em "Novo job".'),
      h('p', {class: 'muted f', style: {marginTop: '8px'}}, 'Lucro do job = valor − custo direto − imposto. A equipe fixa já está nas saídas do mês, por isso não entra de novo aqui.')));
}

// ---------- Caixa: contas a pagar e a receber, comprovante, saldo projetado e retiradas ----------
let mesCx = null;
const CAT_CX = {cliente: 'Cliente', avulso: 'Avulso', equipe: 'Equipe', fixa: 'Despesa fixa', imposto: 'Imposto', parcelamento: 'Parcelamento', retirada: 'Retirada', reembolso: 'Reembolso à Cilene', outro: 'Outro'};
const dataDoParam = (n) => (n ? String(Math.round(n)).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3') : null);
function argsCaixa(mes, adiant = {}, comDas = true) {
  const g = estado.g, pv = porVideo();
  const conta = (cl) => ((g.contratos || []).find((x) => x.cliente === cl) || {}).conta || 'mzen';
  // Clientes por vídeo (HCX) entram nota por nota, não como contrato
  const contratos = (g.contratos || []).filter((c) => !pv.includes(c.cliente));
  const outras = pv.flatMap((cl) => partesVideo(cl, mes, conta(cl)));
  const a = {mes, hoje: estado.hoje, contratos, outras, fornecedores: g.fornecedores, despesas: g.despesas, parametros: g.parametros, jobs: g.jobs || [], lancamentos: g.lancamentos || [], adiant};
  if (comDas) a.dasBase = L.faturamentoMzen(L.contasDoMes(argsCaixa(L.somaMesL(mes, -1), {}, false)));
  return a;
}
// O que o cliente por vídeo paga no mês, separado por nota: notas marcadas para este mês, a nota do mês anterior e a previsão da nota aberta
function partesVideo(cl, mes, conta) {
  const trab = somaMes(mes, -1), atual = estado.hoje.slice(0, 7), ls = linhasNota(cl), out = [];
  const grupo = (xs, chave, descricao, vence) => { const v = xs.reduce((t, l) => t + l.total, 0); if (v) out.push({chave, tipo: 'entra', categoria: 'cliente', descricao, pessoa: cl, conta, vence, valor: v}); };
  const marcadas = ls.filter((l) => l.nota && l.nota !== 'anterior' && l.recebe_em === mes);
  for (const n of [...new Set(marcadas.map((l) => l.nota))]) { const xs = marcadas.filter((l) => l.nota === n); grupo(xs, `video:${cl}:${n}:${mes}`, `${nomeCliente(cl)} · nota de ${nomeMes(n).toLowerCase()} (recebe neste mês)`, xs.every((l) => l.avulso) ? xs.map((l) => l.data).sort().pop() || null : null); }
  if (trab >= inicioVideo(cl) && trab <= atual) {
    grupo(ls.filter((l) => l.nota === trab && !l.recebe_em), `video:${cl}:${trab}:${mes}`, `${nomeCliente(cl)} · nota de ${nomeMes(trab).toLowerCase()}`, null);
    if (trab === atual) grupo(ls.filter((l) => !l.nota), `video:${cl}:prev:${mes}`, `${nomeCliente(cl)} · previsão da nota de ${nomeMes(trab).toLowerCase()} (ainda aberta)`, null);
  }
  return out;
}
function adiantamentos(mes) {
  const ant = L.somaMesL(mes, -1), a = argsCaixa(ant);
  const cs = L.contasDoMes(a);
  return Object.fromEntries(L.retiradasMes({mes: ant, contas: cs, ...a}).filter((s) => s.passou).map((s) => [s.nome, s.passou]));
}
function caixaDoMes(mes, nivel = 0) {
  const p = estado.g.parametros || {}, sd = dataDoParam(p.saldo_data);
  const adiant = adiantamentos(mes), a = argsCaixa(mes, adiant), contas = L.contasDoMes(a);
  let inicioMes = null;
  if (sd && mes > sd.slice(0, 7) && nivel < 12) inicioMes = caixaDoMes(L.somaMesL(mes, -1), nivel + 1).fluxo.final;
  const fluxo = sd && mes >= sd.slice(0, 7) ? L.fluxoCaixa({mes, contas, saldoInicial: +p.saldo_inicial || 0, saldoData: sd, inicioMes}) : null;
  return {contas, fluxo, adiant, args: a, saldoData: sd};
}
async function abrirComprovante(caminho) {
  if (DEMO) return toast('No modo demonstração não há arquivo.');
  const {data, error} = await sb.storage.from('comprovantes').createSignedUrl(caminho, 300);
  if (error) return toast('Não abriu: ' + error.message);
  window.open(data.signedUrl, '_blank', 'noopener');
}
async function subirComprovante(arquivo, mes) {
  if (DEMO) return 'demo/' + arquivo.name;
  if (arquivo.size > 10 * 1024 * 1024) throw new Error('Arquivo maior que 10 MB.');
  const limpo = arquivo.name.normalize('NFD').replace(/[^\w.-]+/g, '_').slice(-60);
  const caminho = `${mes}/${Date.now()}-${limpo}`;
  const {error} = await sb.storage.from('comprovantes').upload(caminho, arquivo, {contentType: arquivo.type || undefined});
  if (error) throw new Error('O comprovante não subiu: ' + error.message);
  return caminho;
}
// Grava a conta: a que nasce sozinha vai pela chave; a lançada à mão, pelo id
async function gravarLanc(item, mudancas) {
  const linha = {mes: item.mes || mesCx, tipo: item.tipo, categoria: item.categoria || 'outro', descricao: item.descricao, pessoa: item.pessoa || null, conta: item.conta || 'mzen',
    vence: item.vence || null, valor: +item.valor || 0, ...mudancas};
  const g = estado.g; g.lancamentos ||= [];
  if (DEMO) { const ex = g.lancamentos.find((l) => (item.id && l.id === item.id) || (item.chave && l.chave === item.chave)); if (ex) Object.assign(ex, linha); else g.lancamentos.push({id: Date.now(), chave: item.chave || null, ...linha}); return rotear(); }
  if (item.id) { const {error} = await sb.from('lancamentos').update(linha).eq('id', item.id); if (error) throw error; }
  else if (item.chave) await salvar('lancamentos', [{chave: item.chave, ...linha}], 'chave');
  else await salvar('lancamentos', [linha]);
  await recarregar();
}
// Modal com campo de arquivo: pagar/receber exige comprovante
function modalCaixa(titulo, campos, {arquivo = true, obrigatorio = true, aviso, rotuloArquivo} = {}, aoSalvar) {
  const vals = {}; let arq = null;
  const nomeArq = h('span', {class: 'muted f'}, 'Nenhum arquivo escolhido');
  const inp = h('input', {type: 'file', accept: 'image/*,application/pdf', style: {display: 'none'}, onchange: (e) => { arq = e.target.files[0] || null; nomeArq.textContent = arq ? arq.name : 'Nenhum arquivo escolhido'; zona.classList.toggle('ok', !!arq); }});
  const zona = h('label', {class: 'cx-anexo'}, inp, ic('upload', 16), h('div', {}, h('b', {}, rotuloArquivo || (obrigatorio ? 'Anexar comprovante (obrigatório)' : 'Anexar comprovante')), h('div', {}, nomeArq)), h('span', {class: 'muted f'}, 'foto ou PDF'));
  const msg = h('div', {class: 'cx-aviso-modal'}, aviso || '');
  const salvarBtn = h('button', {class: 'btn', onclick: async () => {
    if (arquivo && obrigatorio && !arq) return toast('Anexe o comprovante: a conta só fica paga com ele.');
    salvarBtn.disabled = true; salvarBtn.textContent = 'Salvando...';
    try { await aoSalvar(vals, arq); m.remove(); } catch (e) { toast(e.message); salvarBtn.disabled = false; salvarBtn.textContent = 'Salvar'; }
  }}, 'Salvar');
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa', style: {maxWidth: '520px'}}, h('h2', {}, titulo),
    h('div', {class: 'form'}, campos.map((c) => {
      vals[c.k] = c.v ?? '';
      const el = c.opcoes ? h('select', {onchange: (e) => { vals[c.k] = e.target.value; c.muda?.(vals, msg); }}, c.opcoes.map(([v, t]) => h('option', {value: v, selected: String(v) === String(c.v ?? '')}, t)))
        : h('input', {type: c.tipo || 'text', value: c.v ?? '', step: c.tipo === 'number' ? '0.01' : null, inputmode: c.tipo === 'number' ? 'decimal' : null, placeholder: c.ph || '', oninput: (e) => { vals[c.k] = e.target.value; c.muda?.(vals, msg); }});
      return h('label', {}, h('span', {}, c.t), el);
    })),
    arquivo ? zona : null, msg,
    h('div', {class: 'linha', style: {display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '12px'}}, h('button', {class: 'btn sec', onclick: () => m.remove()}, 'Cancelar'), salvarBtn)));
  document.body.append(m);
}
const avisoRetirada = (data, valor, r) => {
  const d = +String(data || '').slice(8, 10), xs = [];
  if (d >= 15 && d <= 25) xs.push('Atenção: entre os dias 15 e 25 o caixa fica apertado (antes das entradas do dia 25).');
  if (r && +valor > r.falta) xs.push(`Passa ${brl(+valor - r.falta)} do combinado de ${r.nome} no mês. O excesso vira adiantamento e sai da retirada do mês que vem.`);
  return xs.join(' ');
};
function marcarPago(item, R) {
  const r = item.categoria === 'retirada' ? R.find((s) => s.nome === item.pessoa) : null;
  modalCaixa(item.tipo === 'entra' ? `Recebido: ${item.descricao}` : `Pago: ${item.descricao}`, [
    {k: 'valor_pago', t: item.tipo === 'entra' ? 'Valor que entrou (R$)' : 'Valor pago (R$)', v: item.valor, tipo: 'number'},
    {k: 'pago_em', t: 'Data', v: estado.hoje, tipo: 'date', muda: (v, msg) => r && (msg.textContent = avisoRetirada(v.pago_em, v.valor_pago, r))}],
    {aviso: r ? avisoRetirada(estado.hoje, item.valor, r) : item.pessoa === 'TAURI' ? 'A Tauri paga em dólar: coloque o valor que caiu em reais.' : ''},
    async (v, arq) => {
      const comprovante = await subirComprovante(arq, item.mes || mesCx);
      await gravarLanc(item, {status: 'pago', valor_pago: num(v.valor_pago) ?? item.valor, pago_em: v.pago_em || estado.hoje, comprovante});
      toast(item.tipo === 'entra' ? 'Recebimento registrado.' : 'Pagamento registrado.');
    });
}
function editarConta(item) {
  modalForm(`Editar: ${item.descricao}`, [
    {k: 'valor', t: 'Valor previsto (R$)', v: item.valor, tipo: 'number'},
    {k: 'vence', t: item.tipo === 'entra' ? 'Dia que deve entrar' : 'Vencimento', v: item.vence || '', tipo: 'date'},
    {k: 'descricao', t: 'Descrição', v: item.descricao}],
    async (v) => { await gravarLanc(item, {valor: num(v.valor) || 0, vence: v.vence || null, descricao: v.descricao || item.descricao}); toast('Conta atualizada.'); });
}
function novoLanc(pre = {}, R = []) {
  const socs = R.map((s) => [s.nome, s.nome]);
  const ehRet = pre.categoria === 'retirada', ehReemb = pre.categoria === 'reembolso';
  const campos = [
    ehRet || ehReemb ? null : {k: 'tipo', t: 'É uma entrada ou uma saída?', v: pre.tipo || 'sai', opcoes: [['sai', 'Saída (pagar)'], ['entra', 'Entrada (receber)']]},
    ehRet ? {k: 'pessoa', t: 'Sócio', v: pre.pessoa || socs[0]?.[0], opcoes: socs, muda: (v, msg) => (msg.textContent = avisoRetirada(v.data, v.valor, R.find((s) => s.nome === v.pessoa)))} : null,
    ehRet || ehReemb ? null : {k: 'descricao', t: 'O que é', v: '', ph: 'ex.: impressão dos calendários, Uber do evento'},
    ehRet || ehReemb ? null : {k: 'categoria', t: 'Tipo', v: 'outro', opcoes: Object.entries(CAT_CX).filter(([k]) => !['retirada', 'reembolso'].includes(k))},
    {k: 'valor', t: 'Valor (R$)', v: '', tipo: 'number', muda: (v, msg) => ehRet && (msg.textContent = avisoRetirada(v.data, v.valor, R.find((s) => s.nome === (v.pessoa || pre.pessoa || socs[0]?.[0]))))},
    {k: 'data', t: ehRet || ehReemb ? 'Data' : 'Data (vencimento ou dia em que aconteceu)', v: estado.hoje, tipo: 'date', muda: (v, msg) => ehRet && (msg.textContent = avisoRetirada(v.data, v.valor, R.find((s) => s.nome === (v.pessoa || pre.pessoa || socs[0]?.[0]))))},
    ehRet || ehReemb ? null : {k: 'ja', t: 'Já foi pago/recebido?', v: 'nao', opcoes: [['nao', 'Ainda não (fica previsto)'], ['sim', 'Sim, tenho o comprovante']]}].filter(Boolean);
  const titulo = ehRet ? 'Registrar retirada' : ehReemb ? 'Reembolso à Cilene' : 'Novo lançamento';
  const aviso = ehRet ? 'Toda saída para um sócio entra aqui, inclusive conta pessoal paga com dinheiro da empresa.' : ehReemb ? 'Abate da dívida da MZen com você (despesas que você pagou do seu bolso).' : 'Para gastos e entradas fora do fixo do mês. Previsto não precisa de comprovante; pago precisa.';
  modalCaixa(titulo, campos, {obrigatorio: ehRet || ehReemb, aviso}, async (v, arq) => {
    const valor = num(v.valor); if (!valor) throw new Error('Coloque o valor.');
    const pago = ehRet || ehReemb || v.ja === 'sim';
    if (pago && !arq) throw new Error('Anexe o comprovante: a conta só fica paga com ele.');
    const data = v.data || estado.hoje, mes = data.slice(0, 7);
    const item = {mes, tipo: ehRet || ehReemb ? 'sai' : v.tipo || 'sai', categoria: ehRet ? 'retirada' : ehReemb ? 'reembolso' : v.categoria || 'outro',
      descricao: ehRet ? `Retirada ${v.pessoa || pre.pessoa || socs[0]?.[0]} (avulsa)` : ehReemb ? 'Reembolso à Cilene' : v.descricao || 'Lançamento',
      pessoa: ehRet ? v.pessoa || pre.pessoa || socs[0]?.[0] : ehReemb ? 'Cilene' : null, vence: data, valor};
    if (!ehRet && !ehReemb && !v.descricao) throw new Error('Diga o que é.');
    const extra = pago ? {status: 'pago', valor_pago: valor, pago_em: data, comprovante: await subirComprovante(arq, mes)} : {status: 'previsto'};
    mesCx = mes; await gravarLanc(item, extra); toast(pago ? 'Lançado como pago.' : 'Lançado como previsto.');
  });
}
function atualizarSaldo() {
  const p = estado.g.parametros;
  modalForm('Saldos da MZen', [
    {k: 'inter', t: 'Inter, conta do dia a dia (R$)', v: p.saldo_inter ?? p.saldo_inicial, tipo: 'number'},
    {k: 'porq', t: 'Porquinho do Inter, guardado (R$)', v: p.saldo_porquinho ?? 0, tipo: 'number'},
    {k: 'btg', t: 'BTG Pactual, guardado (R$)', v: p.saldo_btg ?? 0, tipo: 'number'},
    {k: 'data', t: 'Em que dia', v: estado.hoje, tipo: 'date'}],
    async (v) => {
      const inter = num(v.inter) || 0;
      const linhas = [{chave: 'saldo_inter', valor: inter}, {chave: 'saldo_porquinho', valor: num(v.porq) || 0}, {chave: 'saldo_btg', valor: num(v.btg) || 0},
        {chave: 'saldo_inicial', valor: inter}, {chave: 'saldo_data', valor: +(v.data || estado.hoje).replace(/-/g, '')}];
      if (DEMO) { linhas.forEach((l) => (p[l.chave] = l.valor)); return rotear(); }
      await salvar('parametros', linhas, 'chave'); await recarregar('Saldos atualizados. A previsão recomeça a partir do Inter.');
    });
}
const guardado = () => { const p = estado.g.parametros || {}; return (+p.saldo_btg || 0) + (+p.saldo_porquinho || 0); };
// Quanto dá para guardar no fim do mês sem apertar o começo do mês seguinte:
// saldo previsto no último dia − (o que sai antes do dia 25 do mês seguinte − o que entra antes disso) − folga
function quantoGuardar(mes, fluxo) {
  if (!fluxo) return null;
  const prox = caixaDoMes(L.somaMesL(mes, 1)).contas.filter((c) => c.situacao !== 'pago');
  const antes25 = (c) => !c.data || +c.data.slice(8, 10) < 25;
  const sai = prox.filter((c) => c.tipo === 'sai' && antes25(c)).reduce((t, c) => t + c.valor, 0);
  const entra = prox.filter((c) => c.tipo === 'entra' && c.data && +c.data.slice(8, 10) < 25).reduce((t, c) => t + c.valor, 0);
  const folga = +(estado.g.parametros.folga_caixa ?? 2000);
  const colchao = Math.max(0, sai - entra) + folga;
  return {colchao, sai, entra, folga, guardar: Math.max(0, Math.floor((fluxo.final - colchao) / 100) * 100)};
}
function definirDia(item) {
  const fonte = item.chave?.split(':')[0];
  modalForm(`Em que dia vence: ${item.descricao}?`, [{k: 'dia', t: 'Dia do mês (1 a 31), vale para todos os meses', v: '', tipo: 'number'}], async (v) => {
    const d = Math.round(num(v.dia)); if (!(d >= 1 && d <= 31)) throw new Error('Dia de 1 a 31.');
    const g = estado.g, nome = item.chave.split(':')[1];
    const alvo = fonte === 'fixa' ? ['despesas_fixas', {nome, dia_vence: d}, 'nome'] : fonte === 'equipe' ? ['fornecedores', {nome, dia_paga: d}, 'nome']
      : fonte === 'cliente' ? ['contratos', {cliente: nome, dia_recebe: d}, 'cliente'] : fonte === 'parcelamento' ? ['parametros', {chave: 'parcelamento_dia', valor: d}, 'chave'] : null;
    if (!alvo) return gravarLanc(item, {vence: diaDoMes(item.mes || mesCx, d)});
    if (DEMO) { const t = {despesas_fixas: g.despesas, fornecedores: g.fornecedores, contratos: g.contratos}[alvo[0]]; if (t) Object.assign(t.find((x) => x[alvo[2]] === alvo[1][alvo[2]]) || {}, alvo[1]); else g.parametros.parcelamento_dia = d; return rotear(); }
    const {error} = await sb.from(alvo[0]).update(alvo[1]).eq(alvo[2], alvo[1][alvo[2]]); if (error) throw error;
    await recarregar('Dia salvo para os próximos meses.');
  });
}
const diaDoMes = (mes, d) => `${mes}-${String(d).padStart(2, '0')}`;
function anexarDepois(item) {
  modalCaixa(`Comprovante: ${item.descricao}`, [], {aviso: item.observacoes || ''}, async (v, arq) => {
    await gravarLanc(item, {comprovante: await subirComprovante(arq, item.mes || mesCx)}); toast('Comprovante anexado.');
  });
}
async function desfazerPago(item) {
  if (!confirm(`Voltar "${item.descricao}" para não pago? O comprovante fica guardado.`)) return;
  try { await gravarLanc(item, {status: 'previsto', valor_pago: null, pago_em: null}); toast('Voltou para previsto.'); } catch (e) { toast(e.message); }
}
function telaCaixa() {
  const g = estado.g; mesCx ||= estado.hoje.slice(0, 7); g.lancamentos ||= [];
  const cx = caixaDoMes(mesCx), {fluxo, adiant, args, saldoData} = cx;
  const historico = saldoData && mesCx < saldoData.slice(0, 7);
  const contas = historico ? cx.contas.filter((c) => c.id || c.situacao === 'pago') : cx.contas;
  const R = L.retiradasMes({mes: mesCx, contas, ...args, adiant});
  const lem = L.lembretesCaixa({contas, hoje: estado.hoje, dias: 2});
  // o que vem pela frente (a partir do saldo informado) × o que ficou para trás sem comprovante (a confirmar)
  const atras = (c) => fluxo && c.data && c.data < fluxo.de;
  const frente = contas.filter((c) => c.situacao !== 'pago' && !atras(c)), aConf = contas.filter((c) => c.situacao !== 'pago' && atras(c));
  const abertoE = frente.filter((c) => c.tipo === 'entra').reduce((t, c) => t + c.valor, 0);
  const abertoS = frente.filter((c) => c.tipo === 'sai').reduce((t, c) => t + c.valor, 0);
  const confE = aConf.filter((c) => c.tipo === 'entra').reduce((t, c) => t + c.valor, 0);
  const p = g.parametros || {};
  const reemb = g.lancamentos.filter((l) => l.categoria === 'reembolso' && l.status === 'pago').reduce((t, l) => t + (+l.valor_pago || +l.valor || 0), 0);
  const divida = Math.max(0, (+p.divida_cilene || 0) - reemb);
  const ehMesAtual = mesCx === estado.hoje.slice(0, 7);
  // Avisos do topo
  const av = [];
  if (ehMesAtual) {
    lem.cobrar.forEach((c) => av.push(['bad', `Cobrar ${nomeCliente(c.pessoa || c.descricao)}: ${brl(c.valor)} era para ter entrado em ${L.fmtData(c.data)}.`]));
    lem.pagar.forEach((c) => av.push(['bad', `Atrasado: ${c.descricao} · ${brl(c.valor)} venceu em ${L.fmtData(c.data)}.`]));
    lem.vencendo.forEach((c) => av.push(['warn', `${c.data === estado.hoje ? 'Hoje' : L.fmtData(c.data)}: ${c.tipo === 'entra' ? 'entra' : 'pagar'} ${c.categoria === 'cliente' && !c.chave?.startsWith('video:') ? nomeCliente(c.descricao) : c.descricao} · ${brl(c.valor)}`]));
    if (lem.notas.length) av.push(['warn', `${lem.notas.length} ${lem.notas.length === 1 ? 'nota a emitir' : 'notas a emitir'} nos próximos dias. Veja em Contábil.`]);
  }
  if (fluxo && fluxo.menor && fluxo.menor.saldo < 0) av.unshift(['bad', `O caixa fica negativo: ${brl(fluxo.menor.saldo)} em ${L.fmtData(fluxo.menor.dia)}. Segure saídas até lá ou cobre antes.`]);
  else if (fluxo && fluxo.menor && fluxo.menor.saldo < 1500) av.unshift(['warn', `Ponto de aperto: o saldo cai para ${brl(fluxo.menor.saldo)} em ${L.fmtData(fluxo.menor.dia)}.`]);
  R.filter((s) => s.passou).forEach((s) => av.push(['bad', `${s.nome} já tirou ${brl(s.tirou)} este mês, ${brl(s.passou)} acima do combinado. Vira adiantamento no mês que vem.`]));
  const semDia = contas.filter((c) => !c.data && c.situacao !== 'pago');
  // Linhas por dia
  const grupos = []; for (const c of contas) { const k = c.data || 'sem'; let gr = grupos.find((x) => x.k === k); if (!gr) grupos.push(gr = {k, itens: []}); gr.itens.push(c); }
  const saldoNoDia = (d) => fluxo?.dias.find((x) => x.dia === d)?.saldo;
  const ST = {pago: ['ok', 'Pago'], atrasado: ['bad', 'Atrasado'], previsto: ['', 'Previsto']};
  const linha = (c) => h('div', {class: 'cx-l ' + c.situacao},
    h('span', {class: 'cx-sinal ' + c.tipo}, c.tipo === 'entra' ? '+' : '−'),
    h('div', {class: 'cx-desc'}, h('b', {}, c.categoria === 'cliente' && !c.chave?.startsWith('video:') ? nomeCliente(c.descricao) : c.descricao),
      h('div', {class: 'muted f'}, CAT_CX[c.categoria] || c.categoria, c.situacao === 'pago' && !c.comprovante && c.id ? ' · sem comprovante' : '', c.conta === 'mei' ? ' · cai no MEI, transferir para a MZen' : '', c.situacao === 'pago' && c.pago_em ? ` · ${c.tipo === 'entra' ? 'recebido' : 'pago'} em ${L.fmtData(c.pago_em)}` : '')),
    h('b', {class: 'num cx-v ' + c.tipo}, brl(c.valor)),
    h('span', {class: 'tag ' + ST[c.situacao][0]}, ST[c.situacao][1]),
    h('div', {class: 'cx-acoes'},
      c.situacao === 'pago'
        ? [c.comprovante ? h('button', {class: 'btn sec pq', onclick: () => abrirComprovante(c.comprovante)}, ic('file-text', 13), 'Comprovante')
            : c.id || c.chave ? h('button', {class: 'btn sec pq', title: 'Pago sem comprovante anexado', onclick: () => anexarDepois(c)}, ic('upload', 13), 'Anexar comprovante') : null,
          h('button', {class: 'link', onclick: () => desfazerPago(c)}, 'Desfazer')]
        : [h('button', {class: 'btn pq', onclick: () => marcarPago(c, R)}, ic('check', 13), c.tipo === 'entra' ? 'Recebi' : 'Paguei'),
          !c.data ? h('button', {class: 'btn sec pq', onclick: () => definirDia(c)}, 'Definir dia') : null,
          h('button', {class: 'ic-btn', title: 'Editar valor ou data', 'aria-label': 'Editar', onclick: () => editarConta(c)}, ic('pencil', 14))]));
  const max = Math.max(1, ...(fluxo?.dias || []).map((d) => Math.abs(d.saldo)));
  return casca('Fluxo de caixa', 'O que entra e o que sai, dia a dia, e quanto sobra. Uma conta só fica paga com o comprovante anexado.', [botaoOlho(),
      h('button', {class: 'btn sec', onclick: atualizarSaldo}, ic('wallet', 14), 'Atualizar saldo'),
      h('button', {class: 'btn', onclick: () => novoLanc({}, R)}, ic('plus', 14), 'Lançamento')],
    h('div', {class: 'vistas-linha'},
      h('div', {class: 'mes-nav'}, h('button', {class: 'ic-btn', 'aria-label': 'Mês anterior', onclick: () => { mesCx = L.somaMesL(mesCx, -1); rotear(); }}, ic('chevron-left')),
        h('b', {}, nomeMes(mesCx)), h('button', {class: 'ic-btn', 'aria-label': 'Próximo mês', onclick: () => { mesCx = L.somaMesL(mesCx, 1); rotear(); }}, ic('chevron-right'))),
      h('span', {class: 'resumo'}, historico ? 'Mês antes do Caixa: aparece só o que foi lançado' : saldoData ? `Saldo informado em ${L.fmtData(saldoData)}: ${brl(p.saldo_inicial)}` + (p.saldo_btg != null ? ` no Inter (dia a dia) · guardado ${brl(guardado())} (BTG ${brl(p.saldo_btg)} + porquinho ${brl(p.saldo_porquinho || 0)})` : '') : 'Informe o saldo da conta para ver a previsão')),
    (() => { // o dinheiro todo da MZen: Inter + guardado, até o fim do mês
      if (!fluxo || historico) return null;
      const q = quantoGuardar(mesCx, fluxo), tem = (fluxo.dias[0] ? fluxo.dias[0].saldo - fluxo.dias[0].entra + fluxo.dias[0].sai : 0) + guardado();
      const fica = fluxo.final + guardado(), prox = nomeMes(L.somaMesL(mesCx, 1)).split(' ')[0].toLowerCase();
      const pode = Math.max(0, Math.floor((fica - q.colchao) / 100) * 100);
      return h('div', {class: 'card dinh'},
        h('div', {}, h('small', {}, `Tem ${ehMesAtual ? 'hoje' : 'no início'}`), h('b', {class: 'num'}, brl(tem)), h('div', {class: 'op'}, 'Inter + guardado')),
        h('div', {}, h('small', {}, 'Ainda entra'), h('b', {class: 'num'}, '+ ' + brl(abertoE)), h('div', {class: 'op'}, `${frente.filter((c) => c.tipo === 'entra').length} recebimentos`)),
        h('div', {}, h('small', {}, 'Ainda sai'), h('b', {class: 'num'}, '− ' + brl(abertoS)), h('div', {class: 'op'}, `${frente.filter((c) => c.tipo === 'sai').length} pagamentos`)),
        h('div', {class: 'fim' + (fica < 0 ? ' neg' : '')}, h('small', {}, 'Fica no fim do mês'), h('b', {class: 'num'}, brl(fica)), h('div', {class: 'op'}, 'Inter + guardado')),
        h('div', {}, h('small', {}, `${prox.charAt(0).toUpperCase() + prox.slice(1)} precisa no Inter`), h('b', {class: 'num'}, brl(q.colchao)), h('div', {class: 'op'}, 'até as entradas do dia 25')),
        h('div', {class: 'fim' + (pode ? '' : ' neg')}, h('small', {}, 'Pode ficar guardado'), h('b', {class: 'num'}, brl(pode)), h('div', {class: 'op'}, 'depois de garantir o mês que vem')));
    })(),
    av.length ? h('div', {class: 'card cx-avisos'}, av.slice(0, 12).map(([t, x]) => h('div', {class: 'cx-av ' + t}, ic(t === 'bad' ? 'circle-alert' : 'bell', 15), h('span', {}, x)))) : null,
    (() => { const q = !historico && quantoGuardar(mesCx, fluxo); if (!q) return null;
      const prox = nomeMes(L.somaMesL(mesCx, 1)).split(' ')[0].toLowerCase();
      const falta = fluxo.menor && fluxo.menor.saldo < 500 ? Math.ceil((500 - fluxo.menor.saldo) / 100) * 100 : 0;
      const antesDe = falta ? fluxo.dias.find((d) => d.saldo < 500)?.dia : null;
      return h('div', {class: 'card sec cx-guardar ' + (q.guardar && !falta ? 'ok' : 'bad')}, h('div', {},
        falta ? h('div', {class: 'cx-transf'}, ic('circle-alert', 15), h('span', {}, h('b', {}, `Passe ${brl(falta)} do guardado para o Inter até ${L.fmtData(L.mais(antesDe, -1))}. `), `Sem isso o Inter fica com ${brl(fluxo.menor.saldo)} em ${L.fmtData(fluxo.menor.dia)}.`)) : null,
        h('h2', {}, q.guardar ? `Dá para guardar mais ${brl(q.guardar)} no fim do mês` : 'Este mês não dá para guardar mais'),
        guardado() ? h('div', {class: 'muted f', style: {marginBottom: '4px'}}, `Já guardado: ${brl(guardado())} (BTG + porquinho).` + (q.guardar ? ` Fica ${brl(guardado() + q.guardar)} guardado no total${falta ? `, já contando a volta dos ${brl(falta)}` : ""}.` : '')) : null,
        h('div', {class: 'sub'}, `Menor saldo do Inter no mês: ${brl(fluxo.menor.saldo)} em ${L.fmtData(fluxo.menor.dia)}. Previsão de ${brl(fluxo.final)} no último dia. Antes do dia 25 de ${prox} saem ${brl(q.sai)} e entram ${brl(q.entra)}; a conta precisa virar o mês com ${brl(q.colchao)} (isso mais ${brl(q.folga)} de folga). Guarde só no dia 30, depois que tudo entrar.`))); })(),
    fluxo ? h('div', {class: 'card sec'}, h('h2', {}, 'Saldo dia a dia'), h('div', {class: 'sub'}, 'Inter (conta do dia a dia) e o total com o guardado. A faixa vermelha é saldo negativo.'),
      graficoSaldo([{nome: 'Total', v: fluxo.dias.map((d) => d.saldo + guardado()), cor: cores.ciano}, {nome: 'Inter', v: fluxo.dias.map((d) => d.saldo), cor: cores.roxo}], fluxo.dias.map((d) => d.dia))) : null,
    h('div', {class: 'grid g2 sec', style: {alignItems: 'start'}},
      h('div', {class: 'card'}, h('h2', {}, 'Retiradas dos sócios'), h('div', {class: 'sub'}, 'Combinado: metade no dia 10 e metade no dia 26. O que passar vira adiantamento do mês seguinte.'),
        R.map((s) => h('div', {class: 'cx-socio'},
          h('div', {class: 'cx-sl'}, h('b', {}, s.nome), h('span', {class: 'num'}, `${brl(s.tirou)} de ${brl(s.combinadoMes)}`)),
          h('div', {class: 'cx-sbar'}, h('i', {class: s.passou ? 'bad' : '', style: {width: Math.min(100, s.combinadoMes ? (100 * s.tirou) / s.combinadoMes : 0) + '%'}})),
          h('div', {class: 'muted f'}, s.passou ? h('span', {class: 'bad'}, `Passou ${brl(s.passou)} do combinado`) : `Falta ${brl(s.falta)}`, s.desconto ? ` · ${brl(s.desconto)} descontado do adiantamento do mês passado` : ''),
          h('button', {class: 'btn sec pq', onclick: () => novoLanc({categoria: 'retirada', pessoa: s.nome}, R)}, ic('plus', 13), 'Registrar retirada')))),
      h('div', {class: 'card'}, h('h2', {}, 'A MZen deve à Cilene'), h('div', {class: 'sub'}, 'Despesas que você pagou do seu bolso'),
        h('div', {class: 'cx-divida'}, h('b', {class: 'num'}, brl(divida)), h('span', {class: 'muted f'}, `de ${brl(p.divida_cilene)}${reemb ? ` · já devolvido ${brl(reemb)}` : ''}`)),
        divida ? h('button', {class: 'btn sec pq', onclick: () => novoLanc({categoria: 'reembolso'}, R)}, ic('plus', 13), 'Registrar reembolso') : h('p', {class: 'ok'}, 'Quitado.'),
        semDia.length ? [h('div', {class: 'exec-sec'}, 'Contas sem dia de vencimento'), h('p', {class: 'muted f'}, `Estão contadas no último dia do mês (${brl(semDia.filter((c) => c.tipo === 'sai').reduce((t, c) => t + c.valor, 0))} de saída). Defina o dia para a previsão ficar certa.`),
          semDia.map((c) => h('div', {class: 'sug'}, h('div', {}, h('b', {}, c.categoria === 'cliente' && !c.chave?.startsWith('video:') ? nomeCliente(c.descricao) : c.descricao), h('div', {class: 'muted f'}, brl(c.valor))), h('button', {class: 'btn sec pq', onclick: () => definirDia(c)}, 'Definir dia')))] : null)),
    h('div', {class: 'card sec'}, h('h2', {}, 'Calendário do mês'), h('div', {class: 'sub'}, 'O que entra e o que sai, dia a dia, com o saldo previsto ao fim de cada dia'),
      fluxo?.antes.length ? h('div', {class: 'cx-antes'}, h('b', {}, 'Antes do saldo informado, sem comprovante: '), 'confira se já entrou ou saiu. Esses valores não estão na previsão; se ainda vão entrar, mude a data para frente (lápis).') : null,
      grupos.map((gr) => h('div', {class: 'cx-dia' + (gr.k === estado.hoje ? ' hoje' : '')},
        h('div', {class: 'cx-dcab'}, h('b', {}, gr.k === 'sem' ? 'Sem dia definido' : `${L.fmtData(gr.k)}${gr.k === estado.hoje ? ' · hoje' : ''}`),
          gr.k !== 'sem' && saldoNoDia(gr.k) != null ? h('span', {class: 'num ' + (saldoNoDia(gr.k) < 0 ? 'bad' : saldoNoDia(gr.k) < 1500 ? 'warn' : '')}, `saldo ${brl(saldoNoDia(gr.k))}`) : null),
        gr.itens.map(linha))),
      contas.length ? null : h('p', {class: 'vazio'}, 'Nenhuma conta neste mês.')));
}

// ---------- Jornada do Rafael: audiovisual e financeiro. Tarefas (as que a Cilene passa + as que nascem sozinhas), fechamento do dia e números dele ----------
const souRafael = () => /rafael/i.test(quemSou().nome || '') || /^rafael@/i.test(quemSou().email || '');
// Tarefas que nascem sozinhas do financeiro e do audiovisual (somem quando a coisa é feita)
function tarefasAuto() {
  const hoje = estado.hoje, ate = L.mais(hoje, 2), xs = [];
  const nomeC = (c) => (c.categoria === 'cliente' && !c.chave?.startsWith('video:') ? nomeCliente(c.descricao) : c.descricao);
  if (estado.g?.parametros) {
    const contas = [...caixaDoMes(hoje.slice(0, 7)).contas, ...caixaDoMes(L.somaMesL(hoje.slice(0, 7), 1)).contas];
    for (const c of contas.filter((c) => c.situacao !== 'pago' && c.data && c.data <= ate))
      xs.push({area: 'financeiro', titulo: c.tipo === 'entra' ? (c.situacao === 'atrasado' ? `Cobrar ${nomeC(c)} (ou conferir no extrato se já entrou)` : `Conferir se ${nomeC(c)} pagou`)
        : c.categoria === 'retirada' ? `${c.descricao} (combinada)` : c.categoria === 'reembolso' ? `Devolver à Cilene: ${c.descricao.toLowerCase()}` : `Pagar ${nomeC(c)}`,
        detalhe: brl(c.valor), prazo: c.data, href: c.tipo === 'entra' ? '#/receber' : '#/pagar'});
    const semComp = contas.filter((c) => c.situacao === 'pago' && !c.comprovante && c.id);
    if (semComp.length) xs.push({area: 'financeiro', titulo: `Anexar ${semComp.length} ${semComp.length === 1 ? 'comprovante' : 'comprovantes'} que estão faltando`, prazo: hoje, href: '#/pagar'});
    const pend = (estado.g.extrato || []).filter((l) => l.status === 'pendente').length;
    if (pend) xs.push({area: 'financeiro', titulo: `Conciliar ${pend} ${pend === 1 ? 'linha' : 'linhas'} do extrato`, prazo: hoje, href: '#/banco'});
    const notas = L.notasPendentes(contas, hoje).filter((n) => n.dia <= ate && n.item.conta !== 'mei' && !semNotaCli(n.item));
    for (const n of notas) xs.push({area: 'financeiro', titulo: `Emitir nota de ${nomeCliente(n.cliente)}`, detalhe: brl(n.valor), prazo: n.dia, href: '#/contabil'});
    for (const n of L.boletosPendentes(contas, hoje).filter((n) => n.dia <= ate)) xs.push({area: 'financeiro', titulo: `Enviar boleto de ${nomeCliente(n.cliente)}`, detalhe: `${brl(n.valor)} · vence ${L.fmtData(n.item.vence)}`, prazo: n.dia, href: '#/contabil'});
    const das = contas.find((c) => c.categoria === 'imposto' && c.situacao !== 'pago' && !c.valor_confirmado && c.data && c.data <= L.mais(hoje, 7));
    if (das) xs.push({area: 'financeiro', titulo: 'Pedir a guia do Simples (DAS) ao Eduardo e lançar no Contábil', prazo: L.mais(das.data, -3) < hoje ? hoje : L.mais(das.data, -3), href: '#/contabil'});
    const sd = dataDoParam(estado.g.parametros.saldo_data);
    if (!sd || L.mais(sd, 3) < hoje) xs.push({area: 'financeiro', titulo: 'Subir o extrato do Inter e atualizar o saldo', detalhe: sd ? `saldo de ${L.fmtData(sd)}` : '', prazo: hoje, href: '#/banco'});
    for (const e of (estado.g.eventos || []).filter((e) => e.data && e.data >= hoje && e.data <= L.mais(hoje, 14) && !/cancel|conclu|entreg/i.test(e.status || ''))) {
      xs.push({area: 'audiovisual', titulo: `Evento: ${e.nome}${e.cliente ? ' · ' + nomeCliente(e.cliente) : ''}`, detalhe: [e.local, e.produto].filter(Boolean).join(' · '), prazo: e.data, href: '#/produtora'});
      if (!e.sinal_pago) xs.push({area: 'financeiro', titulo: `Cobrar o sinal de 50% do evento ${e.nome}`, prazo: L.mais(e.data, -7) < hoje ? hoje : L.mais(e.data, -7), href: '#/produtora'});
    }
  }
  // edições de vídeo atrasadas ou que vão ao ar em até 3 dias
  // só o que depende da Mzen (na fila, em produção, ajustes, revisão); o que espera o cliente ou a postagem não é tarefa dele
  const vids = (estado.cp || []).filter((c) => c.aberto && c.area === 'Edição de vídeo' && !c.esquecido && ['Na fila', 'Em produção', 'Ajustes', 'Aprovação interna'].includes(c.etapa)
    && (c.fora_prazo || (c.data_post && c.data_post <= L.mais(hoje, 3)))).sort((a, b) => String(a.data_post || '').localeCompare(String(b.data_post || '')));
  for (const c of vids.slice(0, 6))
    xs.push({area: 'audiovisual', titulo: `Vídeo ${nomeCliente(c.cliente)}: ${L.tiraData(c.titulo || c.card || '') || 'sem título'}`, detalhe: `${c.etapa} com o Tom${c.fora_prazo ? ' · fora do prazo' : ''}`, prazo: c.data_post || hoje, href: '#/producao', atrasada: c.fora_prazo});
  if (vids.length > 6) xs.push({area: 'audiovisual', titulo: `Mais ${vids.length - 6} vídeos atrasados ou para os próximos dias na edição`, prazo: hoje, href: '#/producao'});
  return xs.map((x) => ({...x, auto: true, atrasada: x.atrasada || (x.prazo && x.prazo < hoje)})).sort((a, b) => String(a.prazo).localeCompare(String(b.prazo)));
}
function novaTarefaRafael(t = {}) {
  modalForm(t.id ? 'Editar tarefa' : 'Nova tarefa para o Rafael', [
    {k: 'titulo', t: 'O que fazer', v: t.titulo || '', ph: 'ex.: mandar orçamento da cobertura da OAB'},
    {k: 'area', t: 'Área', v: t.area || 'audiovisual', opcoes: [['audiovisual', 'Audiovisual'], ['financeiro', 'Financeiro'], ['outro', 'Outro']]},
    {k: 'cliente', t: 'Cliente (opcional)', v: t.cliente || '', opcoes: [['', '—'], ...estado.clientes.filter((c) => c.ativo !== false).map((c) => [c.nome, nomeCliente(c.nome)])]},
    {k: 'prazo', t: 'Prazo', v: t.prazo || L.mais(estado.hoje, 1), tipo: 'date'},
    {k: 'obs', t: 'Detalhes (opcional)', v: t.obs || ''}],
    async (v) => {
      if (!v.titulo?.trim()) throw new Error('Escreva o que é para fazer.');
      const row = {pessoa: 'Rafael', titulo: v.titulo.trim(), area: v.area || 'outro', cliente: v.cliente || null, prazo: v.prazo || null, obs: v.obs || null};
      if (DEMO) { if (t.id) Object.assign(t, row); else (estado.g.tarefas ||= []).push({id: Date.now(), status: 'aberta', criada_em: new Date().toISOString(), criada_por: 'Cilene', ...row}); return rotear(); }
      if (t.id) { const {error} = await sb.from('tarefas').update(row).eq('id', t.id); if (error) throw error; }
      else { const {error} = await sb.from('tarefas').insert({...row, criada_por: (estado.eu?.nome || '').split(' ')[0] || null}); if (error) throw error; }
      await recarregar(t.id ? 'Tarefa atualizada.' : 'Tarefa criada para o Rafael.');
    });
}
async function concluirTarefa(t, feita) {
  const mud = feita ? {status: 'feita', feita_em: new Date().toISOString()} : {status: 'aberta', feita_em: null};
  if (DEMO) { Object.assign(t, mud); return rotear(); }
  const {error} = await sb.from('tarefas').update(mud).eq('id', t.id); if (error) return toast(error.message);
  Object.assign(t, mud); toast(feita ? 'Feita! ✔' : 'Voltou para aberta.'); rotear();
}
// Números do Rafael nos últimos 30 dias (desde que a jornada começou)
function numerosRafael() {
  const g = estado.g, hoje = estado.hoje, desde = dataDoParam(g.parametros?.rafael_desde) || hoje;
  const ini = [L.mais(hoje, -30), desde].sort().pop();
  const ts = (g.tarefas || []).filter((t) => t.pessoa === 'Rafael');
  const feitas = ts.filter((t) => t.status === 'feita' && t.feita_em && t.feita_em.slice(0, 10) >= ini);
  const noPrazo = feitas.filter((t) => !t.prazo || t.feita_em.slice(0, 10) <= t.prazo).length;
  const atrasAbertas = ts.filter((t) => t.status !== 'feita' && t.prazo && t.prazo < hoje);
  const dias = feitas.map((t) => (Date.parse(t.feita_em) - Date.parse(t.criada_em)) / 864e5);
  const pagos = (g.lancamentos || []).filter((l) => l.status === 'pago' && l.tipo === 'sai' && l.pago_em >= ini && l.vence && !['retirada', 'reembolso'].includes(l.categoria));
  const pagosPrazo = pagos.filter((l) => l.pago_em <= l.vence).length, comComp = pagos.filter((l) => l.comprovante).length;
  const uteis = []; for (let d = ini; d <= hoje; d = L.mais(d, 1)) { const w = new Date(d + 'T12:00:00Z').getUTCDay(); if (w && w < 6 && d < hoje) uteis.push(d); }
  const fech = estado.fechamentos.filter((f) => f.pessoa === 'Rafael' && f.data >= ini);
  const semanas = []; for (let i = 3; i >= 0; i--) { const a = L.mais(hoje, -7 * i - 6), b = L.mais(hoje, -7 * i); semanas.push({rot: `${L.fmtData(a)}–${L.fmtData(b)}`, n: ts.filter((t) => t.feita_em && t.feita_em.slice(0, 10) >= a && t.feita_em.slice(0, 10) <= b).length}); }
  return {ini, feitas: feitas.length, noPrazo, atrasAbertas, mediaDias: dias.length ? dias.reduce((s, x) => s + x, 0) / dias.length : null, pagos: pagos.length, pagosPrazo, comComp,
    fech: fech.length, uteis: uteis.filter((d) => d >= desde).length, semanas};
}
function blocoFechamentoRafael() {
  const hoje = estado.hoje, jaFech = estado.fechamentos.find((f) => f.data === hoje && f.pessoa === 'Rafael');
  const txt = {feito: jaFech?.feito || '', bloqueios: jaFech?.bloqueios || '', amanha: jaFech?.amanha || '', obs: jaFech?.obs || ''};
  const feitasHoje = (estado.g.tarefas || []).filter((t) => t.pessoa === 'Rafael' && t.feita_em?.slice(0, 10) === hoje);
  if (!txt.feito && feitasHoje.length) txt.feito = feitasHoje.map((t) => '• ' + t.titulo).join('\n');
  const hora = +new Date().toLocaleString('en-US', {timeZone: 'America/Sao_Paulo', hour: 'numeric', hour12: false});
  const area = (k, t, ph) => h('label', {}, h('span', {}, t), h('textarea', {rows: 3, placeholder: ph, oninput: (e) => (txt[k] = e.target.value)}, txt[k]));
  return h('div', {class: 'card fechamento' + (!jaFech && hora >= 17 ? ' urgente' : '') + (jaFech ? ' feito' : '')},
    h('div', {class: 'fech-topo'}, h('div', {}, h('h2', {}, jaFech ? '✅ Dia fechado' : '📋 Fechamento do dia'),
      h('div', {class: 'sub'}, jaFech ? `Enviado às ${new Date(jaFech.enviado_em).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'})}. Pode atualizar e reenviar.` : 'Antes de encerrar o dia: o que você fez, o que travou e a prioridade de amanhã. Vai para a Cilene.'))),
    h('div', {class: 'form duas', style: {marginTop: '12px'}}, area('feito', 'O que eu fiz hoje', 'ex.: captei o evento da First, paguei a Luana, mandei 2 vídeos para aprovação'),
      area('bloqueios', 'O que travou / preciso de ajuda', 'ex.: cliente não mandou o roteiro'), area('amanha', 'Prioridade de amanhã', 'as 3 coisas mais importantes'), area('obs', 'Recado para a Cilene', '')),
    h('div', {style: {marginTop: '12px'}}, h('button', {class: 'btn ok', onclick: async (e) => {
      if (!txt.feito.trim()) return toast('Escreva rapidinho o que você fez hoje.');
      if (DEMO) return toast('Modo demonstração: nada foi enviado.');
      e.target.disabled = true; e.target.textContent = 'Enviando…';
      try {
        await salvar('fechamentos', [{data: hoje, pessoa: 'Rafael', feito: txt.feito, bloqueios: txt.bloqueios || null, amanha: txt.amanha || null, obs: txt.obs || null, enviado_em: new Date().toISOString()}], 'data,pessoa');
        await chamarApi('/api/fechamento', {data: hoje, pessoa: 'Rafael'});
        await recarregar('Dia fechado. A Cilene recebeu o seu fechamento.');
      } catch (err) { toast(err.message); e.target.disabled = false; e.target.textContent = 'Enviar fechamento'; }
    }}, jaFech ? 'Reenviar fechamento' : 'Enviar fechamento')));
}
const filtroRafa = {area: ''};
function telaRafael() {
  if (!souGestao()) return casca('Jornada do Rafael', '', [], h('p', {class: 'vazio'}, 'Só a gestão vê esta tela.'));
  const hoje = estado.hoje, eu = souRafael();
  const manuais = (estado.g.tarefas || []).filter((t) => t.pessoa === 'Rafael');
  const abertas = manuais.filter((t) => t.status !== 'feita').map((t) => ({...t, atrasada: t.prazo && t.prazo < hoje, ref: t}));
  const auto = tarefasAuto();
  const todas = [...abertas, ...auto].filter((t) => !filtroRafa.area || t.area === filtroRafa.area).sort((a, b) => (a.auto ? 1 : 0) - (b.auto ? 1 : 0) || (b.atrasada ? 1 : 0) - (a.atrasada ? 1 : 0) || String(a.prazo || '9').localeCompare(String(b.prazo || '9')));
  const hojeL = todas.filter((t) => !t.prazo || t.prazo <= hoje), proximas = todas.filter((t) => t.prazo && t.prazo > hoje);
  const N = numerosRafael(), pc = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '—');
  const AREA = {audiovisual: ['🎬', 'Audiovisual'], financeiro: ['💰', 'Financeiro'], outro: ['📌', 'Outro']};
  const linha = (t) => h('div', {class: 'rf-t' + (t.atrasada ? ' atrasada' : '')},
    t.auto ? h('span', {class: 'rf-auto', title: 'Nasce sozinha e some quando for feita'}, AREA[t.area][0])
      : h('button', {class: 'rf-chk', title: 'Marcar como feita', 'aria-label': 'Marcar como feita', onclick: () => concluirTarefa(t.ref, true)}),
    h('div', {class: 'rf-desc'}, h('b', {}, t.titulo), h('small', {}, [AREA[t.area]?.[1], t.cliente ? nomeCliente(t.cliente) : '', t.detalhe || '', t.obs || '', t.auto ? 'automática' : t.criada_por ? `passada por ${t.criada_por}` : ''].filter(Boolean).join(' · '))),
    h('span', {class: 'tag ' + (t.atrasada ? 'bad' : t.prazo === hoje ? 'warn' : '')}, t.prazo ? (t.atrasada ? `atrasada · ${L.fmtData(t.prazo)}` : t.prazo === hoje ? 'hoje' : L.fmtData(t.prazo)) : 'sem prazo'),
    t.auto ? h('a', {class: 'btn sec pq', href: t.href}, 'Fazer') : h('button', {class: 'ic-btn', title: 'Editar', 'aria-label': 'Editar', onclick: () => novaTarefaRafael(t.ref)}, ic('pencil', 15)));
  const feitasRec = manuais.filter((t) => t.status === 'feita').sort((a, b) => b.feita_em.localeCompare(a.feita_em)).slice(0, 8);
  const maxS = Math.max(1, ...N.semanas.map((s) => s.n));
  const chip = (k, t) => h('button', {class: 'chip ' + (filtroRafa.area === k ? 'on' : ''), onclick: () => { filtroRafa.area = k; rotear(); }}, t);
  return casca(eu ? saudacao() : 'Jornada do Rafael', 'Audiovisual e financeiro: as tarefas do dia, o fechamento e os números do mês.', [botaoOlho(), h('button', {class: 'btn', onclick: () => novaTarefaRafael()}, ic('plus', 14), eu ? 'Nova tarefa' : 'Passar tarefa')],
    h('div', {class: 'grid g4'},
      kpiX('Para hoje', hojeL.length, {nota: `${todas.filter((t) => t.atrasada).length} atrasadas`, cor: todas.some((t) => t.atrasada) ? 'var(--bad)' : 'var(--azul)', cls: todas.some((t) => t.atrasada) ? 'bad' : ''}),
      kpiX('Feitas no prazo', pc(N.noPrazo, N.feitas), {nota: `${N.feitas} tarefas feitas desde ${L.fmtData(N.ini)}`, cor: 'var(--ok)'}),
      kpiX('Contas pagas no dia', pc(N.pagosPrazo, N.pagos), {nota: `${N.pagos} pagamentos · ${pc(N.comComp, N.pagos)} com comprovante`, cor: 'var(--roxo)'}),
      kpiX('Fechamentos do dia', `${N.fech}/${N.uteis}`, {nota: 'dias úteis com fechamento enviado', cor: N.fech < N.uteis ? 'var(--warn)' : 'var(--ok)'})),
    h('div', {class: 'grid g2 sec rf-grid', style: {alignItems: 'start'}},
      h('div', {class: 'card'}, h('div', {class: 'rf-cab'}, h('h2', {}, 'Tarefas'), h('div', {class: 'bk-filtros'}, chip('', 'Todas'), chip('audiovisual', '🎬 Audiovisual'), chip('financeiro', '💰 Financeiro'))),
        h('div', {class: 'exec-sec'}, `Hoje e atrasadas (${hojeL.length})`),
        hojeL.length ? hojeL.map(linha) : h('p', {class: 'muted'}, 'Nada para hoje. 👏'),
        proximas.length ? [h('div', {class: 'exec-sec'}, `Próximos dias (${proximas.length})`), proximas.map(linha)] : null,
        feitasRec.length ? h('details', {class: 'rf-feitas'}, h('summary', {}, `Feitas recentemente (${feitasRec.length})`),
          feitasRec.map((t) => h('div', {class: 'rf-t feita'}, h('button', {class: 'rf-chk on', title: 'Desmarcar', 'aria-label': 'Desmarcar', onclick: () => concluirTarefa(t, false)}, ic('check', 12)),
            h('div', {class: 'rf-desc'}, h('b', {}, t.titulo), h('small', {}, `feita ${L.fmtData(t.feita_em.slice(0, 10))}${t.prazo && t.feita_em.slice(0, 10) > t.prazo ? ' · depois do prazo' : ''}`))))) : null),
      h('div', {},
        blocoFechamentoRafael(),
        h('div', {class: 'card sec'}, h('h2', {}, 'Tarefas feitas por semana'), h('div', {class: 'sub'}, 'Só as tarefas passadas no painel (as automáticas contam nos pagamentos).'),
          h('div', {class: 'rf-sem'}, N.semanas.map((s) => h('div', {class: 'rf-s', title: `${s.rot}: ${s.n}`}, h('b', {}, s.n), h('i', {style: {height: Math.max(4, Math.round(70 * s.n / maxS)) + 'px'}}), h('small', {}, s.rot))))),
        N.atrasAbertas.length ? h('div', {class: 'card sec'}, h('h2', {}, 'Atrasadas há mais tempo'), N.atrasAbertas.sort((a, b) => a.prazo.localeCompare(b.prazo)).slice(0, 5).map((t) => h('div', {class: 'sug'}, h('div', {}, h('b', {}, t.titulo), h('div', {class: 'bad f'}, `prazo ${L.fmtData(t.prazo)}`))))) : null)));
}

// ---------- Contas a receber / a pagar (no estilo do Conta Azul): situação no topo, tabela limpa, cartões no celular ----------
const filtroContas = {entra: {st: '', q: '', cat: ''}, sai: {st: '', q: '', cat: ''}};
function telaContas(tipo) {
  mesCx ||= estado.hoje.slice(0, 7);
  const F = filtroContas[tipo], hoje = estado.hoje, rec = tipo === 'entra';
  const {contas} = caixaDoMes(mesCx);
  const R = L.retiradasMes({mes: mesCx, contas, ...argsCaixa(mesCx, adiantamentos(mesCx)), adiant: adiantamentos(mesCx)});
  const base = contas.filter((c) => c.tipo === tipo);
  const sit = (c) => (c.situacao === 'pago' ? 'pago' : c.situacao === 'atrasado' ? 'vencido' : c.data === hoje ? 'hoje' : 'avencer');
  const soma = (xs) => xs.reduce((t, c) => t + c.valor, 0);
  const grupos = [['vencido', 'Vencidos', 'bad'], ['hoje', 'Vencem hoje', 'warn'], ['avencer', 'A vencer', 'azul'], ['pago', rec ? 'Recebidos' : 'Pagos', 'ok'], ['', 'Total do mês', 'roxo']];
  const nome = (c) => (c.categoria === 'cliente' && !c.chave?.startsWith('video:') ? nomeCliente(c.descricao) : c.descricao);
  const cats = [...new Set(base.map((c) => c.categoria))];
  const q = semAcentoApp(F.q);
  const lista = base.filter((c) => (!F.st || sit(c) === F.st) && (!F.cat || c.categoria === F.cat) && (!q || semAcentoApp(`${nome(c)} ${c.pessoa || ''} ${c.descricao}`).includes(q)))
    .sort((a, b) => String(a.data || '9999').localeCompare(String(b.data || '9999')));
  const ST = {pago: ['ok', rec ? 'Recebido' : 'Pago'], vencido: ['bad', 'Vencido'], hoje: ['warn', 'Vence hoje'], avencer: ['', 'A vencer']};
  const acoes = (c) => c.situacao === 'pago'
    ? [c.comprovante ? h('button', {class: 'ic-btn', title: 'Ver comprovante', 'aria-label': 'Ver comprovante', onclick: () => abrirComprovante(c.comprovante)}, ic('file-text', 15)) : c.id ? h('button', {class: 'ic-btn', title: 'Anexar comprovante', 'aria-label': 'Anexar comprovante', onclick: () => anexarDepois(c)}, ic('upload', 15)) : null,
      h('button', {class: 'ic-btn', title: 'Desfazer', 'aria-label': 'Desfazer', onclick: () => desfazerPago(c)}, ic('history', 15))]
    : [h('button', {class: 'btn pq', onclick: () => marcarPago(c, R)}, ic('check', 13), rec ? 'Receber' : 'Pagar'),
      !c.data ? h('button', {class: 'ic-btn', title: 'Definir dia', 'aria-label': 'Definir dia', onclick: () => definirDia(c)}, ic('calendar', 15)) : null,
      h('button', {class: 'ic-btn', title: 'Editar', 'aria-label': 'Editar', onclick: () => editarConta(c)}, ic('pencil', 15))];
  return casca(rec ? 'Contas a receber' : 'Contas a pagar', rec ? 'Tudo que a MZen tem para receber no mês. Receber pede o comprovante.' : 'Tudo que a MZen tem para pagar no mês. Pagar pede o comprovante.', [botaoOlho(),
      h('button', {class: 'btn', onclick: () => novoLanc({tipo}, R)}, ic('plus', 14), rec ? 'Nova conta a receber' : 'Nova conta a pagar')],
    h('div', {class: 'ct-barra'},
      h('div', {class: 'mes-nav'}, h('button', {class: 'ic-btn', 'aria-label': 'Mês anterior', onclick: () => { mesCx = L.somaMesL(mesCx, -1); rotear(); }}, ic('chevron-left')),
        h('b', {}, nomeMes(mesCx)), h('button', {class: 'ic-btn', 'aria-label': 'Próximo mês', onclick: () => { mesCx = L.somaMesL(mesCx, 1); rotear(); }}, ic('chevron-right'))),
      h('label', {class: 'ct-busca'}, ic('search', 15), h('input', {type: 'search', placeholder: rec ? 'Buscar cliente ou descrição' : 'Buscar fornecedor ou descrição', value: F.q,
        oninput: (e) => { F.q = e.target.value; clearTimeout(F.t); F.t = setTimeout(() => { const pos = e.target.selectionStart; rotear(); const i = document.querySelector('.ct-busca input'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }, 250); }})),
      h('select', {class: 'ct-sel', 'aria-label': 'Categoria', onchange: (e) => { F.cat = e.target.value; rotear(); }}, h('option', {value: ''}, 'Todas as categorias'), cats.map((k) => h('option', {value: k, selected: F.cat === k}, CAT_CX[k] || k)))),
    h('div', {class: 'ct-status'}, grupos.map(([k, t, cor]) => { const xs = k ? base.filter((c) => sit(c) === k) : base;
      return h('button', {class: `ct-st ${cor}` + (F.st === k ? ' on' : ''), onclick: () => { F.st = F.st === k ? '' : k; rotear(); }}, h('small', {}, t), h('b', {class: 'num'}, brl(soma(xs))), h('span', {}, `${xs.length} ${xs.length === 1 ? 'conta' : 'contas'}`)); })),
    h('div', {class: 'card ct-tab'},
      lista.length ? [h('div', {class: 'ct-cab'}, h('span', {}, 'Vencimento'), h('span', {}, 'Descrição'), h('span', {}, rec ? 'Cliente' : 'Fornecedor / pessoa'), h('span', {class: 'r'}, 'Valor'), h('span', {}, 'Situação'), h('span', {})),
        lista.map((c) => h('div', {class: 'ct-l ' + sit(c)},
          h('span', {class: 'ct-venc'}, c.data ? L.fmtData(c.data) : h('em', {}, 'sem dia'), c.situacao === 'pago' && c.pago_em ? h('small', {}, `${rec ? 'recebido' : 'pago'} ${L.fmtData(c.pago_em)}`) : null),
          h('span', {class: 'ct-desc'}, h('b', {}, nome(c)), h('small', {}, CAT_CX[c.categoria] || c.categoria, c.conta === 'mei' ? ' · cai no MEI' : '', c.situacao === 'pago' && !c.comprovante ? ' · sem comprovante' : '')),
          h('span', {class: 'ct-pes'}, c.pessoa ? nomeCliente(c.pessoa) : '—'),
          h('b', {class: 'num ct-val r'}, brl(c.valor)),
          h('span', {}, h('span', {class: 'tag ' + ST[sit(c)][0]}, ST[sit(c)][1])),
          h('span', {class: 'ct-ac'}, acoes(c)))),
        h('div', {class: 'ct-rod'}, h('span', {}, `${lista.length} ${lista.length === 1 ? 'conta' : 'contas'}${F.st || F.cat || F.q ? ' (filtradas)' : ''}`), h('b', {class: 'num'}, brl(soma(lista))))]
      : h('p', {class: 'vazio'}, F.st || F.cat || F.q ? 'Nada com esse filtro.' : 'Nenhuma conta neste mês.')));
}
const semAcentoApp = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// ---------- Saúde financeira: o caixa como um todo, com semáforo e gráficos ----------
const ST_SAUDE = {bom: ['ok', 'circle-check', 'Saudável'], atencao: ['warn', 'alert', 'Atenção'], critico: ['bad', 'circle-alert', 'Crítico']};
// Linha do saldo dia a dia (um eixo só, em R$). Rótulo direto no fim de cada linha; dica ao passar o mouse.
// dentro do SVG não pode ter "R$" (o esconder valores troca esse texto por um bloco HTML); por isso os valores vão em reais por extenso
const reais = (v) => `${Math.round(v).toLocaleString('pt-BR')} reais`;
const milR = (v) => `${(v / 1000).toLocaleString('pt-BR', {maximumFractionDigits: 1})} mil`;
function graficoSaldo(series, dias) {
  const estreito = window.innerWidth < 640; // no celular o desenho é mais estreito, para o texto não ficar minúsculo
  const W = estreito ? 420 : 760, H = estreito ? 250 : 240, m = {t: 16, r: estreito ? 96 : 120, b: 28, l: 48};
  const vals = series.flatMap((s) => s.v), min = Math.min(0, ...vals), max = Math.max(1, ...vals);
  const x = (i) => m.l + (W - m.l - m.r) * i / Math.max(1, dias.length - 1), y = (v) => m.t + (H - m.t - m.b) * (max - v) / (max - min || 1);
  const passo = Math.pow(10, Math.floor(Math.log10((max - min) / 3 || 1))) * (((max - min) / 3) / Math.pow(10, Math.floor(Math.log10((max - min) / 3 || 1))) > 5 ? 5 : 2);
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="saldo previsto dia a dia">`;
  for (let v = Math.ceil(min / passo) * passo; v <= max; v += passo) svg += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#94A3B8' : '#EEF2F6'}" ${v === 0 ? 'stroke-width="1.5"' : ''}/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end" style="font-size:11px;fill:#64748B">${(v / 1000).toLocaleString('pt-BR')} mil</text>`;
  if (min < 0) svg += `<rect x="${m.l}" y="${y(0)}" width="${W - m.l - m.r}" height="${y(min) - y(0)}" fill="#FDECEA" opacity=".6"/>`;
  dias.forEach((d, i) => { if (d.slice(8) === '01' || i === 0) svg += `<line x1="${x(i)}" x2="${x(i)}" y1="${m.t}" y2="${H - m.b}" stroke="#E2E8F0" stroke-dasharray="3 3"/><text x="${x(i) + 3}" y="${H - 9}" style="font-size:11px;fill:#64748B">${nomeMes(d.slice(0, 7)).split(' ')[0].slice(0, 3).toLowerCase()} ${d.slice(8)}</text>`; });
  const fimY = series.map((s) => y(s.v[s.v.length - 1])); if (fimY.length === 2 && Math.abs(fimY[0] - fimY[1]) < 15) { const meio = (fimY[0] + fimY[1]) / 2; fimY[0] = meio - 8; fimY[1] = meio + 8; }
  series.forEach((s, k) => {
    svg += `<path d="${s.v.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="${s.cor}" stroke-width="2" stroke-linejoin="round"/>`;
    const u = s.v.length - 1; svg += `<circle cx="${x(u)}" cy="${y(s.v[u])}" r="4" fill="${s.cor}" stroke="#fff" stroke-width="2"/><text x="${x(u) + 8}" y="${fimY[k] + 4}" style="font-size:12px;fill:#17151F;font-weight:600">${s.nome}: ${milR(s.v[u])}</text>`;
  });
  const lo = series[series.length - 1]; const iMin = lo.v.indexOf(Math.min(...lo.v));
  svg += `<circle cx="${x(iMin)}" cy="${y(lo.v[iMin])}" r="5" fill="#fff" stroke="${lo.v[iMin] < 0 ? '#B42318' : lo.cor}" stroke-width="2"/><text x="${x(iMin)}" y="${y(lo.v[iMin]) + (lo.v[iMin] < 0 ? 18 : -10)}" text-anchor="middle" style="font-size:11px;fill:${lo.v[iMin] < 0 ? '#B42318' : '#17151F'};font-weight:600">menor: ${milR(lo.v[iMin])} (${L.fmtData(dias[iMin])})</text>`;
  const bw = (W - m.l - m.r) / Math.max(1, dias.length);
  dias.forEach((d, i) => { svg += `<rect x="${x(i) - bw / 2}" y="${m.t}" width="${bw}" height="${H - m.t - m.b}" fill="transparent" class="hov"><title>${L.fmtData(d)}\n${series.map((s) => `${s.nome}: ${reais(s.v[i])}`).join('\n')}</title></rect>`; });
  return h('div', {class: 'barras din-graf fin-graf', html: svg + '</svg>'});
}
// Barras agrupadas entradas × saídas por mês, com o valor escrito em cada barra
function graficoMeses(linhas) {
  const W = window.innerWidth < 640 ? 420 : 640, H = 230, m = {t: 24, r: 8, b: 40, l: 8}, max = Math.max(1, ...linhas.flatMap((l) => [l.entra, l.sai]));
  const gw = (W - m.l - m.r) / linhas.length, bw = Math.min(56, gw * 0.32), cs = [cores.roxo, cores.ciano];
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="entradas e saídas por mês"><line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" stroke="#CBD5E1"/>`;
  linhas.forEach((l, i) => {
    const cx = m.l + gw * i + gw / 2;
    [['Entradas', l.entra], ['Saídas', l.sai]].forEach(([k, v], j) => {
      const hh = (H - m.t - m.b) * v / max, xx = cx - bw - 1 + j * (bw + 2), yy = H - m.b - hh;
      svg += `<path d="M${xx} ${H - m.b} V${yy + 4} Q${xx} ${yy} ${xx + 4} ${yy} H${xx + bw - 4} Q${xx + bw} ${yy} ${xx + bw} ${yy + 4} V${H - m.b} Z" fill="${cs[j]}"><title>${l.rot} · ${k}: ${reais(v)}</title></path>`;
      svg += `<text x="${xx + bw / 2}" y="${yy - 6}" text-anchor="middle" style="font-size:11px;fill:#17151F;font-weight:600">${(v / 1000).toLocaleString('pt-BR', {maximumFractionDigits: 1})} mil</text>`;
    });
    svg += `<text x="${cx}" y="${H - m.b + 16}" text-anchor="middle" style="font-size:12px;fill:#17151F">${l.rot}</text><text x="${cx}" y="${H - m.b + 31}" text-anchor="middle" style="font-size:11px;fill:${l.entra - l.sai < 0 ? '#B42318' : '#0F7A4F'}">sobra ${milR(l.entra - l.sai)}</text>`;
  });
  return h('div', {}, h('div', {class: 'legenda din-leg'}, h('span', {}, h('i', {style: {background: cs[0]}}), 'Entradas'), h('span', {}, h('i', {style: {background: cs[1]}}), 'Saídas')),
    h('div', {class: 'barras fin-graf', html: svg + '</svg>'}));
}
function telaSaude() {
  const g = estado.g, p = g.parametros || {}, m0 = estado.hoje.slice(0, 7), m1 = L.somaMesL(m0, 1), m2 = L.somaMesL(m0, 2);
  const c0 = caixaDoMes(m0), c1 = caixaDoMes(m1), c2 = caixaDoMes(m2);
  const guard = guardado();
  // 1) saldo dia a dia de hoje até o fim do mês que vem
  const dias = [...(c0.fluxo?.dias || []), ...(c1.fluxo?.dias || []), ...(c2.fluxo?.dias || [])].filter((d) => d.dia >= estado.hoje);
  const inter = dias.map((d) => d.saldo), total = inter.map((v) => v + guard);
  // 2) entradas × saídas por mês
  const meses = [[m0, c0], [m1, c1], [m2, c2]].map(([m, c]) => ({rot: nomeMes(m).split(' ')[0] + (m === m0 ? ' (atual)' : ''),
    entra: c.contas.filter((x) => x.tipo === 'entra').reduce((t, x) => t + x.valor, 0), sai: c.contas.filter((x) => x.tipo === 'sai').reduce((t, x) => t + x.valor, 0)}));
  // 3) para onde vai o dinheiro (mês atual)
  const GR = {equipe: 'Equipe', retirada: 'Retiradas dos sócios', fixa: 'Despesas fixas e ferramentas', imposto: 'Impostos e parcelamento', parcelamento: 'Impostos e parcelamento', avulso: 'Custos de jobs', reembolso: 'Reembolso à Cilene', outro: 'Outros'};
  const onde = {}; c0.contas.filter((x) => x.tipo === 'sai').forEach((x) => { const k = GR[x.categoria] || 'Outros'; onde[k] = (onde[k] || 0) + x.valor; });
  const ondeL = Object.entries(onde).sort((a, b) => b[1] - a[1]), totSai = ondeL.reduce((t, [, v]) => t + v, 0) || 1;
  // Indicadores (mês que vem = mês "normal", sem os extras de dezembro)
  const rec = c1.contas.filter((x) => x.tipo === 'entra' && x.categoria === 'cliente' && x.conta !== 'mei').reduce((t, x) => t + x.valor, 0);
  const porCli = {}; c1.contas.filter((x) => x.tipo === 'entra' && x.categoria === 'cliente').forEach((x) => (porCli[x.pessoa] = (porCli[x.pessoa] || 0) + x.valor));
  const [maiorCli, maiorV] = Object.entries(porCli).sort((a, b) => b[1] - a[1])[0] || ['—', 0];
  const custoFixo = c1.contas.filter((x) => x.tipo === 'sai' && !['retirada', 'reembolso', 'avulso'].includes(x.categoria)).reduce((t, x) => t + x.valor, 0);
  const equipe = c1.contas.filter((x) => x.categoria === 'equipe').reduce((t, x) => t + x.valor, 0);
  const socs = L.socios({fornecedores: g.fornecedores, parametros: p}), retComb = socs.reduce((t, s) => t + s.combinado, 0);
  const sobra = rec - custoFixo - retComb, mesesRes = guard / Math.max(1, custoFixo + retComb);
  const R0 = L.retiradasMes({mes: m0, contas: c0.contas, ...c0.args, adiant: c0.adiant});
  const atrasados = c0.contas.filter((x) => x.tipo === 'entra' && x.situacao === 'atrasado'), atrasado = atrasados.reduce((t, x) => t + x.valor, 0);
  const atrasoMax = Math.max(0, ...atrasados.map((x) => L.distDiasApp(x.data, estado.hoje)));
  const pend = (g.extrato || []).filter((l) => l.status === 'pendente').length, semComp = c0.contas.filter((x) => x.situacao === 'pago' && !x.comprovante).length;
  const menor = c0.fluxo?.menor;
  const pc = (v) => `${Math.round(v * 100)}%`;
  const ind = [
    {t: 'Reserva guardada', v: `${mesesRes.toLocaleString('pt-BR', {maximumFractionDigits: 1})} ${mesesRes >= 2 ? 'meses' : 'mês'}`, s: mesesRes >= 3 ? 'bom' : mesesRes >= 1 ? 'atencao' : 'critico',
      d: `${brl(guard)} guardados pagam ${mesesRes.toLocaleString('pt-BR', {maximumFractionDigits: 1})} mês de custos e retiradas (${brl(custoFixo + retComb)}/mês). Meta: 3 meses.`},
    // Inter negativo só é crítico se nem o guardado cobre; se cobre, é questão de transferir a tempo
    {t: 'Menor saldo do Inter', v: menor ? brl(menor.saldo) : '—', s: !menor ? 'atencao' : menor.saldo >= 1500 ? 'bom' : menor.saldo + guard >= 0 ? 'atencao' : 'critico',
      d: menor ? `em ${L.fmtData(menor.dia)}.${menor.saldo < 0 ? (menor.saldo + guard >= 0 ? ` O guardado cobre: passe ${brl(Math.ceil((500 - menor.saldo) / 100) * 100)} do BTG para o Inter antes.` : ' Nem o guardado cobre.') : ''}` : 'Informe o saldo no Caixa.'},
    {t: 'Sobra de um mês normal', v: brl(sobra), s: rec && sobra / rec >= 0.15 ? 'bom' : sobra >= 0 ? 'atencao' : 'critico',
      d: `${nomeMes(m1).split(' ')[0]}: entram ${brl(rec)} dos contratos, saem ${brl(custoFixo)} de custos e ${brl(retComb)} de retiradas.${rec ? ` Margem ${pc(sobra / rec)}.` : ''}`},
    {t: 'Equipe sobre a receita', v: rec ? pc(equipe / rec) : '—', s: !rec ? 'atencao' : equipe / rec <= 0.55 ? 'bom' : equipe / rec <= 0.65 ? 'atencao' : 'critico',
      d: `${brl(equipe)} de equipe para ${brl(rec)} de contratos. Limite da MZen: 65%.`},
    {t: 'Dependência do maior cliente', v: rec ? pc(maiorV / rec) : '—', s: !rec ? 'atencao' : maiorV / rec <= 0.25 ? 'bom' : maiorV / rec <= 0.35 ? 'atencao' : 'critico',
      d: `${nomeCliente(maiorCli)}: ${brl(maiorV)} por mês. Se sair, a sobra vira ${brl(sobra - maiorV)}.`},
    // atraso de poucos dias costuma ser só falta de marcar no painel; crítico é cliente devendo há mais de uma semana
    {t: 'A receber atrasado', v: brl(atrasado), s: atrasado === 0 ? 'bom' : atrasoMax <= 7 ? 'atencao' : 'critico',
      d: atrasado ? `${atrasados.map((c) => `${nomeCliente(c.pessoa || c.descricao)} (${Math.round(L.distDiasApp(c.data, estado.hoje))} dias)`).join(', ')}. Se já entrou, marque "Recebi"; se não, cobrar.` : 'Nenhum cliente atrasado.'},
    {t: 'Retiradas no combinado', v: R0.some((s) => s.passou) ? 'Passou' : 'Dentro', s: R0.some((s) => s.passou) ? 'atencao' : 'bom',
      d: R0.map((s) => `${s.nome}: ${brl(s.tirou)} de ${brl(s.combinadoMes)}`).join(' · ')},
    // organização é registro, não dinheiro: no máximo "atenção" e não conta para a nota geral
    {t: 'Organização', org: true, v: `${pend + semComp} pendências`, s: pend + semComp === 0 ? 'bom' : 'atencao',
      d: `${pend} linhas do extrato a conciliar · ${semComp} pagamentos sem comprovante.`}];
  const nBom = ind.filter((i) => i.s === 'bom').length, nCrit = ind.filter((i) => i.s === 'critico').length;
  const din = ind.filter((i) => !i.org), dCrit = din.filter((i) => i.s === 'critico').length;
  const geral = dCrit >= 2 ? 'critico' : dCrit || din.filter((i) => i.s === 'atencao').length >= 3 ? 'atencao' : 'bom';
  const cel = (i) => h('div', {class: 'sd-ind ' + ST_SAUDE[i.s][0]}, h('div', {class: 'sd-top'}, h('small', {}, i.t), h('span', {class: 'sd-st'}, ic(ST_SAUDE[i.s][1], 13), ST_SAUDE[i.s][2])), h('b', {class: 'num'}, i.v), h('p', {}, i.d));
  return casca('Saúde financeira', 'O dinheiro da MZen como um todo: quanto tem, para onde vai e o que precisa de atenção. Os números vêm do Caixa.', [botaoOlho(), h('a', {class: 'btn sec', href: '#/caixa'}, ic('dollar', 14), 'Abrir o Caixa')],
    h('div', {class: 'card sd-geral ' + ST_SAUDE[geral][0]}, ic(ST_SAUDE[geral][1], 22),
      h('div', {}, h('h2', {}, `Saúde do caixa: ${ST_SAUDE[geral][2].toLowerCase()}`), h('p', {}, `${nBom} de ${ind.length} indicadores no verde${nCrit ? `, ${nCrit} no vermelho` : ''}. Hoje a MZen tem ${brl((+p.saldo_inicial || 0) + guard)} (Inter ${brl(+p.saldo_inicial || 0)} + guardado ${brl(guard)}), pelo saldo informado em ${L.fmtData(dataDoParam(p.saldo_data) || estado.hoje)}.`),
        dataDoParam(p.saldo_data) && dataDoParam(p.saldo_data) < estado.hoje ? h('p', {class: 'muted f', style: {marginTop: '6px'}}, 'O saldo é de antes de hoje: o que entrou ou saiu depois e não foi marcado no painel ainda aparece como pendente. Suba o extrato para os números ficarem certos.') : null)),
    h('div', {class: 'sd-grid'}, ind.map(cel)),
    dias.length ? h('div', {class: 'card sec'}, h('h2', {}, `Saldo previsto dia a dia, até o fim de ${nomeMes(m2).split(' ')[0].toLowerCase()}`),
      h('div', {class: 'sub'}, 'Inter (conta do dia a dia) e o total com o guardado (BTG + porquinho). A faixa vermelha é saldo negativo. Passe o mouse para ver cada dia.'),
      graficoSaldo([{nome: 'Total', v: total, cor: cores.ciano}, {nome: 'Inter', v: inter, cor: cores.roxo}], dias.map((d) => d.dia))) : h('div', {class: 'card sec'}, h('p', {class: 'vazio'}, 'Informe o saldo no Caixa para ver a previsão.')),
    h('div', {class: 'grid g2 sec', style: {alignItems: 'start'}},
      h('div', {class: 'card'}, h('h2', {}, 'Entradas e saídas por mês'), h('div', {class: 'sub'}, 'Previsto pelos contratos, equipe e contas; o mês atual já inclui o que foi pago.'), graficoMeses(meses),
        h('details', {class: 'sd-tab'}, h('summary', {}, 'Ver em tabela'), h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Mês'), h('th', {class: 'r'}, 'Entradas'), h('th', {class: 'r'}, 'Saídas'), h('th', {class: 'r'}, 'Sobra'))),
          h('tbody', {}, meses.map((l) => h('tr', {}, h('td', {}, l.rot), h('td', {class: 'r num'}, brl(l.entra)), h('td', {class: 'r num'}, brl(l.sai)), h('td', {class: 'r num'}, brl(l.entra - l.sai)))))))),
      h('div', {class: 'card'}, h('h2', {}, `Para onde vai o dinheiro em ${nomeMes(m0).split(' ')[0].toLowerCase()}`), h('div', {class: 'sub'}, `Total de saídas: ${brl(totSai)}`),
        h('div', {class: 'sd-onde'}, ondeL.map(([k, v]) => h('div', {class: 'sd-o', title: `${k}: ${brl(v)}`}, h('div', {class: 'sd-ol'}, h('span', {}, k), h('b', {class: 'num'}, `${brl(v)} · ${pc(v / totSai)}`)),
          h('div', {class: 'sd-ob'}, h('i', {style: {width: (100 * v / ondeL[0][1]) + '%'}}))))))));
}

// ---------- Conciliação bancária: subir o extrato e bater cada linha com o Caixa ----------
const filtroBanco = {conta: '', status: 'pendente', mes: ''};
const SOCIOS_NOMES = () => L.socios({fornecedores: estado.g.fornecedores, parametros: estado.g.parametros}).map((s) => s.nome);
async function lerArquivoTexto(f) {
  const buf = await f.arrayBuffer();
  let t = new TextDecoder('utf-8').decode(buf);
  if (t.includes('�')) t = new TextDecoder('windows-1252').decode(buf); // CSV antigo de banco
  return t;
}
function subirExtrato() {
  const inp = h('input', {type: 'file', accept: '.csv,.ofx,.txt,text/csv', style: {display: 'none'}, onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const ext = L.lerExtrato(await lerArquivoTexto(f), f.name);
      if (!ext.linhas.length) throw new Error('Não achei lançamentos neste arquivo.');
      const de = ext.linhas.map((l) => l.data).sort()[0], ate = ext.linhas.map((l) => l.data).sort().pop();
      modalForm(`Extrato com ${ext.linhas.length} lançamentos (${L.fmtData(de)} a ${L.fmtData(ate)})`, [
        {k: 'conta', t: 'De qual conta é?', v: ext.banco === 'Banco' ? 'Inter' : ext.banco, opcoes: [['Inter', 'Inter (conta do dia a dia)'], ['BTG', 'BTG Pactual'], ['Porquinho', 'Porquinho do Inter'], ['MEI', 'Conta do MEI']]}],
        async (v) => {
          const conta = v.conta || 'Inter';
          const arquivo = await subirComprovante(f, 'extratos');
          const vistos = {};
          const linhas = ext.linhas.map((l) => { const base = L.chaveLinha(conta, l); vistos[base] = (vistos[base] || 0) + 1; return {hash: vistos[base] > 1 ? base + '#' + vistos[base] : base, conta, ...l, arquivo}; });
          if (DEMO) { estado.g.extrato = [...(estado.g.extrato || []).filter((x) => !linhas.some((l) => l.hash === x.hash)), ...linhas.map((l, i) => ({id: Date.now() + i, status: 'pendente', ...l}))]; return rotear(); }
          const {error} = await sb.from('extrato_linhas').upsert(linhas, {onConflict: 'hash', ignoreDuplicates: true});
          if (error) throw error;
          filtroBanco.conta = conta; filtroBanco.status = 'pendente';
          await recarregar(`Extrato do ${conta} carregado. As linhas que já estavam aqui não foram duplicadas.`);
          if (ext.saldoFinal != null && conta === 'Inter') estado.ultimoSaldoExtrato = {valor: ext.saldoFinal, data: ate};
        });
    } catch (err) { toast(err.message); }
  }});
  document.body.append(inp); inp.click(); setTimeout(() => inp.remove(), 60000);
}
async function marcarLinha(l, mudancas) {
  if (DEMO) { Object.assign(estado.g.extrato.find((x) => x.id === l.id), mudancas); return rotear(); }
  const {error} = await sb.from('extrato_linhas').update(mudancas).eq('id', l.id); if (error) throw error;
}
// Liga a linha a um lançamento. Se ele ainda não estava pago, vira pago na data do extrato, com o extrato como comprovante
async function conciliarCom(l, c, {recarrega = true} = {}) {
  if (c.situacao !== 'pago') await gravarLanc(c, {status: 'pago', valor_pago: Math.abs(l.valor), pago_em: l.data, comprovante: c.comprovante || l.arquivo, observacoes: c.observacoes || `Conciliado com o extrato do ${l.conta} (${L.fmtData(l.data)}).`}).catch((e) => { throw e; });
  else if (!c.comprovante && c.id && !DEMO) await sb.from('lancamentos').update({comprovante: l.arquivo}).eq('id', c.id);
  await marcarLinha(l, {status: 'conciliado', lancamento_id: c.id || null, lancamento_chave: c.chave || null});
  if (recarrega) await recarregar('Conciliado.');
}
async function criarDaLinha(l, dados, {recarrega = true} = {}) {
  const tipo = l.valor > 0 ? 'entra' : 'sai', v = Math.abs(l.valor);
  const row = {mes: l.data.slice(0, 7), tipo, categoria: dados.categoria || 'outro', descricao: dados.descricao || l.descricao || 'Lançamento do extrato', pessoa: dados.pessoa || null, conta: 'mzen',
    vence: l.data, valor: v, valor_pago: v, pago_em: l.data, status: 'pago', comprovante: l.arquivo, observacoes: `Criado a partir do extrato do ${l.conta}: ${l.historico || ''} ${l.descricao || ''}`.trim()};
  if (DEMO) { const id = Date.now(); estado.g.lancamentos.push({id, ...row}); await marcarLinha(l, {status: 'conciliado', lancamento_id: id}); return; }
  const {data, error} = await sb.from('lancamentos').insert(row).select('id').single(); if (error) throw error;
  await marcarLinha(l, {status: 'conciliado', lancamento_id: data.id});
  if (recarrega) await recarregar('Lançamento criado e conciliado.');
}
function modalCriarDaLinha(l, palpite = {}) {
  const socs = SOCIOS_NOMES(), sai = l.valor < 0;
  const cats = Object.entries(CAT_CX).filter(([k]) => (sai ? !['cliente', 'avulso'].includes(k) || k === 'avulso' : ['cliente', 'avulso', 'outro'].includes(k)));
  modalForm(`${sai ? 'Saída' : 'Entrada'} de ${brl(Math.abs(l.valor))} em ${L.fmtData(l.data)}`, [
    {k: 'categoria', t: 'O que é', v: palpite.categoria || (sai ? 'outro' : 'avulso'), opcoes: cats},
    sai ? {k: 'pessoa', t: 'Se for retirada ou reembolso: de quem', v: palpite.pessoa || '', opcoes: [['', '—'], ...socs.map((s) => [s, s])]} : null,
    {k: 'descricao', t: 'Descrição', v: palpite.descricao || l.descricao}].filter(Boolean),
    async (v) => { if (['retirada', 'reembolso'].includes(v.categoria) && !v.pessoa) throw new Error('Diga de qual sócio.'); await criarDaLinha(l, v); });
}
function modalIgnorar(l) {
  modalForm('Não entra no Caixa', [{k: 'motivo', t: 'Por quê', v: 'Transferência entre contas da MZen', opcoes: [['Transferência entre contas da MZen', 'Transferência entre contas da MZen (Inter, BTG, porquinho)'], ['Estorno ou devolução', 'Estorno ou devolução'], ['Não é da MZen', 'Não é da MZen']]}],
    async (v) => { await marcarLinha(l, {status: 'ignorado', motivo: v.motivo}); await recarregar('Marcado.'); });
}
function modalEscolherLanc(l, contas) {
  const tipo = l.valor > 0 ? 'entra' : 'sai';
  const lista = contas.filter((c) => c.tipo === tipo).sort((a, b) => Math.abs(a.valor - Math.abs(l.valor)) - Math.abs(b.valor - Math.abs(l.valor))).slice(0, 40);
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa', style: {maxWidth: '620px'}},
    h('h2', {}, `Qual lançamento é ${brl(Math.abs(l.valor))} de ${L.fmtData(l.data)}?`),
    h('p', {class: 'muted f'}, 'Se a linha é parte de um lançamento maior que já está pago (ex.: vários pix da mesma viagem), escolha ele: a linha fica ligada e o valor não é contado de novo.'),
    h('div', {class: 'bk-escolha'}, lista.map((c) => h('button', {class: 'bk-op', onclick: async () => { m.remove(); try { await conciliarCom(l, c); } catch (e) { toast(e.message); } }},
      h('div', {}, h('b', {}, c.categoria === 'cliente' && !c.chave?.startsWith('video:') ? nomeCliente(c.descricao) : c.descricao), h('div', {class: 'muted f'}, `${CAT_CX[c.categoria] || c.categoria} · ${c.data ? L.fmtData(c.data) : 'sem dia'} · ${c.situacao === 'pago' ? 'já pago, juntar' : c.situacao}`)),
      h('b', {class: 'num'}, brl(c.valor))))),
    h('div', {style: {display: 'flex', justifyContent: 'flex-end', marginTop: '10px'}}, h('button', {class: 'btn sec', onclick: () => m.remove()}, 'Fechar'))));
  document.body.append(m);
}
async function usarSaldoExtrato(valor, data) {
  if (!confirm(`Usar ${brl(valor)} (extrato de ${L.fmtData(data)}) como saldo do Inter? A previsão do Caixa recomeça a partir dele.`)) return;
  const linhas = [{chave: 'saldo_inter', valor}, {chave: 'saldo_inicial', valor}, {chave: 'saldo_data', valor: +data.replace(/-/g, '')}];
  if (DEMO) { linhas.forEach((x) => (estado.g.parametros[x.chave] = x.valor)); return rotear(); }
  await salvar('parametros', linhas, 'chave'); await recarregar('Saldo do Inter atualizado pelo extrato.');
}
function telaBanco() {
  const g = estado.g, todas = (g.extrato || []).slice().sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id);
  const memo = {}; const contasDe = (mes) => (memo[mes] ||= caixaDoMes(mes).contas);
  const contasPerto = (d) => [...contasDe(L.somaMesL(d.slice(0, 7), -1)), ...contasDe(d.slice(0, 7))];
  const usados = new Set(todas.filter((l) => l.status === 'conciliado').map((l) => l.lancamento_id || l.lancamento_chave));
  const contas = [...new Set(todas.map((l) => l.conta))];
  const meses = [...new Set(todas.map((l) => l.data.slice(0, 7)))].sort().reverse();
  const vis = todas.filter((l) => (!filtroBanco.conta || l.conta === filtroBanco.conta) && (!filtroBanco.mes || l.data.slice(0, 7) === filtroBanco.mes));
  const lista = vis.filter((l) => !filtroBanco.status || l.status === filtroBanco.status);
  const n = (st) => vis.filter((l) => l.status === st).length;
  // quanto de cada lançamento já está coberto por linhas conciliadas (para juntar várias linhas num lançamento só)
  const ligados = {}; todas.filter((l) => l.status === 'conciliado' && l.lancamento_id).forEach((l) => (ligados[l.lancamento_id] = (ligados[l.lancamento_id] || 0) + Math.abs(l.valor)));
  const sug = {};
  for (const l of vis.filter((x) => x.status === 'pendente').sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id)) {
    const r = L.sugerirConciliacao(l, contasPerto(l.data), {socios: SOCIOS_NOMES(), usados, ligados});
    if (r.par?.juntar) ligados[r.par.id] = (ligados[r.par.id] || 0) + Math.abs(l.valor); else if (r.par) usados.add(r.par.id || r.par.chave);
    sug[l.id] = r;
  }
  const certas = vis.filter((l) => l.status === 'pendente' && (sug[l.id].par || sug[l.id].palpite?.acao === 'ignorar' || (sug[l.id].palpite?.categoria === 'retirada')));
  const inter = todas.filter((l) => l.conta === 'Inter' && l.saldo != null).sort((a, b) => b.data.localeCompare(a.data) || a.saldo - b.saldo)[0];
  const p = g.parametros || {}, sd = dataDoParam(p.saldo_data);
  const aceitarTodas = async () => {
    if (!confirm(`Aceitar ${certas.length} sugestões? Você pode desfazer qualquer uma depois.`)) return;
    let ok = 0;
    for (const l of certas) {
      const s = sug[l.id];
      try {
        if (s.par) await conciliarCom(l, s.par, {recarrega: false});
        else if (s.palpite.acao === 'ignorar') await marcarLinha(l, {status: 'ignorado', motivo: s.palpite.motivo});
        else await criarDaLinha(l, {categoria: s.palpite.categoria, pessoa: s.palpite.pessoa, descricao: s.palpite.categoria === 'retirada' ? `Pix para ${s.palpite.pessoa}` : l.descricao}, {recarrega: false});
        ok++;
      } catch (e) { toast(e.message); break; }
    }
    await recarregar(`${ok} linhas conciliadas.`);
  };
  const ST = {pendente: ['warn', 'A conciliar'], conciliado: ['ok', 'Conciliado'], ignorado: ['', 'Fora do Caixa']};
  const ligado = (l) => { const c = (g.lancamentos || []).find((x) => (l.lancamento_id && x.id === l.lancamento_id) || (l.lancamento_chave && x.chave === l.lancamento_chave)); return c ? c.descricao : l.lancamento_chave || 'lançamento'; };
  const linha = (l) => {
    const s = sug[l.id], e = l.valor > 0;
    return h('div', {class: 'bk-l ' + l.status},
      h('span', {class: 'cx-sinal ' + (e ? 'entra' : 'sai')}, e ? '+' : '−'),
      h('div', {class: 'cx-desc'}, h('b', {}, l.descricao || l.historico), h('div', {class: 'muted f'}, `${L.fmtData(l.data)} · ${l.conta} · ${l.historico || ''}`)),
      h('b', {class: 'num ' + (e ? 'cx-v entra' : '')}, brl(Math.abs(l.valor))),
      h('span', {class: 'tag ' + ST[l.status][0]}, ST[l.status][1]),
      h('div', {class: 'bk-acao'},
        l.status === 'conciliado' ? [h('span', {class: 'muted f'}, '→ ' + ligado(l)), h('button', {class: 'link', onclick: async () => { await marcarLinha(l, {status: 'pendente', lancamento_id: null, lancamento_chave: null}); await recarregar('Linha voltou para a conciliar. O lançamento continua como está.'); }}, 'Desfazer')]
        : l.status === 'ignorado' ? [h('span', {class: 'muted f'}, l.motivo || ''), h('button', {class: 'link', onclick: async () => { await marcarLinha(l, {status: 'pendente', motivo: null}); await recarregar(); }}, 'Desfazer')]
        : [s.par ? h('button', {class: 'btn pq', title: s.par.juntar ? 'Já está somado neste lançamento: a linha fica ligada a ele e o valor não é contado de novo' : '', onclick: () => conciliarCom(l, s.par).catch((x) => toast(x.message))}, ic('check', 13), `${s.par.juntar ? 'Faz parte de' : 'É'} ${s.par.categoria === 'cliente' && !s.par.chave?.startsWith('video:') ? nomeCliente(s.par.descricao) : s.par.descricao}`.slice(0, 52))
            : s.palpite?.acao === 'ignorar' ? h('button', {class: 'btn pq', onclick: async () => { await marcarLinha(l, {status: 'ignorado', motivo: s.palpite.motivo}); await recarregar(); }}, 'Transferência entre contas')
            : s.palpite?.acao === 'criar' ? h('button', {class: 'btn pq', onclick: () => modalCriarDaLinha(l, s.palpite)}, ic('plus', 13), s.palpite.categoria === 'retirada' ? `Retirada ${s.palpite.pessoa}` : CAT_CX[s.palpite.categoria]) : null,
          h('button', {class: 'btn sec pq', onclick: () => modalEscolherLanc(l, contasPerto(l.data))}, 'Escolher'),
          h('button', {class: 'btn sec pq', onclick: () => modalCriarDaLinha(l, s.palpite || {})}, 'Criar'),
          h('button', {class: 'link', onclick: () => modalIgnorar(l)}, 'Fora do Caixa')]));
  };
  const grupos = []; for (const l of lista) { let gr = grupos.find((x) => x.d === l.data); if (!gr) grupos.push(gr = {d: l.data, itens: []}); gr.itens.push(l); }
  const chip = (st, t) => h('button', {class: 'chip ' + (filtroBanco.status === st ? 'on' : ''), onclick: () => { filtroBanco.status = st; rotear(); }}, t, h('b', {}, st ? n(st) : vis.length));
  return casca('Conciliação bancária', 'Suba o extrato do banco (CSV ou OFX). Cada linha vira um lançamento do Caixa, se liga a um que já existe ou fica marcada como transferência entre contas.', [botaoOlho(),
      h('button', {class: 'btn', onclick: subirExtrato}, ic('upload', 14), 'Subir extrato')],
    !todas.length ? h('div', {class: 'card'}, h('p', {class: 'vazio'}, 'Nenhum extrato ainda. No app do Inter: Extrato → Exportar → CSV. No BTG: Extrato → Exportar → OFX ou CSV.')) : [
      h('div', {class: 'grid g4'},
        kpiX('A conciliar', n('pendente'), {nota: certas.length ? `${certas.length} com sugestão pronta` : 'linhas do extrato', cor: n('pendente') ? 'var(--warn)' : 'var(--ok)'}),
        kpiX('Conciliadas', n('conciliado'), {nota: 'ligadas a um lançamento', cor: 'var(--ok)'}),
        kpiX('Fora do Caixa', n('ignorado'), {nota: 'transferências entre contas', cor: 'var(--line)'}),
        kpiX('Saldo do Inter no extrato', inter ? brl(inter.saldo) : '—', {nota: inter ? `em ${L.fmtData(inter.data)}${sd ? ` · no Caixa: ${brl(p.saldo_inter)} em ${L.fmtData(sd)}` : ''}` : 'sem saldo no arquivo', cor: 'var(--azul)'})),
      inter && (!sd || inter.data > sd) ? h('div', {class: 'card sec cx-guardar ok'}, h('div', {}, h('b', {}, `O extrato do Inter vai até ${L.fmtData(inter.data)}, mais novo que o saldo do Caixa.`), ' ',
        h('button', {class: 'btn sec pq', onclick: () => usarSaldoExtrato(inter.saldo, inter.data)}, `Usar ${brl(inter.saldo)} como saldo do Inter`))) : null,
      h('div', {class: 'card sec'},
        h('div', {class: 'bk-filtros'}, chip('pendente', 'A conciliar'), chip('conciliado', 'Conciliadas'), chip('ignorado', 'Fora do Caixa'), chip('', 'Todas'),
          h('select', {onchange: (e) => { filtroBanco.conta = e.target.value; rotear(); }}, h('option', {value: ''}, 'Todas as contas'), contas.map((c) => h('option', {value: c, selected: filtroBanco.conta === c}, c))),
          h('select', {onchange: (e) => { filtroBanco.mes = e.target.value; rotear(); }}, h('option', {value: ''}, 'Todos os meses'), meses.map((m) => h('option', {value: m, selected: filtroBanco.mes === m}, nomeMes(m)))),
          filtroBanco.status === 'pendente' && certas.length ? h('button', {class: 'btn pq', style: {marginLeft: 'auto'}, onclick: aceitarTodas}, ic('check-check', 13), `Aceitar as ${certas.length} sugestões`) : null),
        grupos.length ? grupos.map((gr) => h('div', {class: 'cx-dia'}, h('div', {class: 'cx-dcab'}, h('b', {}, L.fmtData(gr.d))), gr.itens.map(linha))) : h('p', {class: 'vazio'}, filtroBanco.status === 'pendente' ? 'Tudo conciliado.' : 'Nada aqui.'))]);
}

// ---------- Contábil: notas fiscais e fechamento do mês para o contador (separado do Caixa) ----------
let mesCt = null;
const contasCt = (mes) => caixaDoMes(mes).contas;
// Documentos de cada cobrança de cliente: Nota fiscal (se o cliente recebe nota), Boleto (todos) e Comprovante de pagamento
const ehNotaFiscal = (n) => !!n && !/^(sem nota|boleto|invoice)/i.test(n);
const nomeCob = (c) => (c.categoria === 'cliente' && !c.chave?.startsWith('video:') ? nomeCliente(c.descricao) : c.descricao);
const semNotaCli = (c) => c.sem_nota || ((estado.g.contratos || []).find((x) => x.cliente === (c.pessoa || c.descricao)) || {}).sem_nota;
function registrarNota(n) {
  const c = n.item || n, forn = c.tipo === 'sai';
  modalCaixa(`${forn ? 'Nota do fornecedor' : 'Nota fiscal'} · ${nomeCob(c)}`, [
    {k: 'numero', t: 'Número da nota', v: ehNotaFiscal(c.nota_numero) ? c.nota_numero : '', ph: 'ex.: 1234'},
    {k: 'em', t: forn ? 'Recebida em' : 'Emitida em', v: c.nota_em || estado.hoje, tipo: 'date'}],
    {obrigatorio: false, rotuloArquivo: 'PDF da nota (opcional)', aviso: ''},
    async (v, arq) => {
      if (!(v.numero || '').trim()) throw new Error('Coloque o número da nota.');
      const extra = {nota_numero: v.numero.trim(), nota_em: v.em || estado.hoje};
      if (arq) extra.anexo = await subirComprovante(arq, c.mes || mesCt);
      await gravarLanc(c, extra); toast('Nota registrada.');
    });
}
function registrarBoleto(n) {
  const c = n.item || n, forn = c.tipo === 'sai';
  modalCaixa(`${forn ? 'Cobrança do fornecedor' : 'Boleto'} · ${nomeCob(c)} · ${brl(c.valor)}`, [
    forn ? {k: 'tipo', t: 'Como ele cobra', v: c.boleto_tipo || 'boleto', opcoes: [['boleto', 'Boleto'], ['pix', 'Pix (chave ou QR code)']]} : null,
    {k: 'em', t: forn ? 'Recebido em' : 'Enviado ao cliente em', v: c.boleto_em || estado.hoje, tipo: 'date'}].filter(Boolean),
    {obrigatorio: false, rotuloArquivo: forn ? 'PDF do boleto ou print do Pix (opcional)' : 'PDF do boleto (opcional)', aviso: `Vencimento: ${c.vence ? L.fmtData(c.vence) : 'sem dia'}.`},
    async (v, arq) => {
      const extra = {boleto_em: v.em || estado.hoje, boleto_tipo: v.tipo || 'boleto'};
      if (arq) extra.boleto_anexo = await subirComprovante(arq, c.mes || mesCt);
      await gravarLanc(c, extra); toast('Registrado.');
    });
}
// Fornecedor que não manda nota (pessoa física, sem MEI...): vale para os próximos meses quando é da equipe ou despesa fixa
async function fornecedorSemNota(c, sem) {
  const [fonte, nome] = String(c.chave || '').split(':');
  const tab = fonte === 'equipe' ? 'fornecedores' : fonte === 'fixa' ? 'despesas_fixas' : null;
  if (!confirm(sem ? `${tab ? nome : c.descricao} não manda nota fiscal? ${tab ? 'A nota deixa de ser pedida todo mês.' : 'Só para este pagamento.'}` : `Voltar a pedir a nota de ${nome || c.descricao}?`)) return;
  try {
    if (!tab) { await gravarLanc(c, {nota_numero: sem ? 'sem nota' : null}); return; }
    if (DEMO) { const t = estado.g[tab === 'fornecedores' ? 'fornecedores' : 'despesas'].find((x) => x.nome === nome); if (t) t.sem_nota = sem; return rotear(); }
    const {error} = await sb.from(tab).update({sem_nota: sem}).eq('nome', nome); if (error) throw error;
    await recarregar(sem ? `${nome}: sem nota.` : `${nome} volta a pedir nota.`);
  } catch (e) { toast(e.message); }
}
async function clienteSemNota(c, sem) {
  const cli = c.pessoa || c.descricao;
  if (!confirm(sem ? `${nomeCliente(cli)} não recebe nota fiscal, só boleto? A nota deixa de ser pedida todo mês.` : `Voltar a pedir nota fiscal de ${nomeCliente(cli)}?`)) return;
  if (DEMO) { const ct = (estado.g.contratos || []).find((x) => x.cliente === cli); if (ct) ct.sem_nota = sem; return rotear(); }
  const {error} = await sb.from('contratos').update({sem_nota: sem, sem_nota_motivo: sem ? 'Só boleto, sem nota fiscal' : null}).eq('cliente', cli);
  if (error) return toast(error.message);
  await recarregar(sem ? `${nomeCliente(cli)}: só boleto, sem nota.` : `${nomeCliente(cli)} volta a pedir nota.`);
}
// Tabela de documentos: clientes (Nota | Boleto | Comprovante) e fornecedores (Nota dele | Boleto/Pix | Comprovante de que pagamos)
function tabelaCobrancas(cobs, forn = false) {
  const hoje = estado.hoje;
  const doc = (ok, rotulo, sub, acoes, estadoCls) => h('div', {class: 'cb-doc ' + (estadoCls || (ok ? 'ok' : ''))}, h('div', {class: 'cb-st'}, ic(ok ? 'circle-check' : estadoCls === 'bad' ? 'circle-alert' : estadoCls === 'na' ? 'file-text' : 'clock', 14), h('b', {}, rotulo)), sub ? h('small', {}, sub) : null, h('div', {class: 'cb-ac'}, acoes));
  const podeAnexar = (c) => c.id || c.chave;
  const celNota = (c) => {
    if (!forn && c.conta === 'mei') return doc(false, 'Nota pelo MEI', 'fora da MZen', [], 'na');
    const sem = forn ? c.sem_nota || c.nota_numero === 'sem nota' : semNotaCli(c);
    if (sem) return doc(false, forn ? 'Não manda nota' : 'Não emite', forn ? '' : 'só boleto', [h('button', {class: 'link', onclick: () => (forn ? fornecedorSemNota(c, false) : clienteSemNota(c, false))}, 'pedir nota')], 'na');
    if (ehNotaFiscal(c.nota_numero)) return doc(true, `Nº ${c.nota_numero}`, `${forn ? 'recebida' : 'emitida'} ${L.fmtData(c.nota_em)}`, [c.anexo ? h('button', {class: 'link', onclick: () => abrirComprovante(c.anexo)}, 'ver') : null, h('button', {class: 'link', onclick: () => registrarNota(c)}, 'editar')]);
    if (forn) { const atras = c.situacao === 'pago' || (c.vence && c.vence < hoje);
      return doc(false, c.situacao === 'pago' ? 'Pago sem nota' : 'Aguardando nota', c.vence ? `pagamento ${L.fmtData(c.vence)}` : '', [h('button', {class: 'btn pq', onclick: () => registrarNota(c)}, 'Recebi'), h('button', {class: 'link', onclick: () => fornecedorSemNota(c, true)}, 'não manda')], atras ? 'warn' : ''); }
    const ate = c.nota_dia, atras = ate && ate < hoje && c.situacao !== 'pago';
    return doc(false, atras ? 'Atrasada' : 'A emitir', ate ? `até ${L.fmtData(ate)}` : '', [h('button', {class: 'btn pq', onclick: () => registrarNota(c)}, 'Registrar'), c.categoria === 'cliente' && !c.chave?.startsWith('video:') ? h('button', {class: 'link', onclick: () => clienteSemNota(c, true)}, 'não emite') : null], atras ? 'bad' : '');
  };
  const celBoleto = (c) => {
    if (c.boleto_em) return doc(true, c.boleto_tipo === 'pix' ? 'Pix' : forn ? 'Boleto recebido' : 'Enviado', L.fmtData(c.boleto_em), [c.boleto_anexo ? h('button', {class: 'link', onclick: () => abrirComprovante(c.boleto_anexo)}, 'ver') : null, h('button', {class: 'link', onclick: () => registrarBoleto(c)}, 'editar')]);
    if (c.situacao === 'pago') return doc(false, 'Não registrado', forn ? 'já pago' : 'cliente já pagou', [h('button', {class: 'link', onclick: () => registrarBoleto(c)}, 'registrar')], 'na');
    if (forn) return doc(false, 'Aguardando', c.vence ? `vence ${L.fmtData(c.vence)}` : 'sem dia', [h('button', {class: 'btn pq', onclick: () => registrarBoleto(c)}, 'Recebi')], c.vence && c.vence < hoje ? 'warn' : '');
    const ate = c.nota_dia || (c.vence ? L.mais(c.vence, -5) : null), atras = ate && ate < hoje;
    return doc(false, atras ? 'Atrasado' : 'A enviar', ate ? `até ${L.fmtData(ate)}` : '', [h('button', {class: 'btn pq', onclick: () => registrarBoleto(c)}, 'Registrar')], atras ? 'bad' : '');
  };
  const celComp = (c) => {
    if (c.situacao === 'pago') return c.comprovante ? doc(true, forn ? 'Pago' : 'Recebido', c.pago_em ? L.fmtData(c.pago_em) : '', [h('button', {class: 'link', onclick: () => abrirComprovante(c.comprovante)}, 'ver')])
      : doc(false, forn ? 'Pago' : 'Recebido', 'falta o comprovante', [podeAnexar(c) ? h('button', {class: 'btn pq', onclick: () => anexarDepois(c)}, 'Anexar') : null], 'warn');
    return doc(false, c.situacao === 'atrasado' ? (forn ? 'Atrasado' : 'Não pagou') : forn ? 'A pagar' : 'Aguardando', c.vence ? `vence ${L.fmtData(c.vence)}` : 'sem dia', [h('button', {class: forn ? 'btn pq' : 'btn sec pq', onclick: () => marcarPago(c, [])}, forn ? 'Paguei' : 'Recebi')], c.situacao === 'atrasado' ? 'bad' : '');
  };
  return h('div', {class: 'cb-tab'},
    h('div', {class: 'cb-cab'}, h('span', {}, forn ? 'Fornecedor' : 'Cliente'), h('span', {}, forn ? 'Nota do fornecedor' : 'Nota fiscal'), h('span', {}, forn ? 'Boleto / Pix' : 'Boleto'), h('span', {}, forn ? 'Comprovante de pagamento' : 'Comprovante')),
    cobs.map((c) => h('div', {class: 'cb-l'},
      h('div', {class: 'cb-cli'}, h('b', {}, nomeCob(c)), h('small', {}, h('span', {class: 'num'}, brl(c.valor)), c.vence ? ` · vence ${L.fmtData(c.vence)}` : ' · sem dia', forn ? ` · ${CAT_CX[c.categoria] || ''}` : '')),
      celNota(c), celBoleto(c), celComp(c))));
}
const csv = (linhas) => linhas.map((l) => l.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
function baixarFechamento(mes, contas) {
  const pagos = contas.filter((c) => c.situacao === 'pago');
  const linhas = [['Data', 'Tipo', 'Categoria', 'Descrição', 'Cliente/Pessoa', 'Valor', 'Nota fiscal', 'Comprovante', 'Conta', 'Guia/PDF da nota'],
    ...pagos.map((c) => [L.fmtData(c.data) + '/' + String(c.data).slice(0, 4), c.tipo === 'entra' ? 'Entrada' : 'Saída', CAT_CX[c.categoria] || c.categoria, c.descricao, c.pessoa || '',
      String(c.valor.toFixed(2)).replace('.', ','), c.nota_numero || '', c.comprovante ? 'sim' : 'falta', c.conta === 'mei' ? 'MEI' : 'MZen', c.anexo ? 'sim' : ''])];
  const a = h('a', {href: URL.createObjectURL(new Blob(['﻿' + csv(linhas)], {type: 'text/csv'})), download: `mzen-fechamento-${mes}.csv`}); document.body.append(a); a.click(); a.remove();
}
// DAS: o valor estimado vem da alíquota sobre o faturamento do mês anterior; quando o Eduardo manda a guia, o valor dela manda
function lancarGuia(das) {
  modalCaixa(`Guia do Simples (DAS) · vence ${L.fmtData(das.vence)}`, [
    {k: 'valor', t: 'Valor da guia (R$)', v: das.valor_confirmado ? das.valor : '', tipo: 'number', ph: `estimado ${brl(das.valor)}`},
    {k: 'vence', t: 'Vencimento', v: das.vence || '', tipo: 'date'}],
    {obrigatorio: false, aviso: 'Anexe o PDF da guia que o Eduardo mandar (opcional). O pagamento continua pedindo o comprovante.'},
    async (v, arq) => {
      const valor = num(v.valor); if (!valor) throw new Error('Coloque o valor da guia.');
      const extra = {valor, vence: v.vence || das.vence, valor_confirmado: true};
      if (arq) extra.anexo = await subirComprovante(arq, das.mes);
      await gravarLanc(das, extra); toast('Guia registrada.');
    });
}
function alterarAliquota() {
  const p = estado.g.parametros;
  modalForm('Alíquota efetiva do Simples', [{k: 'a', t: 'Alíquota efetiva (%) que o Eduardo informou', v: p.aliquota_simples, tipo: 'number'}], async (v) => {
    const a = num(v.a); if (!(a > 0 && a < 30)) throw new Error('Alíquota entre 0 e 30%.');
    if (DEMO) { p.aliquota_simples = a; return rotear(); }
    await salvar('parametros', [{chave: 'aliquota_simples', valor: a}], 'chave'); await recarregar('Alíquota atualizada. As estimativas da DAS foram recalculadas.');
  });
}
async function marcarEnviado(mes, enviado) {
  const chave = 'fechamento_' + mes.replace('-', ''), valor = enviado ? +estado.hoje.replace(/-/g, '') : null;
  if (DEMO) { estado.g.parametros[chave] = valor; return rotear(); }
  await salvar('parametros', [{chave, valor}], 'chave'); await recarregar(enviado ? 'Fechamento marcado como enviado.' : 'Desmarcado.');
}
function blocoDas(mes, contas, contasComp, R) {
  const das = contas.find((c) => c.categoria === 'imposto'), parc = contas.find((c) => c.categoria === 'parcelamento');
  const p = estado.g.parametros, comp = L.somaMesL(mes, -1);
  const fatComp = L.faturamentoMzen(contasComp);
  const itensComp = contasComp.filter((c) => c.tipo === 'entra' && c.conta !== 'mei' && ['cliente', 'avulso'].includes(c.categoria));
  const comNota = itensComp.filter((c) => c.nota_numero);
  const fatAtual = L.faturamentoMzen(contas), estProx = Math.round(fatAtual * (+p.aliquota_simples || 0) / 100);
  const ST = (c) => (c.situacao === 'pago' ? ['ok', 'Paga'] : c.situacao === 'atrasado' ? ['bad', 'Atrasada'] : ['', 'A pagar']);
  const acoes = (c, guia) => h('div', {class: 'cx-acoes'},
    c.situacao === 'pago' ? [c.comprovante ? h('button', {class: 'btn sec pq', onclick: () => abrirComprovante(c.comprovante)}, ic('file-text', 13), 'Comprovante') : null]
      : [guia ? h('button', {class: 'btn sec pq', onclick: () => lancarGuia(c)}, ic('upload', 13), c.valor_confirmado ? 'Corrigir guia' : 'Lançar a guia') : null,
        !c.data ? h('button', {class: 'btn sec pq', onclick: () => definirDia(c)}, 'Definir dia') : null,
        h('button', {class: 'btn pq', onclick: () => marcarPago(c, R)}, ic('check', 13), 'Paguei')],
    c.anexo ? h('button', {class: 'link', onclick: () => abrirComprovante(c.anexo)}, 'Ver guia') : null);
  return h('div', {class: 'card sec'}, h('h2', {}, 'Impostos do mês'),
    h('div', {class: 'sub'}, `Simples Nacional (DAS) e parcelamento. Alíquota efetiva: ${g_aliq()}% `, h('button', {class: 'link', onclick: alterarAliquota}, 'alterar')),
    das ? h('div', {class: 'das-box'},
      h('div', {class: 'cx-l ' + das.situacao}, h('span', {class: 'cx-sinal sai'}, '−'),
        h('div', {class: 'cx-desc'}, h('b', {}, `DAS de ${nomeMes(mes).split(' ')[0].toLowerCase()} · competência ${nomeMes(comp).toLowerCase()}`),
          h('div', {class: 'muted f'}, `vence ${L.fmtData(das.vence)} · ${das.valor_confirmado ? 'valor da guia' : 'estimado'}${das.situacao === 'pago' && das.pago_em ? ` · paga em ${L.fmtData(das.pago_em)}` : ''}`)),
        h('b', {class: 'num'}, brl(das.valor)), h('span', {class: 'tag ' + ST(das)[0]}, ST(das)[1]), acoes(das, true)),
      h('div', {class: 'das-calc'},
        h('div', {}, h('small', {}, `Faturamento de ${nomeMes(comp).split(' ')[0].toLowerCase()}`), h('b', {class: 'num'}, brl(fatComp))),
        h('div', {}, h('small', {}, 'Alíquota efetiva'), h('b', {}, g_aliq() + '%')),
        h('div', {}, h('small', {}, 'Estimativa'), h('b', {class: 'num'}, brl(Math.round(fatComp * (+p.aliquota_simples || 0) / 100)))),
        h('div', {}, h('small', {}, 'Notas registradas'), h('b', {}, `${comNota.length} de ${itensComp.length}`))),
      !das.valor_confirmado && das.situacao !== 'pago' ? h('p', {class: 'muted f'}, 'O valor certo é o da guia que o Eduardo calcula. Quando ela chegar, clique em "Lançar a guia".') : null) : h('p', {class: 'muted'}, 'Sem alíquota cadastrada: clique em alterar.'),
    parc ? h('div', {class: 'cx-l ' + parc.situacao}, h('span', {class: 'cx-sinal sai'}, '−'),
      h('div', {class: 'cx-desc'}, h('b', {}, 'Parcelamento tributário'), h('div', {class: 'muted f'}, `${parc.vence ? 'vence ' + L.fmtData(parc.vence) : 'sem dia de vencimento'} · 60 parcelas, até 2031`)),
      h('b', {class: 'num'}, brl(parc.valor)), h('span', {class: 'tag ' + ST(parc)[0]}, ST(parc)[1]), acoes(parc, false)) : null,
    h('div', {class: 'das-prox'}, ic('calendar', 14), h('span', {}, `Próxima DAS (${nomeMes(L.somaMesL(mes, 1)).split(' ')[0].toLowerCase()}, sobre ${nomeMes(mes).split(' ')[0].toLowerCase()}): faturamento previsto ${brl(fatAtual)}, estimativa `, h('b', {class: 'num'}, brl(estProx)))));
}
function blocoFechamentoCt(mes, contas, pend) {
  const p = estado.g.parametros, enviado = p['fechamento_' + mes.replace('-', '')];
  const pagos = contas.filter((c) => c.situacao === 'pago');
  const das = contas.find((c) => c.categoria === 'imposto');
  const itens = [
    ['Notas e boletos do mês registrados', !pend.length, pend.length ? `${pend.length} faltando` : 'tudo certo'],
    ['DAS paga com comprovante', das && das.situacao === 'pago' && !!das.comprovante, das ? (das.situacao === 'pago' ? (das.comprovante ? 'paga' : 'falta o comprovante') : `vence ${L.fmtData(das.vence)}`) : '—'],
    ['Comprovantes de tudo que foi pago', pagos.every((c) => c.comprovante), `${pagos.filter((c) => !c.comprovante).length} faltando`],
    ['Planilha enviada ao Eduardo', !!enviado, enviado ? `em ${L.fmtData(String(enviado).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3'))}` : 'ainda não']];
  return h('div', {class: 'checklist-fech'}, itens.map(([t, ok, sub]) => h('div', {class: 'chk ' + (ok ? 'ok' : '')}, ic(ok ? 'circle-check' : 'clock', 14), h('span', {}, t), h('small', {}, sub))),
    h('div', {style: {display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px'}},
      h('button', {class: 'btn sec pq', onclick: () => baixarFechamento(mes, contas)}, ic('file-text', 13), 'Baixar planilha'),
      h('button', {class: 'btn sec pq', onclick: () => marcarEnviado(mes, !enviado)}, enviado ? 'Desmarcar envio' : 'Marquei como enviado')));
}

// ---------- Histórico de guias: DAS e parcelamento, mês a mês, com guia e comprovante ----------
let anoGuias = null;
function guiaDoMes(mes, tipo) {
  const chave = tipo === 'das' ? `imposto:das:${mes}` : `parcelamento:${mes}`;
  const sd = dataDoParam(estado.g.parametros?.saldo_data), inicio = sd ? sd.slice(0, 7) : estado.hoje.slice(0, 7);
  const salvo = (estado.g.lancamentos || []).find((l) => l.chave === chave);
  if (mes < inicio) { // antes do Caixa: só o que foi registrado à mão
    if (!salvo) return {chave, mes, tipo: 'sai', categoria: tipo === 'das' ? 'imposto' : 'parcelamento', descricao: tipo === 'das' ? 'Simples Nacional (DAS)' : 'Parcelamento tributário', conta: 'mzen', vazio: true};
    const pago = salvo.status === 'pago';
    return {...salvo, valor: pago && salvo.valor_pago != null ? +salvo.valor_pago : +salvo.valor, situacao: pago ? 'pago' : salvo.vence && salvo.vence < estado.hoje ? 'atrasado' : 'previsto'};
  }
  return caixaDoMes(mes).contas.find((c) => c.chave === chave) || null;
}
// Registrar uma guia (inclusive de meses antigos): valor, vencimento, PDF da guia e, se já pagou, data e comprovante
function registrarGuia(g, tipo) {
  const vals = {valor: g.vazio ? '' : g.valor, vence: g.vence || `${g.mes}-${tipo === 'das' ? '20' : '28'}`, pago_em: g.pago_em || ''};
  let guia = null, comp = null;
  const arquivo = (rot, set) => { const nome = h('span', {class: 'muted f'}, 'nenhum arquivo'); const z = h('label', {class: 'cx-anexo'}, h('input', {type: 'file', accept: 'image/*,application/pdf', style: {display: 'none'}, onchange: (e) => { set(e.target.files[0] || null); nome.textContent = e.target.files[0]?.name || 'nenhum arquivo'; z.classList.toggle('ok', !!e.target.files[0]); }}), ic('upload', 16), h('div', {}, h('b', {}, rot), h('div', {}, nome))); return z; };
  const campo = (k, t, tipoC) => h('label', {}, h('span', {}, t), h('input', {type: tipoC, value: vals[k], step: tipoC === 'number' ? '0.01' : null, oninput: (e) => (vals[k] = e.target.value)}));
  const salvarB = h('button', {class: 'btn', onclick: async () => {
    const valor = num(vals.valor); if (!valor) return toast('Coloque o valor da guia.');
    if (vals.pago_em && !comp && !g.comprovante) return toast('Pago precisa do comprovante.');
    salvarB.disabled = true; salvarB.textContent = 'Salvando...';
    try {
      const extra = {valor, vence: vals.vence || null, valor_confirmado: true};
      if (guia) extra.anexo = await subirComprovante(guia, g.mes);
      if (vals.pago_em) Object.assign(extra, {status: 'pago', valor_pago: valor, pago_em: vals.pago_em}, comp ? {comprovante: await subirComprovante(comp, g.mes)} : {});
      await gravarLanc({...g, mes: g.mes}, extra); m.remove(); toast('Guia salva no histórico.');
    } catch (e) { toast(e.message); salvarB.disabled = false; salvarB.textContent = 'Salvar'; }
  }}, 'Salvar');
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa', style: {maxWidth: '520px'}},
    h('h2', {}, `${tipo === 'das' ? 'DAS' : 'Parcelamento'} · ${nomeMes(g.mes)}`),
    tipo === 'das' ? h('p', {class: 'muted f'}, `Competência ${nomeMes(L.somaMesL(g.mes, -1)).toLowerCase()} (faturamento do mês anterior).`) : null,
    h('div', {class: 'form'}, campo('valor', 'Valor da guia (R$)', 'number'), campo('vence', 'Vencimento', 'date'), campo('pago_em', 'Pago em (deixe vazio se ainda não pagou)', 'date')),
    arquivo(g.anexo ? 'Trocar o PDF da guia' : 'PDF da guia (opcional)', (f) => (guia = f)),
    arquivo(g.comprovante ? 'Trocar o comprovante' : 'Comprovante de pagamento (se já pagou)', (f) => (comp = f)),
    h('div', {style: {display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '12px'}}, h('button', {class: 'btn sec', onclick: () => m.remove()}, 'Cancelar'), salvarB)));
  document.body.append(m);
}
function celulaGuia(g, tipo) {
  if (!g) return h('td', {class: 'muted'}, '—');
  const st = g.vazio ? ['', 'Sem registro'] : g.situacao === 'pago' ? (g.comprovante ? ['ok', 'Paga'] : ['warn', 'Paga, sem comprovante']) : g.situacao === 'atrasado' ? ['bad', 'Atrasada'] : ['', g.valor_confirmado ? 'A pagar' : 'Estimada'];
  return h('td', {class: 'gh-cel'},
    h('div', {class: 'gh-top'}, h('b', {class: 'num'}, g.vazio ? '—' : brl(g.valor)), h('span', {class: 'tag ' + st[0]}, st[1])),
    h('div', {class: 'muted f'}, g.vazio ? 'antes do Caixa' : [g.vence ? `vence ${L.fmtData(g.vence)}` : 'sem dia', g.situacao === 'pago' && g.pago_em ? ` · paga ${L.fmtData(g.pago_em)}` : '']),
    h('div', {class: 'gh-acoes'},
      g.anexo ? h('button', {class: 'link', onclick: () => abrirComprovante(g.anexo)}, 'Guia') : null,
      g.comprovante ? h('button', {class: 'link', onclick: () => abrirComprovante(g.comprovante)}, 'Comprovante') : null,
      h('button', {class: 'link', onclick: () => registrarGuia(g, tipo)}, g.vazio ? 'Registrar' : 'Editar'),
      !g.vazio && g.situacao !== 'pago' ? h('button', {class: 'link', onclick: () => marcarPago(g, [])}, 'Paguei') : null));
}
function baixarGuias(ano, linhas) {
  const L2 = [['Mês', 'Tipo', 'Competência', 'Vencimento', 'Valor', 'Situação', 'Pago em', 'Guia anexada', 'Comprovante'],
    ...linhas.flatMap(({mes, das, parc}) => [[mes, 'DAS', L.somaMesL(mes, -1), das], [mes, 'Parcelamento', '', parc]].filter((x) => x[3] && !x[3].vazio)
      .map(([m, t, c, g]) => [m, t, c, g.vence || '', String((+g.valor).toFixed(2)).replace('.', ','), g.situacao, g.pago_em || '', g.anexo ? 'sim' : 'não', g.comprovante ? 'sim' : 'não']))];
  const a = h('a', {href: URL.createObjectURL(new Blob(['﻿' + csv(L2)], {type: 'text/csv'})), download: `mzen-guias-${ano}.csv`}); document.body.append(a); a.click(); a.remove();
}
function blocoHistoricoGuias() {
  anoGuias ||= +estado.hoje.slice(0, 4);
  const meses = Array.from({length: 12}, (_, i) => `${anoGuias}-${String(i + 1).padStart(2, '0')}`).filter((m) => m <= L.somaMesL(estado.hoje.slice(0, 7), 1));
  const linhas = meses.map((mes) => ({mes, das: guiaDoMes(mes, 'das'), parc: guiaDoMes(mes, 'parc')})).reverse();
  const todas = linhas.flatMap((l) => [l.das, l.parc]).filter((g) => g && !g.vazio);
  const pagoAno = todas.filter((g) => g.situacao === 'pago').reduce((t, g) => t + g.valor, 0);
  const atrasadas = todas.filter((g) => g.situacao === 'atrasado');
  const semComp = todas.filter((g) => g.situacao === 'pago' && !g.comprovante);
  const semReg = linhas.filter((l) => l.das?.vazio).length;
  return h('div', {class: 'card sec'},
    h('div', {class: 'gh-cab'}, h('div', {}, h('h2', {}, 'Histórico de guias'), h('div', {class: 'sub'}, 'Todas as guias do Simples e do parcelamento, com o PDF da guia e o comprovante de pagamento. É o que o Eduardo e a Receita pedem.')),
      h('div', {class: 'mes-nav'}, h('button', {class: 'ic-btn', 'aria-label': 'Ano anterior', onclick: () => { anoGuias--; rotear(); }}, ic('chevron-left')), h('b', {}, String(anoGuias)),
        h('button', {class: 'ic-btn', 'aria-label': 'Próximo ano', onclick: () => { anoGuias++; rotear(); }}, ic('chevron-right')))),
    h('div', {class: 'gh-resumo'},
      h('span', {}, 'Pago no ano: ', h('b', {class: 'num'}, brl(pagoAno))),
      atrasadas.length ? h('span', {class: 'bad'}, `${atrasadas.length} atrasada${atrasadas.length > 1 ? 's' : ''}: pagar com multa e juros (peça a guia atualizada ao Eduardo)`) : h('span', {class: 'ok'}, 'Nenhuma guia atrasada'),
      semComp.length ? h('span', {class: 'warn'}, `${semComp.length} paga${semComp.length > 1 ? 's' : ''} sem comprovante`) : null,
      semReg ? h('span', {class: 'muted'}, `${semReg} ${semReg > 1 ? 'meses' : 'mês'} sem registro`) : null,
      h('button', {class: 'btn sec pq', onclick: () => baixarGuias(anoGuias, linhas)}, ic('file-text', 13), 'Baixar histórico')),
    h('div', {class: 'tabela', style: {maxHeight: 'none'}}, h('table', {class: 'gh-tbl'},
      h('thead', {}, h('tr', {}, h('th', {}, 'Mês do pagamento'), h('th', {}, 'Simples (DAS)'), h('th', {}, 'Parcelamento'))),
      h('tbody', {}, linhas.map((l) => h('tr', {class: l.mes === estado.hoje.slice(0, 7) ? 'atual' : ''},
        h('td', {}, h('b', {}, nomeMes(l.mes)), h('div', {class: 'muted f'}, `competência ${nomeMes(L.somaMesL(l.mes, -1)).split(' ')[0].toLowerCase()}`)),
        celulaGuia(l.das, 'das'), celulaGuia(l.parc, 'parc')))))));
}

function telaContabil() {
  mesCt ||= estado.hoje.slice(0, 7);
  const contas = contasCt(mesCt), prox = contasCt(L.somaMesL(mesCt, 1)), comp = contasCt(L.somaMesL(mesCt, -1));
  const fim = mesCt + '-31';
  // cobranças do mês (o cliente paga neste mês) + as do mês que vem cuja nota/boleto já sai neste mês
  const ehCob = (c) => c.tipo === 'entra' && ['cliente', 'avulso'].includes(c.categoria);
  const cobs = [...contas.filter(ehCob), ...prox.filter((c) => ehCob(c) && c.nota_dia && c.nota_dia <= fim)].sort((a, b) => String(a.vence || '9').localeCompare(String(b.vence || '9')));
  const pend = L.notasPendentes(cobs, estado.hoje).filter((n) => !semNotaCli(n.item) && n.item.conta !== 'mei');
  const bolPend = L.boletosPendentes(cobs, estado.hoje);
  const pags = contas.filter((c) => c.tipo === 'sai' && ['equipe', 'fixa', 'avulso', 'outro'].includes(c.categoria)).sort((a, b) => String(a.vence || '9').localeCompare(String(b.vence || '9')));
  const notasForn = pags.filter((c) => !c.sem_nota && c.nota_numero !== 'sem nota' && !ehNotaFiscal(c.nota_numero) && c.categoria !== 'avulso').length;
  const pagos = contas.filter((c) => c.situacao === 'pago');
  const semComp = pagos.filter((c) => !c.comprovante && !['retirada'].includes(c.categoria) || (c.categoria === 'retirada' && !c.comprovante));
  const recebSemNota = [];
  const das = contas.find((c) => c.categoria === 'imposto');
  const fat = L.faturamentoMzen(contas);
  return casca('Contábil', 'Notas, boletos, comprovantes, impostos e o fechamento do mês para o Eduardo.', [botaoOlho(),
      h('button', {class: 'btn', onclick: () => baixarFechamento(mesCt, contas)}, ic('file-text', 14), 'Baixar fechamento (planilha)')],
    h('div', {class: 'vistas-linha'},
      h('div', {class: 'mes-nav'}, h('button', {class: 'ic-btn', 'aria-label': 'Mês anterior', onclick: () => { mesCt = L.somaMesL(mesCt, -1); rotear(); }}, ic('chevron-left')),
        h('b', {}, nomeMes(mesCt)), h('button', {class: 'ic-btn', 'aria-label': 'Próximo mês', onclick: () => { mesCt = L.somaMesL(mesCt, 1); rotear(); }}, ic('chevron-right'))),
      h('span', {class: 'resumo'}, 'Regra: nota e boleto saem antes do cliente pagar')),
    h('div', {class: 'grid g4'},
      kpiX('Notas a emitir', pend.length, {nota: pend.filter((n) => n.atrasada).length ? `${pend.filter((n) => n.atrasada).length} atrasadas` : 'no mês', cor: pend.some((n) => n.atrasada) ? 'var(--bad)' : 'var(--azul)', cls: pend.some((n) => n.atrasada) ? 'bad' : ''}),
      kpiX('Boletos a enviar', bolPend.length, {nota: bolPend.filter((n) => n.atrasada).length ? `${bolPend.filter((n) => n.atrasada).length} atrasados` : 'no mês', cor: bolPend.some((n) => n.atrasada) ? 'var(--bad)' : 'var(--azul)', cls: bolPend.some((n) => n.atrasada) ? 'bad' : ''}),
      kpiX('Faturamento da MZen', brl(fat), {nota: das ? `base do DAS de ${nomeMes(L.somaMesL(mesCt, 1)).split(' ')[0].toLowerCase()}` : '', cor: 'var(--roxo)'}),
      kpiX('Comprovantes faltando', semComp.length, {nota: `pagos ou recebidos sem comprovante · ${notasForn} notas de fornecedor a receber`, cor: semComp.length ? 'var(--warn)' : 'var(--ok)'})),
    blocoDas(mesCt, contas, comp, []),
    blocoHistoricoGuias(),
    h('div', {class: 'card sec'}, h('h2', {}, 'Cobranças do mês'), h('div', {class: 'sub'}, 'Cada cliente com os três documentos: nota fiscal (quem recebe nota), boleto (todos) e o comprovante do pagamento. A nota e o boleto saem antes do cliente pagar.'),
      cobs.length ? tabelaCobrancas(cobs) : h('p', {class: 'vazio'}, 'Nenhuma cobrança neste mês.')),
    h('div', {class: 'card sec'}, h('h2', {}, 'Pagamentos do mês (fornecedores)'), h('div', {class: 'sub'}, 'Equipe, despesas e custos de jobs: a nota e o boleto ou Pix que o fornecedor mandou, e o comprovante de que a MZen pagou. Retiradas e impostos ficam fora (impostos estão acima).'),
      pags.length ? tabelaCobrancas(pags, true) : h('p', {class: 'vazio'}, 'Nenhum pagamento neste mês.')),
    h('div', {class: 'sec'},
      h('div', {class: 'card'}, h('h2', {}, 'Fechamento para o Eduardo'), h('div', {class: 'sub'}, 'Tudo que entrou e saiu no mês, com nota e comprovante. Baixe a planilha e mande junto com os comprovantes.'),
        blocoFechamentoCt(mesCt, contas, [...pend, ...bolPend]),
        h('div', {class: 'fluxo-fin'},
          h('div', {class: 'fl ent'}, h('span', {}, 'Entradas recebidas', h('small', {}, `${pagos.filter((c) => c.tipo === 'entra').length} lançamentos`)), h('b', {class: 'num'}, brl(pagos.filter((c) => c.tipo === 'entra').reduce((t, c) => t + c.valor, 0)))),
          h('div', {class: 'fl sai'}, h('span', {}, 'Saídas pagas', h('small', {}, `${pagos.filter((c) => c.tipo === 'sai').length} lançamentos`)), h('b', {class: 'num'}, brl(pagos.filter((c) => c.tipo === 'sai').reduce((t, c) => t + c.valor, 0)))),
          null),
        semComp.length || recebSemNota.length ? [h('div', {class: 'exec-sec'}, 'Falta para fechar'),
          ...semComp.map((c) => h('div', {class: 'sug'}, h('div', {}, h('b', {}, c.descricao), h('div', {class: 'muted f'}, `${L.fmtData(c.data)} · ${brl(c.valor)} · sem comprovante`)), h('button', {class: 'btn sec pq', onclick: () => anexarDepois(c)}, ic('upload', 13), 'Anexar'))),
          ...recebSemNota.map((c) => h('div', {class: 'sug'}, h('div', {}, h('b', {}, c.categoria === 'cliente' && !c.chave?.startsWith('video:') ? nomeCliente(c.descricao) : c.descricao), h('div', {class: 'muted f'}, `${L.fmtData(c.data)} · ${brl(c.valor)} · recebido sem número de nota`)),
            h('button', {class: 'btn sec pq', onclick: () => registrarNota({cliente: c.pessoa || c.descricao, item: c})}, 'Registrar nota')))] : h('p', {class: 'ok', style: {marginTop: '8px'}}, 'Nada pendente para o fechamento.'))));
}
const g_aliq = () => String(estado.g.parametros?.aliquota_simples ?? 0).replace('.', ',');

// ---------- Vídeos: previsão da nota da HCX (cobrada por vídeo) e andamento dos vídeos de todos os clientes ----------
// Clientes avulsos/freela que pagam por vídeo entregue: marcados em clientes.por_video (HCX vem marcado)
const porVideo = () => { const xs = estado.clientes.filter((c) => c.por_video).map((c) => c.nome); return xs.length || estado.clientes.some((c) => 'por_video' in c) ? xs : ['HCX']; };
const cfgVideo = (cliente) => estado.clientes.find((c) => c.nome === cliente) || {};
// Desde quando o cliente é controlado aqui: vídeos com data antes disso já foram cobrados por fora
const desdeVideo = (cliente) => cfgVideo(cliente).por_video_desde || (cliente === 'HCX' ? '2026-11-18' : null);
const TIPOS_VIDEO = [['video', 'Vídeo / Reels / orgânico'], ['anuncio', 'Formato de anúncio'], ['corte', 'Corte de podcast'], ['captacao', 'Captação in loco'], ['outro', 'Outro']];
const nomeTipoV = (t) => (TIPOS_VIDEO.find(([v]) => v === t) || [, t])[1];
const ETAPAS_VID = ['Na fila', 'Em produção', 'Ajustes', 'Aprovação interna', 'Aguardando cliente', 'Aprovado, falta postar', 'Agendado', 'Postado'];
const PRONTO = new Set(['Aprovado, falta postar', 'Agendado', 'Postado']);
let cliVideos = null, vistaVid = 'nota';
// Preços: os do cliente (clientes.precos_video) ou, se não tiver, os padrões
function precosVideo(cliente = cliVideos) {
  // preços ficam em precos_cliente (só a gestão lê); clientes.precos_video é o lugar antigo
  const p = estado.g.parametros || {}, c = (estado.g.precos || {})[cliente] || cfgVideo(cliente).precos_video || {};
  return {video: c.video ?? p.preco_video ?? 200, anuncio: c.anuncio ?? p.preco_anuncio ?? 135, corte: c.corte ?? p.preco_corte ?? 50, captacao: c.captacao ?? p.preco_captacao ?? 1700, outro: 0};
}
// O que o nome do card sugere: anúncio conta um por formato (9:16, 1:1, 16:9, 4:5); captação, corte de podcast ou vídeo
function sugerirItens(nome, P) {
  const n = String(nome || '').toLowerCase();
  if (/capta[çc][ãa]o/.test(n)) return [{tipo: 'captacao', qtd: 1, valor: P.captacao}];
  if (/an[úu]ncio|\bads?\b/.test(n)) return [{tipo: 'anuncio', qtd: Math.max(1, (n.match(/\b(9\s?:\s?16|1\s?:\s?1|16\s?:\s?9|4\s?:\s?5)\b/g) || []).length), valor: P.anuncio}];
  if (/corte/.test(n) && /podcast/.test(n)) return [{tipo: 'corte', qtd: 1, valor: P.corte}];
  return [{tipo: 'video', qtd: 1, valor: P.video}];
}
const totalItens = (itens) => (itens || []).reduce((s, i) => s + (+i.qtd || 0) * (+i.valor || 0), 0);
const resumoItens = (itens) => (itens || []).map((i) => `${i.qtd}× ${nomeTipoV(i.tipo).split(' /')[0].toLowerCase()}`).join(' + ');

// Relatório para anexar à nota fiscal: o que foi entregue, quanto conta cada item e o total
function relatorioNota(cliente, linhas, titulo) {
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const money = (v) => (+v || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
  const ls = linhas.slice().sort((a, b) => (a.data || '9').localeCompare(b.data || '9'));
  const total = ls.reduce((t, l) => t + l.total, 0);
  const porTipo = {};
  for (const l of ls) for (const i of l.itens || []) { const k = nomeTipoV(i.tipo); porTipo[k] ||= {qtd: 0, valor: 0, unit: +i.valor || 0}; porTipo[k].qtd += +i.qtd || 0; porTipo[k].valor += (+i.qtd || 0) * (+i.valor || 0); }
  const datas = ls.map((l) => l.data).filter(Boolean);
  const per = datas.length ? `${L.fmtData(datas[0])}/${datas[0].slice(0, 4)} a ${L.fmtData(datas[datas.length - 1])}/${datas[datas.length - 1].slice(0, 4)}` : '';
  const linhasHtml = ls.map((l) => (l.itens || []).map((i, k) => `<tr>
      <td class="d">${k ? '' : (l.data ? L.fmtData(l.data) + '/' + l.data.slice(2, 4) : '—')}</td>
      <td>${k ? '' : esc(l.nome)}${!k && l.obs ? `<small>${esc(l.obs)}</small>` : ''}</td>
      <td>${esc(nomeTipoV(i.tipo))}</td><td class="n">${+i.qtd || 0}</td><td class="n">${money(i.valor)}</td><td class="n b">${money((+i.qtd || 0) * (+i.valor || 0))}</td></tr>`).join('')).join('');
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório de serviços · ${esc(nomeCliente(cliente))} · ${esc(titulo)}</title>
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  *{box-sizing:border-box} body{margin:0;font-family:Poppins,Arial,sans-serif;color:#0F172A;background:#F1F5F9}
  .pg{max-width:820px;margin:24px auto;background:#fff;padding:40px 44px;border-radius:12px}
  .top{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;border-bottom:3px solid #7B2BE9;padding-bottom:18px}
  .top img{height:38px} .eb{font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#7B2BE9}
  h1{font-size:24px;margin:4px 0 2px} .sub{color:#475569;font-size:13px}
  .meta{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:20px 0}
  .meta div{background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:10px 12px} .meta small{display:block;font-size:11px;color:#64748B;text-transform:uppercase;letter-spacing:.05em} .meta b{font-size:15px}
  table{width:100%;border-collapse:collapse;font-size:12.5px} th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#64748B;border-bottom:1px solid #CBD5E1;padding:8px 6px}
  td{padding:8px 6px;border-bottom:1px solid #EEF2F6;vertical-align:top} td small{display:block;color:#64748B;font-size:11px} .d{white-space:nowrap;color:#475569} .n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums} .b{font-weight:600}
  th.n{text-align:right}
  .res{display:flex;gap:24px;justify-content:space-between;align-items:flex-start;margin-top:22px}
  .res table{max-width:420px} .tot{background:#7B2BE9;color:#fff;border-radius:12px;padding:16px 20px;min-width:220px;text-align:right} .tot small{display:block;font-size:12px;opacity:.9} .tot b{font-size:26px}
  .ass{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:48px;font-size:12px;color:#475569} .ass div{border-top:1px solid #94A3B8;padding-top:6px}
  .rod{margin-top:28px;font-size:11px;color:#94A3B8;text-align:center}
  .bar{max-width:820px;margin:16px auto 0;display:flex;gap:8px;justify-content:flex-end} .bar button{font:inherit;font-size:13px;border:0;border-radius:9px;padding:9px 16px;background:#7B2BE9;color:#fff;cursor:pointer}
  @media print{body{background:#fff}.pg{margin:0;padding:0;border-radius:0}.bar{display:none}}
</style></head><body>
<div class="bar"><button onclick="print()">Baixar PDF / imprimir</button></div>
<div class="pg">
  <div class="top"><div><div class="eb">Relatório de serviços</div><h1>${esc(nomeCliente(cliente))}</h1><div class="sub">${esc(titulo)}${per ? ' · entregas de ' + per : ''}</div></div>
    <img src="${location.origin}/assets/logo.png" alt="Mzen"></div>
  <div class="meta"><div><small>Itens</small><b>${ls.length}</b></div><div><small>Nota fiscal nº</small><b>&nbsp;</b></div><div><small>Emitido em</small><b>${L.fmtData(estado.hoje)}/${estado.hoje.slice(0, 4)}</b></div></div>
  <table><thead><tr><th>Data</th><th>Entrega</th><th>Serviço</th><th class="n">Qtd</th><th class="n">Valor un.</th><th class="n">Total</th></tr></thead><tbody>${linhasHtml}</tbody></table>
  <div class="res"><table><thead><tr><th>Resumo por serviço</th><th class="n">Qtd</th><th class="n">Total</th></tr></thead><tbody>
    ${Object.entries(porTipo).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${v.qtd}</td><td class="n b">${money(v.valor)}</td></tr>`).join('')}</tbody></table>
    <div class="tot"><small>Total desta nota</small><b>${money(total)}</b></div></div>
  <div class="ass"><div>Mzen Marketing</div><div>${esc(nomeCliente(cliente))} · de acordo</div></div>
  <div class="rod">Relatório gerado pelo Mzen Lab com as entregas registradas no quadro de produção.</div>
</div></body></html>`;
  const w = window.open('', '_blank');
  if (!w) { toast('O navegador bloqueou a janela. Libere pop-ups para o painel e tente de novo.'); return; }
  w.document.open(); w.document.write(html); w.document.close();
}

// Linhas da nota de um cliente: cada card de vídeo + itens avulsos
function linhasNota(cliente) {
  const P = precosVideo(cliente), reg = Object.fromEntries((estado.g.videos || []).map((v) => [v.id, v]));
  const desde = desdeVideo(cliente);
  const cards = estado.cp.filter((c) => c.area === 'Edição de vídeo' && c.cliente === cliente);
  const linhas = cards.map((c) => {
    const r = reg[c.id];
    const antigo = !r && desde && c.data_post && c.data_post < desde;
    return {id: c.id, card: c, nome: L.tituloPeca ? L.tituloPeca(c) : c.card, data: c.data_post, etapa: c.etapa, link: c.link,
      itens: r?.itens?.length ? r.itens : sugerirItens(c.card, P), sugerido: !r?.itens?.length, nota: r?.nota || (antigo ? 'anterior' : null), recebe_em: r?.recebe_em || null, obs: r?.obs || null};
  });
  for (const r of estado.g.videos || []) if (r.cliente === cliente && String(r.id).startsWith('m-'))
    linhas.push({id: r.id, avulso: true, nome: r.descricao || 'Item avulso', data: r.data, etapa: null, itens: r.itens || [], nota: r.nota || null, recebe_em: r.recebe_em || null, obs: r.obs || null});
  return linhas.map((l) => ({...l, total: totalItens(l.itens)})).sort((a, b) => (a.data || '9').localeCompare(b.data || '9'));
}

// Quanto o cliente que paga por vídeo deposita no mês: a nota do trabalho do mês anterior.
// Dezembro recebe o trabalho de novembro; janeiro recebe a nota de dezembro (fechada ou, se ainda aberta, a previsão).
// Com contrato cadastrado, o mês em que começou pela metade ainda vale o contrato; sem contrato, conta desde o primeiro mês.
function inicioVideo(cliente) {
  const d = desdeVideo(cliente); if (!d) return '0000-00';
  const temContrato = (estado.g.contratos || []).some((c) => c.cliente === cliente && +c.valor_mes && c.status !== 'encerrado');
  return temContrato && d.slice(8, 10) !== '01' ? somaMes(d.slice(0, 7), 1) : d.slice(0, 7);
}
// Uma nota pode ter o mês de recebimento marcado à mão (recebe_em), quando o cliente paga antes do mês seguinte.
function receitaVideo(cliente, mesRecebe) {
  const trab = somaMes(mesRecebe, -1), atual = estado.hoje.slice(0, 7);
  const ls = linhasNota(cliente);
  const marcada = ls.filter((l) => l.nota && l.recebe_em === mesRecebe).reduce((s, l) => s + l.total, 0);
  if (trab < inicioVideo(cliente) || trab > atual) return marcada ? {valor: marcada, trab, previsao: false} : null;
  const fechada = ls.filter((l) => l.nota === trab && !l.recebe_em).reduce((s, l) => s + l.total, 0);
  const aberta = trab === atual ? ls.filter((l) => !l.nota).reduce((s, l) => s + l.total, 0) : 0;
  return {valor: fechada + aberta + marcada, trab, previsao: aberta > 0};
}
// Contratos do mês com o valor de quem paga por vídeo trocado pela nota correspondente
function contratosDoMes(mes) {
  const pv = porVideo();
  const lista = (estado.g.contratos || []).map((c) => {
    if (!pv.includes(c.cliente)) return c;
    const r = receitaVideo(c.cliente, mes);
    return r ? {...c, valor_mes: r.valor, porVideo: r} : c;
  });
  // Freela sem contrato cadastrado: entra só pelo que a nota de vídeos dá
  for (const cl of pv) if (!lista.some((c) => c.cliente === cl && c.status !== 'encerrado' && (+c.valor_mes || c.porVideo))) {
    const r = receitaVideo(cl, mes);
    if (r?.valor) lista.push({cliente: cl, valor_mes: r.valor, status: 'ativo', porVideo: r});
  }
  return lista;
}

async function salvarVideo(linha, mudancas) {
  const reg = (estado.g.videos || []).find((v) => v.id === linha.id);
  const novo = {id: linha.id, cliente: linha.card?.cliente || reg?.cliente || cliVideos, itens: linha.itens, nota: linha.nota === 'anterior' ? null : linha.nota, obs: linha.obs,
    ...(linha.avulso ? {descricao: linha.nome, data: linha.data} : {}), ...mudancas, atualizado_em: new Date().toISOString()};
  if (DEMO) { if (reg) Object.assign(reg, novo); else estado.g.videos.push(novo); return; }
  await salvar('videos_nota', [novo], 'id');
  if (reg) Object.assign(reg, novo); else estado.g.videos.push(novo);
}

function editarItensVideo(linha) {
  const P = precosVideo();
  let itens = linha.itens.map((i) => ({...i}));
  let desc = linha.nome, data = linha.data || estado.hoje, obs = linha.obs || '';
  const lista = h('div', {class: 'vid-itens'});
  const total = h('b', {class: 'num'});
  const desenhar = () => {
    total.textContent = brl(totalItens(itens));
    lista.replaceChildren(...itens.map((it, k) => h('div', {class: 'vid-item'},
      h('select', {onchange: (e) => { it.tipo = e.target.value; it.valor = P[it.tipo] ?? it.valor; desenhar(); }}, TIPOS_VIDEO.map(([v, t]) => h('option', {value: v, selected: v === it.tipo}, t))),
      h('input', {type: 'number', min: 0, step: 1, value: it.qtd, title: 'Quantidade', oninput: (e) => { it.qtd = num(e.target.value) || 0; total.textContent = brl(totalItens(itens)); }}),
      h('input', {type: 'number', min: 0, step: 5, value: it.valor, title: 'Valor unitário (R$)', oninput: (e) => { it.valor = num(e.target.value) || 0; total.textContent = brl(totalItens(itens)); }}),
      h('button', {class: 'ic-btn', title: 'Tirar', onclick: () => { itens.splice(k, 1); desenhar(); }}, ic('trash', 14)))));
  };
  desenhar();
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa', style: {maxWidth: '560px'}},
    h('h2', {}, linha.avulso || !linha.id ? (linha.id ? 'Item avulso' : 'Novo item avulso') : linha.nome),
    linha.card ? h('p', {class: 'muted'}, `${linha.data ? L.fmtData(linha.data) + ' · ' : ''}${linha.etapa}`, linha.link ? [' · ', h('a', {href: linha.link, target: '_blank', rel: 'noopener'}, 'abrir no Trello')] : null) : null,
    linha.avulso || !linha.id ? h('div', {class: 'form'},
      h('label', {}, h('span', {}, 'Descrição'), h('input', {value: desc, placeholder: 'ex.: Captação in loco', oninput: (e) => (desc = e.target.value)})),
      h('label', {}, h('span', {}, 'Data'), h('input', {type: 'date', value: data, oninput: (e) => (data = e.target.value)}))) : null,
    h('div', {class: 'exec-sec'}, 'O que entra na nota'),
    h('div', {class: 'vid-item vid-cab muted f'}, h('span', {}, 'Tipo'), h('span', {}, 'Qtd.'), h('span', {}, 'Valor unit.'), h('span', {})),
    lista,
    h('button', {class: 'btn sec', style: {marginTop: '6px'}, onclick: () => { itens.push({tipo: 'video', qtd: 1, valor: P.video}); desenhar(); }}, ic('plus', 14), 'Mais um item'),
    h('div', {class: 'form'}, h('label', {}, h('span', {}, 'Observação'), h('input', {value: obs, placeholder: 'ex.: aula extra, 3 cortes', oninput: (e) => (obs = e.target.value)}))),
    h('div', {class: 'linha', style: {display: 'flex', gap: '8px', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px'}},
      h('span', {}, 'Total: ', total),
      h('div', {style: {display: 'flex', gap: '8px'}},
        linha.avulso ? h('button', {class: 'btn sec', onclick: async () => {
          if (!confirm('Apagar este item avulso?')) return;
          try { if (!DEMO) { const {error} = await sb.from('videos_nota').delete().eq('id', linha.id); if (error) throw error; }
            estado.g.videos = estado.g.videos.filter((v) => v.id !== linha.id); m.remove(); rotear(); } catch (e) { toast(e.message); } }}, 'Apagar') : null,
        h('button', {class: 'btn sec', onclick: () => m.remove()}, 'Cancelar'),
        h('button', {class: 'btn', onclick: async () => {
          try {
            const base = linha.id ? linha : {id: 'm-' + Date.now().toString(36), avulso: true, nota: null, card: {cliente: cliVideos}};
            if (base.avulso && !desc.trim()) throw new Error('Escreva a descrição.');
            await salvarVideo({...base, itens, obs: obs || null, nome: desc, data}, base.avulso ? {cliente: cliVideos, descricao: desc, data} : {});
            m.remove(); toast('Salvo.'); rotear();
          } catch (e) { toast(e.message); } }}, 'Salvar')))));
  document.body.append(m);
}

function fecharNota(abertas) {
  let mes = estado.hoje.slice(0, 7), recebe = somaMes(estado.hoje.slice(0, 7), 1);
  const marcados = new Set(abertas.map((l) => l.id));
  const soma = h('b', {class: 'num'});
  const atualizar = () => { soma.textContent = brl(abertas.filter((l) => marcados.has(l.id)).reduce((s, l) => s + l.total, 0)); };
  atualizar();
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('div', {class: 'caixa', style: {maxWidth: '620px'}},
    h('h2', {}, `Fechar a nota de ${nomeCliente(cliVideos)}`),
    h('p', {class: 'muted'}, 'Marque o que entra nesta nota. O que ficar de fora continua na previsão da próxima.'),
    h('div', {class: 'form'}, h('label', {}, h('span', {}, 'Mês do trabalho'), h('input', {type: 'month', value: mes, oninput: (e) => (mes = e.target.value)})),
      h('label', {}, h('span', {}, 'Mês em que o cliente paga (entra no Financeiro)'), h('input', {type: 'month', value: recebe, oninput: (e) => (recebe = e.target.value)}))),
    h('div', {class: 'vid-fechar'}, abertas.map((l) => h('label', {class: 'vid-chk'},
      h('input', {type: 'checkbox', checked: true, onchange: (e) => { e.target.checked ? marcados.add(l.id) : marcados.delete(l.id); atualizar(); }}),
      h('span', {}, l.nome, h('small', {class: 'muted'}, ` ${l.data ? L.fmtData(l.data) : ''} · ${resumoItens(l.itens)}${l.etapa && !PRONTO.has(l.etapa) ? ' · ' + l.etapa : ''}`)),
      h('b', {class: 'num'}, brl(l.total))))),
    h('div', {class: 'linha', style: {display: 'flex', gap: '8px', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px'}},
      h('span', {}, 'Total da nota: ', soma),
      h('div', {style: {display: 'flex', gap: '8px'}}, h('button', {class: 'btn sec', onclick: () => m.remove()}, 'Cancelar'),
        h('button', {class: 'btn', onclick: async (e) => {
          if (!/^\d{4}-\d{2}$/.test(mes)) return toast('Escolha o mês da nota.');
          e.currentTarget.disabled = true;
          if (!/^\d{4}-\d{2}$/.test(recebe)) return toast('Escolha o mês em que o cliente paga.');
          const extra = recebe === somaMes(mes, 1) ? {recebe_em: null} : {recebe_em: recebe};
          try { for (const l of abertas.filter((x) => marcados.has(x.id))) await salvarVideo(l, {nota: mes, ...extra});
            m.remove(); toast(`Nota de ${nomeMes(mes)} fechada.`); rotear(); } catch (err) { toast(err.message); e.currentTarget.disabled = false; } }}, 'Fechar nota')))));
  document.body.append(m);
}

function precosModal() {
  const P = precosVideo();
  modalForm(`Preços por vídeo · ${nomeCliente(cliVideos)}`, [
    {k: 'preco_video', t: 'Vídeo editado / orgânico / Reels (R$)', v: P.video, tipo: 'number'},
    {k: 'preco_anuncio', t: 'Formato de anúncio (R$ por formato)', v: P.anuncio, tipo: 'number'},
    {k: 'preco_corte', t: 'Corte de podcast (R$)', v: P.corte, tipo: 'number'},
    {k: 'preco_captacao', t: 'Captação in loco (R$)', v: P.captacao, tipo: 'number'}],
    async (v) => {
      const precos = {video: num(v.preco_video), anuncio: num(v.preco_anuncio), corte: num(v.preco_corte), captacao: num(v.preco_captacao)};
      await salvarCliVideo(cliVideos, {precos_video: precos});
      toast('Preços salvos. Valem para os vídeos deste cliente que você ainda não ajustou.'); rotear();
    });
}

async function salvarCliVideo(nome, campos) {
  if (campos.precos_video) { // valor é dado de gestão: tabela própria, que a equipe não lê
    if (!DEMO) {
      const {error} = await sb.from('precos_cliente').upsert({cliente: nome, precos_video: campos.precos_video, atualizado_em: new Date().toISOString()}, {onConflict: 'cliente'});
      if (error) throw new Error(/relation|does not exist/.test(error.message) ? 'Falta rodar o SQL 015 no Supabase.' : error.message);
    }
    (estado.g.precos ||= {})[nome] = campos.precos_video;
    campos = Object.fromEntries(Object.entries(campos).filter(([k]) => k !== 'precos_video'));
    if (!Object.keys(campos).length) return;
  }
  const c = estado.clientes.find((x) => x.nome === nome);
  if (!DEMO) {
    const {error} = c ? await sb.from('clientes').update(campos).eq('nome', nome) : await sb.from('clientes').insert({nome, nome_exibicao: nome, ...campos});
    if (error) throw new Error(/column/.test(error.message) ? 'Falta rodar o SQL 012 no Supabase.' : error.message);
  }
  if (c) Object.assign(c, campos); else estado.clientes.push({nome, nome_exibicao: nome, ...campos});
}
// Marcar um cliente como avulso/freela que paga por vídeo (ou tirar)
function clienteVideoModal() {
  const vistos = estado.cp.filter((c) => c.area === 'Edição de vídeo' && L.ehCliente(c.cliente)).map((c) => c.cliente);
  const nomes = [...new Set([...estado.clientes.map((c) => c.nome), ...vistos])].filter((n) => !porVideo().includes(n)).sort();
  modalForm('Cliente que paga por vídeo', [
    {k: 'nome', t: 'Cliente (como aparece no card do Trello)', v: '', opcoes: [['', '—'], ...nomes.map((n) => [n, nomeCliente(n)])]},
    {k: 'novo', t: 'Ou digite um cliente novo', v: '', ph: 'ex.: CLINICA X'},
    {k: 'desde', t: 'Controlar a partir de (vídeos antes disso já foram cobrados)', v: estado.hoje.slice(0, 8) + '01', tipo: 'date'}],
    async (v) => {
      const nome = (v.novo || v.nome || '').trim().toUpperCase();
      if (!nome) throw new Error('Escolha ou digite o cliente.');
      await salvarCliVideo(nome, {por_video: true, por_video_desde: v.desde || estado.hoje});
      cliVideos = nome; toast(`${nomeCliente(nome)} agora entra nas notas por vídeo.`); rotear();
    });
}

function telaVideos() {
  const vidCards = estado.cp.filter((c) => c.area === 'Edição de vídeo' && L.ehCliente(c.cliente));
  const PV = porVideo();
  const clientesVid = [...new Set([...PV, ...vidCards.map((c) => c.cliente)])].sort();
  const abas = h('div', {class: 'vistas'}, [['nota', 'Notas por vídeo'], ['andamento', 'Andamento por cliente']].map(([v, t]) =>
    h('button', {class: v === vistaVid ? 'on' : null, onclick: () => { vistaVid = v; rotear(); }}, h('span', {}, t))));
  const acoes = [botaoOlho(), h('button', {class: 'btn sec', onclick: sincronizarAgora}, '↻ Atualizar do Trello')];

  if (vistaVid === 'andamento') {
    const abertos = vidCards.filter((c) => c.aberto);
    const mes = estado.hoje.slice(0, 7);
    const porCli = {};
    for (const c of vidCards) if (c.aberto || (c.data_post || '').slice(0, 7) === mes) (porCli[c.cliente] ||= []).push(c);
    const cor = {'Na fila': 'cinza', 'Em produção': '', 'Ajustes': 'warn', 'Aprovação interna': '', 'Aguardando cliente': 'warn', 'Aprovado, falta postar': 'ok', 'Agendado': 'ok', 'Postado': 'ok'};
    return casca('Vídeos', 'Em que pé está cada vídeo, cliente por cliente', [abas, ...acoes],
      h('div', {class: 'grid g4'},
        kpiX('Vídeos em andamento', abertos.length, {nota: `${new Set(abertos.map((c) => c.cliente)).size} clientes`, cor: 'var(--azul)'}),
        kpiX('Em edição ou ajuste', abertos.filter((c) => ['Na fila', 'Em produção', 'Ajustes'].includes(c.etapa)).length, {nota: 'com o editor', cor: 'var(--roxo)'}),
        kpiX('Esperando aprovação', abertos.filter((c) => ['Aprovação interna', 'Aguardando cliente'].includes(c.etapa)).length, {nota: 'sua revisão ou do cliente', cor: 'var(--warn)'}),
        kpiX('Fora do prazo', abertos.filter((c) => c.fora_prazo).length, {nota: 'parados além do prazo da etapa', cor: abertos.some((c) => c.fora_prazo) ? 'var(--bad)' : 'var(--ok)'})),
      Object.keys(porCli).length ? Object.entries(porCli).sort((a, b) => b[1].filter((c) => c.aberto).length - a[1].filter((c) => c.aberto).length).map(([cl, cs]) => {
        const conta = ETAPAS_VID.map((e) => [e, cs.filter((c) => c.etapa === e).length]).filter(([, n]) => n);
        return h('div', {class: 'card sec'},
          h('div', {class: 'vid-cli-cab'}, h('h2', {}, nomeCliente(cl)), PV.includes(cl) ? h('span', {class: 'tag'}, 'cobra por vídeo') : null,
            h('div', {class: 'vid-etapas'}, conta.map(([e, n]) => h('span', {class: 'tag ' + cor[e]}, `${e === 'Postado' ? 'Postados no mês' : e}: ${n}`)))),
          h('div', {class: 'tabela-lista'}, h('table', {}, h('thead', {}, h('tr', {}, ['Data', 'Vídeo', 'Etapa', 'Há quanto tempo', ''].map((t) => h('th', {}, t)))),
            h('tbody', {}, cs.sort((a, b) => ETAPAS_VID.indexOf(a.etapa) - ETAPAS_VID.indexOf(b.etapa) || (a.data_post || '').localeCompare(b.data_post || '')).map((c) =>
              h('tr', {}, h('td', {class: 'num'}, c.data_post ? L.fmtData(c.data_post) : '—'), h('td', {class: 'quebra'}, L.tituloPeca ? L.tituloPeca(c) : c.card),
                h('td', {}, h('span', {class: 'tag ' + cor[c.etapa]}, c.etapa)),
                h('td', {class: c.fora_prazo ? 'bad' : 'muted'}, c.aberto ? `${c.dias_na_etapa || 0}d nesta etapa${c.fora_prazo ? ' · atrasado' : ''}` : '—'),
                h('td', {}, c.link ? h('a', {href: c.link, target: '_blank', rel: 'noopener', title: 'Abrir no Trello'}, ic('external-link', 14)) : null)))))));
      }) : h('div', {class: 'card sec'}, h('p', {class: 'muted'}, 'Nenhum vídeo em andamento no quadro do editor.')));
  }

  // Nota do cliente que paga por vídeo
  if (!PV.includes(cliVideos)) cliVideos = PV[0] || null;
  if (!cliVideos) return casca('Vídeos', 'Notas de quem paga por vídeo e o andamento de cada um', [abas, ...acoes],
    h('div', {class: 'card sec'}, h('h2', {}, 'Nenhum cliente cobrado por vídeo'), h('p', {class: 'muted'}, 'Marque os clientes avulsos ou freela que pagam por vídeo entregue.'),
      h('button', {class: 'btn', onclick: clienteVideoModal}, ic('plus', 14), 'Cliente por vídeo')));
  const linhas = linhasNota(cliVideos);
  const abertas = linhas.filter((l) => !l.nota);
  const prontas = abertas.filter((l) => l.avulso || PRONTO.has(l.etapa)), andando = abertas.filter((l) => !l.avulso && !PRONTO.has(l.etapa));
  const soma = (ls) => ls.reduce((s, l) => s + l.total, 0);
  const notas = {};
  for (const l of linhas) if (l.nota && l.nota !== 'anterior') (notas[l.nota] ||= []).push(l);
  const linhaTab = (l, comEtapa = true) => h('tr', {class: 'clica', onclick: () => editarItensVideo(l)},
    h('td', {class: 'num'}, l.data ? L.fmtData(l.data) : '—'),
    h('td', {class: 'quebra'}, l.nome, l.obs ? h('small', {class: 'muted', style: {display: 'block'}}, l.obs) : null),
    h('td', {}, resumoItens(l.itens), l.sugerido ? h('small', {class: 'muted', style: {display: 'block'}}, 'pelo nome do card') : null),
    comEtapa ? h('td', {}, l.avulso ? h('span', {class: 'tag cinza'}, 'avulso') : h('span', {class: 'tag ' + (PRONTO.has(l.etapa) ? 'ok' : l.etapa === 'Aguardando cliente' ? 'warn' : '')}, l.etapa)) : null,
    h('td', {class: 'r num'}, brl(l.total)), h('td', {}, ic('pencil', 14)));
  const tabela = (ls, comEtapa = true) => h('div', {class: 'tabela-lista'}, h('table', {},
    h('thead', {}, h('tr', {}, ['Data', 'Vídeo', 'O que conta', ...(comEtapa ? ['Etapa'] : []), 'Valor', ''].map((t) => h('th', {class: t === 'Valor' ? 'r' : null}, t)))),
    h('tbody', {}, ls.map((l) => linhaTab(l, comEtapa)))));
  const P = precosVideo();
  return casca('Vídeos', 'Quanto vem na próxima nota de quem paga por vídeo, e o andamento de cada um', [abas, ...acoes],
    h('div', {class: 'vistas-linha'},
      h('select', {onchange: (e) => { cliVideos = e.target.value; rotear(); }}, PV.map((c) => h('option', {value: c, selected: c === cliVideos}, nomeCliente(c)))),
      h('button', {class: 'btn sec', title: 'Marcar outro cliente avulso/freela que paga por vídeo', onclick: clienteVideoModal}, ic('plus', 14), 'Cliente por vídeo'),
      h('span', {class: 'resumo'}, `Vídeo ${brl(P.video)} · anúncio ${brl(P.anuncio)} por formato · corte ${brl(P.corte)} · captação ${brl(P.captacao)}`),
      h('button', {class: 'btn sec', onclick: precosModal}, ic('settings', 14), 'Preços'),
      h('button', {class: 'btn sec', onclick: () => editarItensVideo({id: null, avulso: true, nome: '', itens: [{tipo: 'captacao', qtd: 1, valor: P.captacao}]})}, ic('plus', 14), 'Item avulso'),
      prontas.length ? h('button', {class: 'btn sec', title: 'Relatório só com os itens já prontos, para conferir antes de fechar', onclick: () => relatorioNota(cliVideos, prontas, `Prévia da nota de ${nomeMes(estado.hoje.slice(0, 7)).toLowerCase()}`)}, ic('file-text', 14), 'Relatório (prévia)') : null,
      abertas.length ? h('button', {class: 'btn', onclick: () => fecharNota(abertas)}, ic('file-text', 14), 'Fechar nota') : null),
    h('div', {class: 'grid g4'},
      kpiX('Previsão da próxima nota', brl(soma(abertas)), {nota: `${abertas.length} itens · entra em ${nomeMes(somaMes(estado.hoje.slice(0, 7), 1)).toLowerCase()} no Financeiro`, cor: 'var(--roxo)'}),
      kpiX('Já prontos', brl(soma(prontas)), {nota: `${prontas.length} aprovados, postados ou avulsos`, cor: 'var(--ok)'}),
      kpiX('Ainda em andamento', brl(soma(andando)), {nota: `${andando.length} em edição, ajuste ou aprovação`, cor: 'var(--warn)'}),
      kpiX('Última nota', Object.keys(notas).length ? brl(soma(notas[Object.keys(notas).sort().pop()])) : '—', {nota: Object.keys(notas).length ? nomeMes(Object.keys(notas).sort().pop()) : 'nenhuma fechada aqui ainda', cor: 'var(--azul)'})),
    h('div', {class: 'card sec'}, h('h2', {}, 'Próxima nota: o que ainda não foi cobrado'),
      h('div', {class: 'sub'}, 'Cada vídeo do quadro do editor entra sozinho, com o valor pelo nome do card. Clique para ajustar (ex.: um card com 3 anúncios e 2 vídeos). Quando emitir a nota, use "Fechar nota".'),
      abertas.length ? tabela(abertas) : h('p', {class: 'muted'}, 'Nada pendente de cobrança.')),
    Object.keys(notas).sort().reverse().map((m) => h('details', {class: 'card sec'},
      h('summary', {}, h('b', {}, `Nota de ${nomeMes(m)}`), h('span', {class: 'muted'}, ` (recebe em ${nomeMes(notas[m].find((l) => l.recebe_em)?.recebe_em || somaMes(m, 1)).toLowerCase()})`), ' · ', h('span', {class: 'num'}, brl(soma(notas[m]))), h('span', {class: 'muted'}, ` · ${notas[m].length} itens`)),
      tabela(notas[m], false),
      h('button', {class: 'btn', style: {marginTop: '8px', marginRight: '8px'}, onclick: () => relatorioNota(cliVideos, notas[m], `Nota de ${nomeMes(m).toLowerCase()}`)}, ic('file-text', 14), 'Relatório para anexar à nota'),
      h('button', {class: 'btn sec', style: {marginTop: '8px'}, onclick: async (e) => {
        if (!confirm(`Reabrir a nota de ${nomeMes(m)}? Os ${notas[m].length} itens voltam para a previsão da próxima nota.`)) return;
        e.currentTarget.disabled = true;
        try { for (const l of notas[m]) await salvarVideo(l, {nota: null, recebe_em: null}); toast('Nota reaberta.'); rotear(); } catch (err) { toast(err.message); } }}, ic('refresh', 14), 'Reabrir esta nota'))),
    h('p', {class: 'muted f', style: {marginTop: '8px'}}, desdeVideo(cliVideos) ? `Vídeos com data antes de ${L.fmtData(desdeVideo(cliVideos))} já foram cobrados antes deste controle e não aparecem na previsão. ` : '',
      h('button', {class: 'link', onclick: async () => { if (!confirm(`Tirar ${nomeCliente(cliVideos)} das notas por vídeo? Nada do que foi registrado é apagado.`)) return;
        try { await salvarCliVideo(cliVideos, {por_video: false}); cliVideos = null; rotear(); } catch (err) { toast(err.message); } }}, `Tirar ${nomeCliente(cliVideos)} das notas por vídeo`)));
}

// ---------- Histórico: quem mudou o quê no financeiro e na gestão ----------
const NOME_TABELA = {contratos: 'Contrato', fornecedores: 'Fornecedor', alocacao: 'Alocação de horas', despesas_fixas: 'Despesa fixa', parametros: 'Parâmetro', eventos: 'Evento',
  jobs: 'Job avulso', bonus: 'Bônus', clientes: 'Cliente', equipe: 'Equipe'};
const IGNORAR_CAMPOS = new Set(['id', 'criado_em', 'atualizado_em']);
let filtroHist = '';
function telaHistorico() {
  const lista = h('div', {class: 'card'}, h('p', {class: 'muted'}, h('i', {class: 'cata'}), ' Carregando…'));
  const fmtV = (k, v) => v == null || v === '' ? '—' : /valor|custo|receita/.test(k) && !isNaN(+v) ? brl(+v) : typeof v === 'object' ? JSON.stringify(v).slice(0, 80) : String(v).slice(0, 80);
  const rotulo = (r) => { const d = r.depois || r.antes || {}; return d.descricao || d.nome || d.pessoa || d.cliente || d.chave || r.registro || ''; };
  const mudancas = (r) => {
    if (r.acao === 'criou') return Object.entries(r.depois || {}).filter(([k, v]) => !IGNORAR_CAMPOS.has(k) && v != null && v !== '' && v !== 0).slice(0, 5).map(([k, v]) => [k, null, v]);
    if (r.acao === 'apagou') return [];
    return Object.keys(r.depois || {}).filter((k) => !IGNORAR_CAMPOS.has(k) && JSON.stringify(r.antes?.[k]) !== JSON.stringify(r.depois[k])).map((k) => [k, r.antes?.[k], r.depois[k]]);
  };
  const carregar = async () => {
    let rows = [];
    if (DEMO) rows = [{id: 1, tabela: 'jobs', acao: 'criou', quem: 'cilene@mzen.com.br', quando: new Date().toISOString(), depois: {descricao: 'Vídeo institucional', valor: 2400, custo: 500, fechado_por: 'Luana'}},
      {id: 2, tabela: 'contratos', acao: 'alterou', quem: 'cilene@mzen.com.br', quando: new Date(Date.now() - 864e5).toISOString(), antes: {cliente: 'HCX', valor_mes: 1600}, depois: {cliente: 'HCX', valor_mes: 6750}}];
    else { let q = sb.from('historico').select('*').order('quando', {ascending: false}).limit(300); if (filtroHist) q = q.eq('tabela', filtroHist); const r = await q; if (r.error) throw r.error; rows = r.data; }
    lista.replaceChildren(rows.length ? h('div', {class: 'hist'}, rows.map((r) => h('div', {class: 'hist-i'},
      h('div', {class: 'hist-q'}, avatar(String(r.quem || 'sistema').split('@')[0]), h('div', {},
        h('div', {}, h('b', {}, String(r.quem || 'sistema').split('@')[0]), ` ${r.acao} `, h('span', {class: 'tag cinza'}, NOME_TABELA[r.tabela] || r.tabela), ' ', h('b', {}, rotulo(r))),
        h('div', {class: 'muted f num'}, new Date(r.quando).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'})))),
      mudancas(r).length ? h('div', {class: 'hist-m'}, mudancas(r).map(([k, a, d]) => h('div', {}, h('span', {class: 'muted'}, k.replace(/_/g, ' ') + ': '),
        a !== null && r.acao === 'alterou' ? [h('s', {class: 'muted'}, fmtV(k, a)), ' → '] : null, h('span', {}, fmtV(k, d))))) : null))) : h('p', {class: 'muted'}, 'Nenhuma alteração registrada ainda. A partir de agora, toda mudança no financeiro aparece aqui.'));
    marcarValores(lista);
  };
  carregar().catch((e) => lista.replaceChildren(h('p', {class: 'bad'}, 'Não consegui carregar: ' + e.message)));
  return casca('Histórico', 'Quem mudou o quê no financeiro e na gestão, e quando', [botaoOlho(),
      h('select', {onchange: (e) => { filtroHist = e.target.value; rotear(); }}, h('option', {value: ''}, 'Tudo'), Object.entries(NOME_TABELA).map(([k, t]) => h('option', {value: k, selected: k === filtroHist}, t)))],
    lista);
}

function telaCarteira() {
  const rent = calcRent();
  const ret = L.retencao({...estado.g, cards: estado.cp, posts: estado.posts, hoje: estado.hoje, rent, inicios: inicios()});
  const rec = rent.resumo.receita;
  const emRisco = ret.filter((r) => r.nivel === 'Risco');
  const valorRisco = emRisco.reduce((a, r) => a + r.valor, 0);
  const maior = rent.resumo.maior;
  const renov = estado.g.contratos.filter((c) => c.renovacao && L.difDias(c.renovacao, estado.hoje) >= 0 && L.difDias(c.renovacao, estado.hoje) <= 60);
  const registrar = (cli) => modalForm(`Registrar contato · ${nomeCliente(cli)}`, [
    {k: 'tipo', t: 'Tipo', v: 'reunião', opcoes: ['reunião', 'ligação', 'relatório', 'proposta', 'elogio', 'reclamação'].map((x) => [x, x])},
    {k: 'data', t: 'Data', tipo: 'date', v: estado.hoje}, {k: 'nota', t: 'O que foi falado', tipo: 'area'}],
    async (v) => { await salvar('reunioes', [{cliente: cli, tipo: v.tipo, data: v.data, nota: v.nota || null}]); await recarregar('Contato registrado.'); });
  const editar = (cli) => {
    const c = estado.g.contratos.find((x) => x.cliente === cli) || {cliente: cli};
    modalForm(`Contrato · ${nomeCliente(cli)}`, [
      {k: 'valor_mes', t: 'Valor por mês (R$)', tipo: 'number', v: c.valor_mes},
      {k: 'status', t: 'Situação', v: c.status || 'ativo', opcoes: [['ativo', 'Ativo'], ['aviso', 'Em aviso / renegociando'], ['cancelando', 'Avisou que vai sair'], ['encerrado', 'Encerrado']]},
      {k: 'risco_manual', t: 'Sua percepção de risco', v: c.risco_manual || '', opcoes: [['', '—'], ['baixo', 'Baixo'], ['medio', 'Médio'], ['alto', 'Alto']]},
      {k: 'renovacao', t: 'Renovação / fim do contrato', tipo: 'date', v: c.renovacao || ''},
      {k: 'dia_recebe', t: 'Dia que recebe', tipo: 'number', v: c.dia_recebe}, {k: 'custo_extra', t: 'Ferramentas só desse cliente (R$/mês)', tipo: 'number', v: c.custo_extra},
      {k: 'escopo', t: 'Escopo', tipo: 'area', v: c.escopo}, {k: 'observacoes', t: 'Observações', tipo: 'area', v: c.observacoes}],
      async (v) => { await salvar('contratos', [{cliente: cli, valor_mes: num(v.valor_mes) || 0, status: v.status, risco_manual: v.risco_manual || null, renovacao: v.renovacao || null,
        dia_recebe: num(v.dia_recebe), custo_extra: num(v.custo_extra) || 0, escopo: v.escopo || null, observacoes: v.observacoes || null, atualizado_em: new Date().toISOString()}], 'cliente'); await recarregar('Contrato salvo.'); });
  };
  const semContrato = [...new Set(estado.cp.filter((c) => L.ehCliente(c.cliente) && c.aberto).map((c) => c.cliente))].filter((n) => !estado.g.contratos.some((c) => c.cliente === n));
  return casca('Carteira e retenção', 'Quem pode sair, por quê, e o que fazer antes', [botaoOlho(), h('a', {class: 'btn sec', href: '#/rentabilidade'}, 'Ver rentabilidade')],
    h('div', {class: 'grid g4'},
      kpi('Receita recorrente', brl(rec), `${estado.g.contratos.filter((c) => c.status !== 'encerrado').length} contratos ativos`, 'var(--grad)'),
      kpi('Receita em risco', brl(valorRisco), `${emRisco.length} ${emRisco.length === 1 ? 'cliente' : 'clientes'} com risco alto`, 'var(--bad)', valorRisco ? 'bad' : ''),
      kpi('Dependência do maior', maior ? Math.round(100 * maior.receita / rec) + '%' : '—', maior ? `${nomeCliente(maior.cliente)} · acima de 25% é perigoso` : '', 'var(--warn)', maior && maior.receita / rec > 0.25 ? 'warn' : ''),
      kpi('Lucro do mês', brl(rent.resumo.lucroCaixa), `${pct(rent.resumo.lucroPct)} da receita, antes da sua retirada`, 'var(--ok)', rent.resumo.lucroCaixa < 0 ? 'bad' : '')),
    h('div', {class: 'card sec'}, h('h2', {}, 'Termômetro de cada cliente'),
      h('div', {class: 'sub'}, 'O risco sobe quando o cliente fica sem relatório, sem conversa, sem entrega no mês, com atrasos nossos, ou quando você marca risco. Clique em "Registrar contato" depois de cada reunião ou ligação.'),
      h('div', {class: 'termometro'}, ret.map((r, i) => h('div', {class: 'termo', style: {'--c': corRisco[r.nivel], animationDelay: i * 40 + 'ms'}},
        h('div', {class: 'cab'}, h('div', {}, h('b', {}, nomeCliente(r.cliente)), h('div', {class: 'muted f'}, `${brl(r.valor)}/mês · margem ${r.margemPct == null ? '—' : r.margemPct + '%'}`)),
          h('div', {class: 'gauge', title: 'Risco de perder (0 a 100)'}, h('b', {}, r.risco), h('span', {}, r.nivel))),
        h('div', {class: 'barrinha'}, h('i', {style: {'--w': Math.max(4, r.risco) + '%'}})),
        h('ul', {class: 'motivos'}, r.motivos.slice(0, 4).map((m) => h('li', {}, m))),
        h('div', {class: 'dica'}, '👉 ' + r.acao),
        h('div', {class: 'acoes-mini'}, h('button', {class: 'btn sec', onclick: () => registrar(r.cliente)}, 'Registrar contato'),
          h('button', {class: 'btn sec', onclick: () => editar(r.cliente)}, 'Contrato'), h('a', {class: 'btn sec', href: '#/cliente/' + encodeURIComponent(r.cliente) + '/relatorio'}, 'Relatório')))))),
    blocoConferencia(),
    renov.length ? h('div', {class: 'card sec'}, h('h2', {}, 'Renovações nos próximos 60 dias'), h('ul', {}, renov.map((c) => h('li', {}, `${nomeCliente(c.cliente)} · ${L.fmtData(c.renovacao)} · ${brl(c.valor_mes)}/mês. Mande a proposta de continuidade 30 dias antes.`)))) : null,
    semContrato.length ? h('div', {class: 'card sec'}, h('h2', {}, 'Com trabalho no Trello e sem valor cadastrado'),
      h('div', {class: 'sub'}, 'Esses clientes ocupam a equipe, mas não têm contrato aqui. Se pagam, cadastre o valor; se é cortesia ou evento, você está pagando para trabalhar.'),
      h('div', {class: 'acoes-topo'}, semContrato.map((n) => h('button', {class: 'btn sec', onclick: () => editar(n)}, '+ ' + nomeCliente(n))))) : null,
    h('div', {class: 'card sec'}, h('h2', {}, 'Últimos contatos registrados'),
      estado.g.reunioes.length ? h('div', {class: 'tabela'}, h('table', {}, h('tbody', {}, [...estado.g.reunioes].sort((a, b) => (a.data < b.data ? 1 : -1)).slice(0, 12).map((x) =>
        h('tr', {}, h('td', {class: 'num'}, L.fmtData(x.data)), h('td', {}, h('b', {}, nomeCliente(x.cliente))), h('td', {}, h('span', {class: 'tag'}, x.tipo)), h('td', {}, x.nota || '')))))) : h('p', {class: 'muted'}, 'Nenhum ainda. Registre a próxima reunião ou ligação.')));
}

function telaRentabilidade() {
  const rent = calcRent(); const R = rent.resumo; const g = estado.g;
  const forn = g.fornecedores.filter((f) => f.ativo !== false);
  const est = L.estimarAlocacao(estado.cp, estado.hoje);
  const clientes = rent.linhas.map((l) => l.cliente);
  // grade de rateio
  const grade = {}; for (const f of forn) { grade[f.nome] = {}; for (const c of clientes) { const a = g.alocacao.find((x) => x.fornecedor === f.nome && x.cliente === c); grade[f.nome][c] = a?.pct ?? (rent.origem[f.nome] === 'estimativa' ? est[f.nome]?.[c] ?? '' : ''); } }
  const horas = Object.fromEntries(clientes.map((c) => [c, g.alocacao.find((x) => x.fornecedor === 'Cilene' && x.cliente === c)?.horas ?? '']));
  const salvarRateio = async () => {
    const linhas = [];
    for (const f of forn) for (const c of clientes) { const v = num(grade[f.nome][c]); if (v != null && v !== 0) linhas.push({cliente: c, fornecedor: f.nome, pct: v, horas: null}); }
    for (const c of clientes) { const v = num(horas[c]); if (v != null && v !== 0) linhas.push({cliente: c, fornecedor: 'Cilene', pct: null, horas: v}); }
    if (DEMO) return toast('Modo demonstração: nada foi salvo.');
    await sb.from('alocacao').delete().neq('cliente', '');
    if (linhas.length) await salvar('alocacao', linhas, 'cliente,fornecedor');
    await recarregar('Rateio salvo.');
  };
  const somaF = (f) => clientes.reduce((a, c) => a + (num(grade[f][c]) || 0), 0);
  const editarParam = () => modalForm('Parâmetros', [
    {k: 'aliquota_simples', t: 'Alíquota efetiva do Simples (%)', tipo: 'number', v: g.parametros.aliquota_simples},
    {k: 'valor_hora_cilene', t: 'Valor da sua hora (R$)', tipo: 'number', v: g.parametros.valor_hora_cilene},
    {k: 'parcela_tributaria', t: 'Parcela do parcelamento tributário (R$/mês)', tipo: 'number', v: g.parametros.parcela_tributaria}],
    async (v) => { await salvar('parametros', Object.entries(v).map(([chave, x]) => ({chave, valor: num(x)})), 'chave'); await recarregar('Parâmetros salvos.'); });
  const editarForn = (f) => modalForm(f ? `Fornecedor · ${f.nome}` : 'Novo fornecedor', [
    {k: 'nome', t: 'Nome', v: f?.nome}, {k: 'funcao', t: 'Função', v: f?.funcao}, {k: 'valor_mes', t: 'Quanto você paga por mês (R$)', tipo: 'number', v: f?.valor_mes},
    {k: 'ativo', t: 'Ativo', v: f?.ativo === false ? 'nao' : 'sim', opcoes: [['sim', 'Sim'], ['nao', 'Não']]}],
    async (v) => { await salvar('fornecedores', [{nome: v.nome.trim(), funcao: v.funcao || null, valor_mes: num(v.valor_mes) || 0, ativo: v.ativo !== 'nao'}], 'nome'); await recarregar('Fornecedor salvo.'); });
  const editarDesp = () => modalForm('Despesas fixas', g.despesas.map((d) => ({k: d.nome, t: d.nome + ' (R$)', tipo: 'number', v: d.valor})).concat([{k: '__novo', t: 'Nova despesa (nome)', ph: 'ex.: Canva'}, {k: '__valor', t: 'Valor da nova (R$)', tipo: 'number'}]),
    async (v) => { const ls = g.despesas.map((d) => ({nome: d.nome, valor: num(v[d.nome]) || 0})); if (v.__novo) ls.push({nome: v.__novo, valor: num(v.__valor) || 0}); await salvar('despesas_fixas', ls, 'nome'); await recarregar('Despesas salvas.'); });
  const semHoras = rent.linhas.filter((l) => l.semHoras).length;
  return casca('Rentabilidade por cliente', 'Quanto cada cliente paga, quanto custa para a Mzen e o que sobra', [botaoOlho(), h('button', {class: 'btn sec', onclick: editarParam}, 'Parâmetros')],
    h('div', {class: 'grid g4'},
      kpi('Receita do mês', brl(R.receita), 'contratos ativos', 'var(--grad)'),
      kpi('Equipe e fornecedores', brl(R.totalForn), `${pct(R.equipePct)} da receita · regra: até 65%`, R.equipePct > 65 ? 'var(--bad)' : 'var(--ok)', R.equipePct > 65 ? 'bad' : ''),
      kpi('Despesas fixas + imposto', brl(R.fixas + R.impostos + R.extras), 'contador, ferramentas, coworking, Simples', 'var(--warn)'),
      kpi('Sobra no mês', brl(R.lucroCaixa), `${pct(R.lucroPct)} · antes da sua retirada`, R.lucroCaixa >= 0 ? 'var(--ok)' : 'var(--bad)', R.lucroCaixa < 0 ? 'bad' : 'ok')),
    semHoras ? h('div', {class: 'aviso-g'}, `⚠️ Falta preencher as suas horas em ${semHoras} ${semHoras === 1 ? 'cliente' : 'clientes'}. Sem isso todo cliente parece lucrativo: a sua hora é o custo que mais pesa em contas como a Feaduaneiros.`) : null,
    h('div', {class: 'card sec'}, h('h2', {}, 'Margem por cliente'), h('div', {class: 'sub'}, 'Verde: 40% ou mais · amarelo: 25 a 40% · vermelho: abaixo de 25% (regra da Mzen: margem mínima de 40%). Já desconta o imposto e a sua hora.'),
      h('div', {class: 'tabela'}, h('table', {}, h('thead', {}, h('tr', {}, ['Cliente', 'Recebe', 'Imposto', 'Equipe', 'Sua hora', 'Extras', 'Margem', ''].map((t, i) => h('th', {class: i && i < 7 ? 'r' : null}, t)))),
        h('tbody', {}, rent.linhas.map((l) => { const sem = L.SEMAFORO(l.pct); return h('tr', {},
          h('td', {}, h('span', {class: 'ponto', style: {background: corSem[sem]}}), h('b', {}, nomeCliente(l.cliente)), !l.contrato ? h('span', {class: 'tag warn'}, 'sem contrato') : l.contrato.status === 'cancelando' ? h('span', {class: 'tag bad'}, 'saindo') : null),
          h('td', {class: 'r num'}, brl(l.receita)), h('td', {class: 'r num muted'}, brl(l.imposto)),
          h('td', {class: 'r num', title: l.equipe.map((e) => `${e.nome}: ${e.pct}% = ${brl(e.valor)}`).join('\n')}, brl(l.custoEquipe)),
          h('td', {class: 'r num ' + (l.semHoras ? 'muted' : '')}, l.horasCilene ? `${brl(l.custoCilene)} (${l.horasCilene}h)` : '—'),
          h('td', {class: 'r num muted'}, l.extra ? brl(l.extra) : '—'),
          h('td', {class: 'r num'}, h('b', {style: {color: corSem[sem]}}, brl(l.margem)), h('div', {class: 'f', style: {color: corSem[sem]}}, l.pct == null ? 'só custo' : l.pct + '%')),
          h('td', {}, h('div', {class: 'mini-barra'}, h('i', {style: {width: Math.max(0, Math.min(100, l.pct ?? 0)) + '%', background: corSem[sem]}}))));
        }))),
      h('div', {class: 'rodape-conta'},
        h('div', {}, 'Margens dos clientes', h('b', {}, brl(rent.linhas.reduce((a, l) => a + l.margemCaixa, 0)))),
        h('div', {}, '(−) Equipe não rateada', h('b', {}, brl(R.naoAlocado))),
        h('div', {}, '(−) Despesas fixas', h('b', {}, brl(R.fixas))),
        h('div', {class: 'total'}, '= Sobra real da Mzen', h('b', {class: R.lucroCaixa < 0 ? 'bad' : 'ok'}, brl(R.lucroCaixa)))))),
    h('div', {class: 'card sec'}, h('h2', {}, 'Quanto do tempo de cada um vai para cada cliente'),
      h('div', {class: 'sub'}, 'Em % do mês de cada pessoa (cada coluna deve somar 100%). Onde estiver escrito "estimativa", calculei pelos cards do Trello dos últimos 30 dias: ajuste e salve. As suas horas são por mês.'),
      h('div', {class: 'tabela'}, h('table', {class: 'rateio'}, h('thead', {}, h('tr', {}, h('th', {}, 'Cliente'), forn.map((f) => h('th', {class: 'r'}, f.nome, h('div', {class: 'f muted'}, `${brl(f.valor_mes)} · ${rent.origem[f.nome]}`))), h('th', {class: 'r'}, 'Cilene (horas)'))),
        h('tbody', {}, clientes.map((c) => h('tr', {}, h('td', {}, nomeCliente(c)),
          forn.map((f) => h('td', {class: 'r'}, h('input', {type: 'number', min: 0, max: 100, step: '0.5', value: grade[f.nome][c], style: {width: '78px'}, oninput: (e) => { grade[f.nome][c] = e.target.value; }}))),
          h('td', {class: 'r'}, h('input', {type: 'number', min: 0, value: horas[c], style: {width: '78px'}, oninput: (e) => (horas[c] = e.target.value)}))))),
        h('tfoot', {}, h('tr', {}, h('td', {}, h('b', {}, 'Total')), forn.map((f) => { const sum = Math.round(somaF(f.nome)); return h('td', {class: 'r num ' + (sum && Math.abs(sum - 100) > 2 ? 'warn' : '')}, sum ? sum + '%' : '—'); }), h('td', {class: 'r num'}, R.horasCilene + 'h'))))),
      h('div', {style: {marginTop: '10px', display: 'flex', gap: '8px'}}, h('button', {class: 'btn', onclick: salvarRateio}, 'Salvar rateio'))),
    h('div', {class: 'grid g2 sec'},
      h('div', {class: 'card'}, h('h2', {}, 'Equipe e fornecedores fixos'), h('ul', {class: 'lista-g'}, forn.map((f) => h('li', {}, h('span', {}, h('b', {}, f.nome), ' · ', f.funcao || ''), h('span', {}, brl(f.valor_mes), ' ', h('button', {class: 'link', onclick: () => editarForn(f)}, 'editar'))))),
        h('button', {class: 'btn sec', onclick: () => editarForn(null)}, '+ Fornecedor')),
      h('div', {class: 'card'}, h('h2', {}, 'Despesas fixas'), h('ul', {class: 'lista-g'}, g.despesas.map((d) => h('li', {}, h('span', {}, d.nome), h('span', {}, brl(d.valor)))),
        h('li', {}, h('span', {}, 'Imposto (Simples ' + (g.parametros.aliquota_simples ?? '—') + '%)'), h('span', {}, brl(R.impostos))),
        g.parametros.parcela_tributaria ? h('li', {}, h('span', {}, 'Parcelamento tributário'), h('span', {}, brl(g.parametros.parcela_tributaria))) : h('li', {class: 'muted'}, h('span', {}, 'Parcelamento tributário'), h('span', {}, 'preencher em Parâmetros'))),
        h('button', {class: 'btn sec', onclick: editarDesp}, 'Editar despesas'))));
}

function telaProdutora() {
  const g = estado.g; const aliq = g.parametros.aliquota_simples || 0;
  const evs = [...g.eventos].sort((a, b) => ((a.data || '') < (b.data || '') ? 1 : -1));
  const ano = estado.hoje.slice(0, 4);
  const ativos = evs.filter((e) => e.status !== 'perdido');
  const doAno = ativos.filter((e) => (e.data || '').startsWith(ano) && e.status !== 'proposta');
  const fat = doAno.reduce((a, e) => a + (+e.valor || 0), 0);
  const marg = doAno.reduce((a, e) => a + L.contaEvento(e, aliq).margem, 0);
  const receber = ativos.filter((e) => e.status === 'realizado').reduce((a, e) => a + (+e.valor || 0), 0);
  const pipe = ativos.filter((e) => e.status === 'proposta').reduce((a, e) => a + (+e.valor || 0), 0);
  const STATUS = [['proposta', 'Proposta enviada'], ['fechado', 'Fechado'], ['realizado', 'Realizado (a receber)'], ['pago', 'Pago'], ['perdido', 'Perdido']];
  const corSt = {proposta: 'cinza', fechado: '', realizado: 'warn', pago: 'ok', perdido: 'bad'};
  const editar = (ev) => {
    const e = ev ? JSON.parse(JSON.stringify(ev)) : {nome: '', cliente: '', data: '', local: '', produto: 'Pontual Essencial', valor: 3800, status: 'proposta', sinal_pago: false, custos: [], observacoes: ''};
    const linhasCusto = h('div', {class: 'custos'});
    const resumo = h('div', {class: 'resumo-ev'});
    const atualiza = () => {
      const c = L.contaEvento(e, aliq); const sem = L.SEMAFORO(c.pct);
      resumo.replaceChildren(h('span', {}, 'Custo ', h('b', {}, brl(c.custo))), h('span', {}, 'Imposto ', h('b', {}, brl(c.imposto))),
        h('span', {}, 'Margem ', h('b', {style: {color: corSem[sem]}}, `${brl(c.margem)} (${c.pct ?? '—'}%)`)), c.pct != null && c.pct < 40 ? h('span', {class: 'bad'}, 'abaixo da margem mínima de 40%') : null);
    };
    const desenha = () => { linhasCusto.replaceChildren(...e.custos.map((c, i) => h('div', {class: 'linha-custo'},
      h('input', {value: c.item, placeholder: 'Item', oninput: (x) => { c.item = x.target.value; }}),
      h('input', {type: 'number', value: c.qtd ?? 1, min: 1, style: {width: '64px'}, title: 'diárias / quantidade', oninput: (x) => { c.qtd = num(x.target.value); atualiza(); }}),
      h('input', {type: 'number', value: c.valor, style: {width: '100px'}, title: 'valor unitário', oninput: (x) => { c.valor = num(x.target.value); atualiza(); }}),
      h('button', {class: 'link bad', onclick: () => { e.custos.splice(i, 1); desenha(); }}, '✕')))); atualiza(); };
    const campo = (k, t, attrs = {}) => h('label', {}, h('span', {}, t), h('input', {value: e[k] ?? '', ...attrs, oninput: (x) => { e[k] = attrs.type === 'number' ? num(x.target.value) : x.target.value; atualiza(); }}));
    const selProd = h('select', {onchange: (x) => { e.produto = x.target.value; const p = L.PRODUTOS.find(([n]) => n === e.produto); if (p && p[1]) { e.valor = p[1]; valorInput.value = p[1]; } atualiza(); }}, L.PRODUTOS.map(([n, v]) => h('option', {value: n, selected: n === e.produto}, v ? `${n} · ${brl(v)}` : n)));
    const valorInput = h('input', {type: 'number', value: e.valor, oninput: (x) => { e.valor = num(x.target.value); atualiza(); }});
    const m = h('div', {class: 'modal', onclick: (x) => x.target === m && m.remove()}, h('div', {class: 'caixa', style: {maxWidth: '620px'}},
      h('h2', {}, ev ? 'Editar evento' : 'Novo evento'),
      h('div', {class: 'form duas'}, campo('nome', 'Evento'), campo('cliente', 'Cliente / contratante'), campo('data', 'Data', {type: 'date'}), campo('local', 'Local'),
        h('label', {}, h('span', {}, 'Pacote'), selProd), h('label', {}, h('span', {}, 'Valor cobrado (R$)'), valorInput),
        h('label', {}, h('span', {}, 'Situação'), h('select', {onchange: (x) => { e.status = x.target.value; }}, STATUS.map(([v, t]) => h('option', {value: v, selected: v === e.status}, t)))),
        h('label', {class: 'check'}, h('input', {type: 'checkbox', checked: !!e.sinal_pago, onchange: (x) => { e.sinal_pago = x.target.checked; }}), h('span', {}, '50% de sinal recebido'))),
      h('h3', {style: {margin: '14px 0 6px'}}, 'Custos (diárias e fornecedores)'),
      h('div', {class: 'acoes-topo', style: {marginBottom: '8px'}}, L.DIARIAS.map(([n, v]) => h('button', {class: 'btn sec', onclick: () => { e.custos.push({item: n, qtd: 1, valor: v}); desenha(); }}, `+ ${n} ${brl(v)}`)),
        h('button', {class: 'btn sec', onclick: () => { e.custos.push({item: '', qtd: 1, valor: 0}); desenha(); }}, '+ Outro')),
      linhasCusto, resumo,
      h('label', {style: {display: 'block', marginTop: '10px'}}, h('span', {class: 'muted f'}, 'Observações'), h('textarea', {rows: 2, oninput: (x) => { e.observacoes = x.target.value; }}, e.observacoes || '')),
      h('div', {style: {display: 'flex', gap: '8px', justifyContent: 'space-between', marginTop: '12px'}},
        ev ? h('button', {class: 'btn warn', onclick: async () => { if (DEMO) return toast('Modo demonstração.'); await sb.from('eventos').update({status: 'perdido'}).eq('id', ev.id); m.remove(); await recarregar('Marcado como perdido.'); }}, 'Marcar como perdido') : h('span'),
        h('div', {style: {display: 'flex', gap: '8px'}}, h('button', {class: 'btn sec', onclick: () => m.remove()}, 'Cancelar'),
          h('button', {class: 'btn', onclick: async () => {
            if (!e.nome) return toast('Dê um nome ao evento.');
            const linha = {nome: e.nome, cliente: e.cliente || null, data: e.data || null, local: e.local || null, produto: e.produto, valor: +e.valor || 0, status: e.status, sinal_pago: !!e.sinal_pago,
              custos: e.custos.filter((c) => c.item || c.valor), observacoes: e.observacoes || null};
            try {
              if (DEMO) { toast('Modo demonstração: nada foi salvo.'); return m.remove(); }
              const r = ev ? await sb.from('eventos').update(linha).eq('id', ev.id) : await sb.from('eventos').insert(linha);
              if (r.error) throw r.error; m.remove(); await recarregar('Evento salvo.');
            } catch (err) { toast(err.message); }
          }}, 'Salvar')))));
    document.body.append(m); desenha();
  };
  return casca('Produtora · eventos', 'Coberturas da Mzen Films: quanto entrou, quanto custou e o que sobrou', [botaoOlho(), h('button', {class: 'btn', onclick: () => editar(null)}, '+ Novo evento')],
    h('div', {class: 'grid g4'},
      kpi(`Faturado em ${ano}`, brl(fat), `${doAno.length} eventos fechados ou feitos`, 'var(--grad)'),
      kpi('Margem dos eventos', brl(marg), fat ? `${Math.round(100 * marg / fat)}% · regra: mínimo 40%` : '—', 'var(--ok)', fat && marg / fat < 0.4 ? 'warn' : 'ok'),
      kpi('A receber', brl(receber), 'eventos realizados ainda não pagos', 'var(--warn)', receber ? 'warn' : ''),
      kpi('Propostas na rua', brl(pipe), `${ativos.filter((e) => e.status === 'proposta').length} propostas`, 'var(--azul)')),
    h('div', {class: 'card sec'}, h('h2', {}, 'Eventos'), h('div', {class: 'sub'}, 'Regras: 50% de sinal sempre, e todo evento entregue sai com proposta de continuidade (plano anual) antes da entrega final.'),
      evs.length ? h('div', {class: 'tabela'}, h('table', {}, h('thead', {}, h('tr', {}, ['Data', 'Evento', 'Cliente', 'Pacote', 'Situação', 'Cobrado', 'Custo', 'Margem', ''].map((t, i) => h('th', {class: i >= 5 && i <= 7 ? 'r' : null}, t)))),
        h('tbody', {}, evs.map((e) => { const c = L.contaEvento(e, aliq); const sem = L.SEMAFORO(c.pct); return h('tr', {class: 'clica', onclick: () => editar(e)},
          h('td', {class: 'num'}, e.data ? L.fmtData(e.data) + '/' + e.data.slice(2, 4) : '—'), h('td', {}, h('b', {}, e.nome), e.local ? h('div', {class: 'muted f'}, e.local) : null),
          h('td', {}, e.cliente ? nomeCliente(e.cliente) : '—'), h('td', {class: 'f'}, e.produto || ''),
          h('td', {}, h('span', {class: 'tag ' + corSt[e.status]}, (STATUS.find(([v]) => v === e.status) || [, e.status])[1]), e.status === 'fechado' && !e.sinal_pago ? h('span', {class: 'tag bad'}, 'sem sinal') : null),
          h('td', {class: 'r num'}, brl(e.valor)), h('td', {class: 'r num muted'}, brl(c.custo)),
          h('td', {class: 'r num'}, h('b', {style: {color: corSem[sem]}}, brl(c.margem)), h('div', {class: 'f', style: {color: corSem[sem]}}, c.pct == null ? '' : c.pct + '%')),
          h('td', {}, e.status === 'realizado' ? h('span', {class: 'tag warn'}, 'cobrar') : ''));
        })))) : h('p', {class: 'muted'}, 'Nenhum evento ainda. Clique em "+ Novo evento".')),
    h('div', {class: 'card sec'}, h('h2', {}, 'Tabela de preços (referência)'), h('div', {class: 'grid g3'}, L.PRODUTOS.filter(([, v]) => v).map(([n, v]) => h('div', {class: 'preco'}, h('b', {}, n), h('span', {}, brl(v))))),
      h('p', {class: 'muted f', style: {marginTop: '8px'}}, 'Diárias: ' + L.DIARIAS.map(([n, v]) => `${n} ${brl(v)}`).join(' · '))));
}

// ---------- olhinho: esconde os valores em R$ até você clicar ----------
const verValores = () => sessionStorage.getItem('verValores') === '1';
function marcarValores(raiz) {
  const re = /-?R\$\s?-?[\d.,]+(?:\/m[eê]s)?/g;
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT); const nos = [];
  while (w.nextNode()) if (re.test(w.currentNode.nodeValue)) nos.push(w.currentNode), (re.lastIndex = 0);
  for (const n of nos) {
    const frag = document.createDocumentFragment(); let ult = 0; const t = n.nodeValue; re.lastIndex = 0; let m;
    while ((m = re.exec(t))) { frag.append(t.slice(ult, m.index), h('span', {class: 'din'}, m[0])); ult = m.index + m[0].length; }
    frag.append(t.slice(ult)); n.replaceWith(frag);
  }
  raiz.querySelectorAll('[title*="R$"]').forEach((el) => { el.dataset.t = el.title; if (!verValores()) el.removeAttribute('title'); });
}
function botaoOlho() {
  return h('button', {class: 'btn sec olho', title: 'Mostrar ou esconder os valores', onclick: () => {
    sessionStorage.setItem('verValores', verValores() ? '0' : '1'); document.body.classList.toggle('ver-valores', verValores()); rotear();
  }}, ic(verValores() ? 'eye-off' : 'eye'), verValores() ? 'Esconder valores' : 'Mostrar valores');
}

async function sincronizarAgora(e) {
  e = {target: e.currentTarget || e.target};
  e.target.disabled = true; e.target.replaceChildren(h('i', {class: 'cata'}), ' Lendo o Trello…');
  try { const j = await chamarApi('/api/sync'); toast(`Atualizado: ${j.cards} cards.`); await carregarDados(); rotear(); }
  catch (err) { toast(err.message); e.target.disabled = false; e.target.textContent = 'Atualizar do Trello'; }
}

// ---------------- rotas e login ----------------
function rotear() {
  const r = decodeURIComponent(location.hash || '#/');
  let tela;
  if (r.startsWith('#/cliente/')) {
    const resto = r.slice(10); const m = /\/(pecas|relatorio)$/.exec(resto);
    const nome = m ? resto.slice(0, m.index) : resto;
    tela = m?.[1] === 'relatorio' ? telaCliente(nome) : m?.[1] === 'pecas' ? telaClientePecas(nome) : telaClienteVisao(nome);
  }
  else if (r.startsWith('#/calendario/')) tela = telaCalendario(r.slice(13));
  else if (r === '#/' && souLuana() && !sessionStorage.getItem('viuGeral')) { sessionStorage.setItem('viuGeral', '1'); location.replace('#/luana'); return; }
  else if (r === '#/' && souRafael() && !sessionStorage.getItem('viuGeral')) { sessionStorage.setItem('viuGeral', '1'); location.replace('#/rafael'); return; }
  else if (MENU_GESTAO.some(([x]) => x === r) && !souGestao()) tela = telaGeral();
  else if (r.startsWith('#/producao/')) { quadroProd = r.slice(11); tela = telaProducao(); }
  else tela = ({'#/briefing': telaBriefing, '#/producao': telaProducao, '#/postagens': telaPostagens, '#/linha': telaLinha, '#/conciliacao': telaConciliacao, '#/diario': telaDiario, '#/videos': telaVideos, '#/financeiro': telaFinanceiro, '#/saude': telaSaude, '#/caixa': telaCaixa, '#/receber': () => telaContas('entra'), '#/pagar': () => telaContas('sai'), '#/contabil': telaContabil, '#/banco': telaBanco, '#/carteira': telaCarteira, '#/rentabilidade': telaRentabilidade, '#/produtora': telaProdutora, '#/historico': telaHistorico, '#/luana': telaLuana, '#/rafael': telaRafael, '#/semana': telaSemana, '#/equipe': telaEquipe, '#/clientes': telaClientes, '#/calendarios': telaCalendarios, '#/envios': telaEnvios, '#/config': telaConfig}[r] || telaGeral)();
  document.body.classList.toggle('ver-valores', verValores());
  if (MENU_GESTAO.some(([x]) => r.startsWith(x)) || (r === '#/' && souGestao())) marcarValores(tela);
  trocarEmojis(tela);
  document.body.replaceChildren(tela);
  window.scrollTo(0, 0);
}

// ---------- Login: lembra quem já entrou neste aparelho e cumprimenta pelo nome ----------
const CORES_PESSOA = ['#7B2BE9', '#3563CF', '#1784A6', '#0F7A4F', '#B4541B', '#B0237E'];
// a cor da pessoa vem da Equipe (roxo, azul ou ciano); sem cor cadastrada, uma cor fixa tirada do e-mail
const corLogin = (p) => { if (cores[p?.cor]) return cores[p.cor]; let n = 0; for (const ch of String(p?.email || '')) n = (n * 31 + ch.charCodeAt(0)) >>> 0; return CORES_PESSOA[n % CORES_PESSOA.length]; };
const perfisLogin = () => { try { const l = JSON.parse(localStorage.getItem('perfisLogin') || '[]'); return Array.isArray(l) ? l.filter((p) => p && p.email) : []; } catch { return []; } };
function lembrarPerfil(eu) {
  if (!eu?.email || DEMO) return;
  const p = {email: eu.email.toLowerCase(), nome: eu.nome && !/@/.test(eu.nome) ? eu.nome : '', cor: eu.cor || ''};
  try { localStorage.setItem('perfisLogin', JSON.stringify([p, ...perfisLogin().filter((x) => x.email !== p.email)].slice(0, 4))); } catch {}
}
const primeiroNome = (p) => (p?.nome || p?.email?.split('@')[0] || '').trim().split(/\s+/)[0].replace(/^./, (c) => c.toUpperCase());
const reduzMovimento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// palco da marca: faixas nas cores da Mzen chegam ao centro e o catavento entra girando
function palcoMarca(cls = '') {
  const faixas = [['#7B2BE9', -150, 0], ['#2DB7E0', -95, .08], ['#4A78E2', -30, .16], ['#F2B233', 25, .24], ['#7B2BE9', 85, .32], ['#2DB7E0', 145, .4]];
  return h('div', {class: 'lg-palco ' + cls, 'aria-hidden': 'true'},
    h('div', {class: 'lg-faixas'}, faixas.map(([c, r, d]) => h('i', {class: 'lg-faixa', style: {'--c': c, '--r': r + 'deg', '--d': d + 's'}}))),
    h('img', {class: 'lg-logo', src: 'assets/icone.png', alt: ''}));
}

function telaLogin(msg) {
  let modo = 'senha';
  // no modo demonstração (index.html?demo&login) a tela mostra pessoas de exemplo e não entra de verdade
  const perfis = DEMO ? [{email: 'cilene@mzen.com.br', nome: 'Cilene Almeida', cor: 'roxo'}, {email: 'rafael@mzen.com.br', nome: 'Rafael', cor: 'azul'}, {email: 'luana@mzen.com.br', nome: 'Luana', cor: 'ciano'}] : perfisLogin();
  const ultimoEmail = (localStorage.getItem('ultimoEmail') || '').toLowerCase();
  let escolhido = perfis.find((p) => p.email === ultimoEmail) || (ultimoEmail && !DEMO ? null : perfis[0]) || null;

  const email = h('input', {type: 'email', id: 'lg-email', placeholder: 'seu e-mail da Mzen', required: true, autocomplete: 'username', value: escolhido?.email || ultimoEmail});
  const rotEmail = h('label', {for: 'lg-email', class: 'lg-rot'}, 'E-mail');
  const senha = h('input', {type: 'password', id: 'lg-senha', placeholder: 'sua senha', autocomplete: 'current-password'});
  const ver = h('button', {type: 'button', class: 'lg-ver', 'aria-label': 'Mostrar a senha', onclick: () => {
    const mostra = senha.type === 'password'; senha.type = mostra ? 'text' : 'password';
    ver.setAttribute('aria-label', mostra ? 'Esconder a senha' : 'Mostrar a senha'); ver.replaceChildren(ic(mostra ? 'eye-off' : 'eye', 18)); senha.focus(); }}, ic('eye', 18));
  const campoSenha = h('div', {class: 'lg-campo'}, h('label', {for: 'lg-senha', class: 'lg-rot'}, 'Senha'), h('div', {class: 'lg-senha'}, senha, ver));
  const info = h('p', {class: 'lg-info', role: 'status'}, msg || '');
  if (msg) info.classList.add('erro');
  const botao = h('button', {class: 'btn lg-entrar'}, 'Entrar');
  const ola = h('div', {class: 'lg-ola'});
  const outros = h('div', {class: 'lg-outros'});
  const campoEmail = h('div', {class: 'lg-campo'}, rotEmail, email);
  // Entrar com a conta Google da Mzen (Supabase Auth, provedor Google)
  const gLogo = h('span', {class: 'lg-g', 'aria-hidden': 'true'});
  gLogo.innerHTML = '<svg viewBox="0 0 48 48" width="18" height="18"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
  const botaoGoogle = h('button', {type: 'button', class: 'btn lg-google', onclick: async () => {
    if (DEMO) { info.textContent = 'Modo demonstração: aqui ninguém entra de verdade.'; return; }
    botaoGoogle.disabled = true; info.classList.remove('erro'); info.textContent = 'Abrindo o Google…';
    const {error} = await sb.auth.signInWithOAuth({provider: 'google', options: {redirectTo: location.origin + location.pathname,
      queryParams: {prompt: 'select_account', ...(escolhido?.email ? {login_hint: escolhido.email} : {hd: 'mzen.com.br'})}}});
    if (error) { botaoGoogle.disabled = false; info.classList.add('erro');
      info.textContent = /not enabled|unsupported provider/i.test(error.message) ? 'O login com Google ainda não foi ligado. Por enquanto, entre com a senha.' : 'Não foi possível abrir o Google: ' + error.message; }
  }}, gLogo, 'Entrar com Google');
  const ouSenha = h('div', {class: 'lg-ou'}, h('span', {}, 'ou com e-mail e senha'));

  const desenhar = () => {
    const cor = escolhido ? corLogin(escolhido) : 'var(--roxo)';
    caixa.style.setProperty('--eu', cor);
    if (escolhido) {
      const nome = primeiroNome(escolhido);
      ola.replaceChildren(
        h('span', {class: 'lg-av', style: {background: cor}}, iniciais(escolhido.nome || nome)),
        h('div', {}, h('span', {class: 'lg-oi'}, 'Que bom te ver de novo,'), h('h1', {}, nome), h('span', {class: 'lg-mail'}, escolhido.email)));
      campoEmail.hidden = true; email.value = escolhido.email;
    } else {
      ola.replaceChildren(h('div', {}, h('span', {class: 'lg-oi'}, 'Mzen Lab'), h('h1', {}, 'Entrar no painel'), h('span', {class: 'lg-mail'}, 'Só a equipe cadastrada entra.')));
      campoEmail.hidden = false;
    }
    const lista = perfis.filter((p) => p !== escolhido);
    outros.replaceChildren(...(lista.length || escolhido ? [
      h('span', {class: 'lg-outros-t'}, escolhido ? 'Não é você?' : 'Quem vai entrar?'),
      h('div', {class: 'lg-chips'},
        lista.map((p) => h('button', {type: 'button', class: 'lg-chip', onclick: () => { escolhido = p; desenhar(); senha.value = ''; senha.focus(); }},
          h('span', {class: 'lg-av mini', style: {background: corLogin(p)}}, iniciais(p.nome || primeiroNome(p))), primeiroNome(p))),
        escolhido ? h('button', {type: 'button', class: 'lg-chip', onclick: () => { escolhido = null; email.value = ''; desenhar(); email.focus(); }}, ic('plus', 14), 'Outra conta') : null)] : []));
  };

  const trocar = h('button', {type: 'button', class: 'link-login', onclick: () => {
    modo = modo === 'senha' ? 'link' : 'senha';
    campoSenha.hidden = modo !== 'senha';
    botao.textContent = modo === 'senha' ? 'Entrar' : 'Receber link de acesso';
    trocar.textContent = modo === 'senha' ? 'Esqueci a senha / ainda não tenho senha' : 'Voltar para entrar com senha';
    info.classList.remove('erro');
    info.textContent = modo === 'senha' ? '' : 'Você recebe um link no e-mail para entrar. Depois, crie ou troque a senha em "Minha senha", no fim do menu.';
  }}, 'Esqueci a senha / ainda não tenho senha');

  const caixa = h('form', {class: 'lg-caixa', onsubmit: async (e) => {
    e.preventDefault();
    if (DEMO) { info.classList.remove('erro'); info.textContent = 'Modo demonstração: aqui ninguém entra de verdade.'; return; }
    botao.disabled = true; info.classList.remove('erro');
    const texto = botao.textContent; botao.replaceChildren(h('i', {class: 'cata'}), modo === 'senha' ? 'Entrando…' : 'Enviando…');
    try { localStorage.setItem('ultimoEmail', email.value.trim().toLowerCase()); } catch {}
    if (modo === 'senha') {
      const {error} = await sb.auth.signInWithPassword({email: email.value.trim(), password: senha.value});
      if (error) { info.classList.add('erro'); info.textContent = /invalid/i.test(error.message) ? 'E-mail ou senha não conferem. Se ainda não criou uma senha, use "Esqueci a senha".' : 'Não foi possível entrar: ' + error.message; caixa.classList.remove('treme'); void caixa.offsetWidth; caixa.classList.add('treme'); }
    } else {
      const {error} = await sb.auth.signInWithOtp({email: email.value.trim(), options: {emailRedirectTo: location.origin + location.pathname}});
      if (error) info.classList.add('erro');
      info.textContent = error ? 'Não foi possível enviar: ' + error.message : 'Pronto! Abra o link que enviamos para ' + email.value + '.';
    }
    botao.disabled = false; botao.textContent = texto;
  }}, ola, botaoGoogle, ouSenha, campoEmail, campoSenha, info, botao, trocar, outros);

  desenhar();
  document.body.replaceChildren(h('main', {class: 'login2'},
    h('section', {class: 'lg-marca'}, palcoMarca(),
      h('div', {class: 'lg-marca-txt'}, h('b', {}, 'Mzen Lab'), h('span', {}, 'Laboratório de ideias'))),
    h('section', {class: 'lg-lado'}, caixa)));
  (escolhido || email.value ? senha : email).focus();
}

// Boas-vindas depois de entrar: uma vez por aba, com o nome e a cor da pessoa
function boasVindas() {
  try { if (sessionStorage.getItem('boasVindas')) return; sessionStorage.setItem('boasVindas', '1'); } catch { return; }
  if (reduzMovimento()) return;
  const nome = primeiroNome({nome: estado.eu?.nome, email: estado.eu?.email}) || 'equipe';
  const hora = new Date().getHours();
  const v = h('div', {class: 'bv', role: 'status', style: {'--eu': corLogin(estado.eu)}, onclick: () => sair()},
    palcoMarca('bv-palco'),
    h('div', {class: 'bv-txt'}, h('span', {}, hora < 12 ? 'Bom dia,' : hora < 18 ? 'Boa tarde,' : 'Boa noite,'), h('b', {}, nome)));
  const sair = () => { v.classList.add('sai'); setTimeout(() => v.remove(), 450); };
  document.body.append(v); setTimeout(sair, 1900);
}

// Criar ou trocar a senha (com a pessoa já conectada)
function minhaSenha() {
  const s1 = h('input', {type: 'password', placeholder: 'nova senha (mínimo 8 caracteres)', autocomplete: 'new-password'});
  const s2 = h('input', {type: 'password', placeholder: 'repita a nova senha', autocomplete: 'new-password'});
  const m = h('div', {class: 'modal', onclick: (e) => e.target === m && m.remove()}, h('form', {class: 'caixa', style: {maxWidth: '420px'}, onsubmit: async (e) => {
    e.preventDefault();
    if (s1.value.length < 8) return toast('A senha precisa ter pelo menos 8 caracteres.');
    if (s1.value !== s2.value) return toast('As duas senhas não estão iguais.');
    if (DEMO) return toast('Modo demonstração.');
    const {error} = await sb.auth.updateUser({password: s1.value});
    if (error) return toast(/different from the old/i.test(error.message) ? 'Essa já é a sua senha atual.' : 'Não foi possível salvar: ' + error.message);
    m.remove(); toast('Senha salva. Da próxima vez, entre com e-mail e senha.');
  }}, h('h2', {}, 'Minha senha'), h('p', {class: 'muted', style: {margin: '4px 0 12px'}}, `Para entrar com ${estado.eu?.email || sessao?.user?.email || 'seu e-mail'} e senha, sem precisar do link.`),
    h('div', {class: 'form'}, s1, s2),
    h('div', {style: {display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '12px'}}, h('button', {type: 'button', class: 'btn sec', onclick: () => m.remove()}, 'Cancelar'), h('button', {class: 'btn'}, 'Salvar senha'))));
  document.body.append(m); s1.focus();
}

async function iniciar() {
  document.body.replaceChildren(h('div', {class: 'carregando'}, h('i', {class: 'cata'}), 'Carregando…'));
  try {
    if (DEMO && new URLSearchParams(location.search).has('login')) return telaLogin();
    if (!DEMO) {
      await carregarSupabase();
      sessao = (await sb.auth.getSession()).data.session;
      sb.auth.onAuthStateChange((_e, s) => { const antes = !!sessao; sessao = s; if (!antes && s) iniciar(); });
      if (!sessao) return telaLogin();
    }
    await carregarDados();
    if (!DEMO && !estado.clientes.length && !estado.cards.length) {
      const quem = sessao?.user?.email || 'Este e-mail';
      await sb.auth.signOut().catch(() => {}); sessao = null;
      return telaLogin(`${quem} ainda não está na equipe. Entre com o e-mail da Mzen ou peça para a Cilene incluir você.`);
    }
    lembrarPerfil(estado.eu);
    window.addEventListener('hashchange', rotear);
    rotear();
    boasVindas();
  } catch (e) {
    document.body.replaceChildren(h('div', {class: 'carregando'}, 'Não foi possível carregar: ' + e.message));
  }
}
iniciar();
