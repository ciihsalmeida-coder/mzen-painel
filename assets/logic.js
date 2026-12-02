// Mzen · regras de negócio usadas pelo app (navegador) e pela sincronização (servidor).
// Funções puras: recebem linhas e devolvem linhas.

export const AREAS = ['Edição de vídeo', 'Design'];
export const ETAPAS = ['Na fila', 'Em produção', 'Ajustes', 'Aprovação interna', 'Aguardando cliente', 'Aprovado, falta postar'];

// Coluna do Trello → etapa do fluxo
export const COLUNAS = {
  'Demandas': 'Na fila', 'OAB': 'Na fila', 'Edição em andamento': 'Em produção',
  'Ajustes': 'Ajustes', 'Ajustes e Alteração': 'Ajustes', 'Aprovação Interna': 'Aprovação interna',
  'Aprovação do Cliente': 'Aguardando cliente', 'Aprovado pelo cliente': 'Aprovado, falta postar',
  'Aprovados': 'Aprovado, falta postar', 'Postados ou Concluídos': 'Postado'
};

// Prazos (dias) e responsáveis de cada etapa
export const FLUXO = [
  {etapa: 'Na fila', dono: 'Débora (design) · Edição (vídeo)', prazoTxt: '1 dia design · 3 dias vídeo'},
  {etapa: 'Em produção', dono: 'Edição', prazoTxt: '3 dias'},
  {etapa: 'Ajustes', dono: 'Débora · Edição', prazoTxt: '1 dia'},
  {etapa: 'Aprovação interna', dono: 'Cilene', prazoTxt: '1 dia'},
  {etapa: 'Aguardando cliente', dono: 'Luana cobra o cliente', prazoTxt: 'cobrar após 3 dias'},
  {etapa: 'Aprovado, falta postar', dono: 'Luana posta', prazoTxt: '1 dia'}
];
export function prazo(c) {
  return {'Na fila': c.area === 'Design' ? 1 : 3, 'Em produção': 3, 'Ajustes': 1, 'Aprovação interna': 1,
    'Aguardando cliente': 3, 'Aprovado, falta postar': 1}[c.etapa];
}
export function dono(c) {
  return {'Na fila': c.area === 'Design' ? 'Débora' : 'Edição', 'Em produção': 'Edição', 'Ajustes': c.area === 'Design' ? 'Débora' : 'Edição',
    'Aprovação interna': 'Cilene', 'Aguardando cliente': 'Luana', 'Aprovado, falta postar': 'Luana'}[c.etapa] || '—';
}

const ALIAS = [['LEVEDICA','LEVIDICA'],['LETÍCIA','LEVIDICA'],['LEVIDICA','LEVIDICA'],['ICGT','IGCT'],['IGCT','IGCT'],['WOLFF','WOLFF'],['SCHRYVER','SCHRYVER'],
  ['FEADUANEIROS','FEADUANEIROS'],['FEA','FEADUANEIROS'],['ESTIMA','ESTIMA NUTRIÇÃO'],['BRAHCMANN','BRACHMANN'],['BRACHAMNN','BRACHMANN'],['BRACHMANN','BRACHMANN'],
  ['GLOBAL TRADE','GT SUMMIT'],['GT SUMMIT','GT SUMMIT'],['SUMMIT','GT SUMMIT'],['CONGRESSO OAB','OAB'],['OAB','OAB'],['RENATO','ADEMICON'],['ADEMICON','ADEMICON'],
  ['NICOLAS','NICOLAS BONATO'],['LAB COMEX','LABCOMEX'],['LABCOMEX','LABCOMEX'],['CONFRA','CONFRA DO COMEX'],['· E-MAIL','E-MAIL'],['MALA FIRST','FIRST'],
  ['MULHERES DO COMEX','MOC'],['MONNIKE','MONNIKE'],['TAURI','TAURI'],['OCANA','OCANA'],['FIRST','FIRST'],['HCX','HCX'],['MZEN','MZEN'],['MOC','MOC'],['HUBIZ','HUBIZ'],['ASCENSUS','ASCENSUS']];

export function cliente(nome) {
  const m = /^\s*\d{1,2}\/\d{1,2}\s*[-–]?\s*(.*)$/.exec(nome);
  const resto = (m ? m[1] : nome).toUpperCase().trim();
  for (const [k, v] of ALIAS) if (resto.startsWith(k)) return v;
  return resto.split(/\s[-–|]\s|\s\d/)[0].trim() || 'OUTROS';
}

export const iso = (d) => d.toISOString().slice(0, 10);
export const dia = (s) => new Date(String(s).slice(0, 10) + 'T00:00:00Z');
export const mais = (s, n) => { const d = dia(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const difDias = (a, b) => Math.round((dia(a) - dia(b)) / 86400000);

// Data no nome do card ("02/12 ...") no ano mais próximo da data de referência
export function dataDoNome(nome, ref) {
  const m = /^\s*(\d{1,2})\/(\d{1,2})/.exec(nome);
  if (!m) return null;
  const r = dia(ref); let melhor = null;
  for (const y of [r.getUTCFullYear() - 1, r.getUTCFullYear(), r.getUTCFullYear() + 1]) {
    const c = new Date(Date.UTC(y, +m[2] - 1, +m[1]));
    if (c.getUTCMonth() !== +m[2] - 1) continue;
    if (!melhor || Math.abs(c - r) < Math.abs(melhor - r)) melhor = c;
  }
  return melhor ? iso(melhor) : null;
}
const criadoEm = (id) => iso(new Date(parseInt(id.slice(0, 8), 16) * 1000));

const ETIQUETAS_IGNORADAS = new Set(['Concluído','PRIORIDADE','ALTERAÇÃO','Alteração','AJUSTE FEITO','Em Andamento','LINK PSD','PSD ANEXADO','Nova demanda','Falta Informação','Falta conteúdo','Aguardando informação solicitada','DESIGN PARA SER REUTILIZADO']);

// Trello (API REST) → linhas das tabelas cards e acoes
// quadros: [{area, listas:[{id,name}], cards:[{id,name,idList,labels,dateLastActivity,shortUrl}], acoes:[ação REST]}]
export function transformarTrello(quadros, hoje) {
  const inicio = mais(hoje, -200);
  const cards = [], acoes = [];
  for (const q of quadros) {
    const listaNome = Object.fromEntries(q.listas.map((l) => [l.id, l.name]));
    const entrou = {};
    for (const a of q.acoes) {
      const para = a.data?.listAfter?.name || (a.type === 'createCard' ? (a.data?.list?.name || 'CRIADO') : null);
      const cid = a.data?.card?.id;
      if (cid && para) { const k = cid + '|' + para; if (!entrou[k] || a.date > entrou[k]) entrou[k] = a.date; if (a.type === 'createCard') { const k2 = cid + '|CRIADO'; if (!entrou[k2] || a.date > entrou[k2]) entrou[k2] = a.date; } }
      acoes.push({id: a.id, quadro: q.area, pessoa: a.memberCreator?.fullName || '—',
        tipo: a.type === 'createCard' ? 'criar' : a.type === 'commentCard' ? 'comentar' : 'mover',
        card_id: cid || null, card_nome: a.data?.card?.name || null,
        de_lista: a.data?.listBefore?.name || null, para_lista: a.data?.listAfter?.name || (a.type === 'createCard' ? a.data?.list?.name || null : null), data: a.date});
    }
    for (const c of q.cards) {
      const coluna = listaNome[c.idList];
      const etapa = COLUNAS[coluna];
      if (!etapa) continue;
      const aberto = etapa !== 'Postado';
      const p = dataDoNome(c.name, criadoEm(c.id));
      if (!aberto && (!p || p < inicio)) continue;
      const d0 = entrou[c.id + '|' + coluna] || entrou[c.id + '|CRIADO'] || c.dateLastActivity;
      const desde = String(d0).slice(0, 10);
      cards.push({id: c.id, area: q.area, cliente: cliente(c.name), card: c.name.trim().slice(0, 140), etapa, aberto,
        data_post: p, desde, dias_na_etapa: aberto ? Math.max(0, difDias(hoje, desde)) : 0,
        tipo: (c.labels || []).map((l) => l.name).filter((n) => n && !ETIQUETAS_IGNORADAS.has(n)).join(', '), link: c.shortUrl});
    }
  }
  return {cards, acoes};
}

// Checklists dos cards diários do MZEN → itens
export function transformarChecklists(diarios, hoje) {
  const itens = [];
  for (const d of diarios) {
    const data = dataDoNome(d.name, hoje);
    if (!data) continue;
    for (const cl of d.checklists || []) for (const it of cl.checkItems || []) {
      itens.push({id: it.id, data, cliente: cliente(cl.name), tarefa: it.name.replace(/^[\s\-⁠]+|[\s\-]+$/g, ''), feito: it.state === 'complete' || it.state === 'COMPLETE'});
    }
  }
  return itens;
}

// ---------- cálculos de gestão ----------
export function comPrazo(cards) {
  return cards.map((c) => {
    const p = c.aberto ? prazo(c) : null;
    const fora = p != null && c.dias_na_etapa > p;
    return {...c, prazo_dias: p, dono: c.aberto ? dono(c) : '—', fora_prazo: fora};
  });
}
const postadoEntre = (c, a, b) => c.etapa === 'Postado' && c.data_post && c.data_post > a && c.data_post <= b;

export function indicadores(cards, itens, hoje) {
  const i30 = mais(hoje, -30);
  const entregues = cards.filter((c) => postadoEntre(c, i30, hoje)).length;
  const foraMzen = cards.filter((c) => c.fora_prazo && c.etapa !== 'Aguardando cliente').length;
  const ultimo = itens.reduce((m, i) => (i.data > m ? i.data : m), '');
  const doDia = itens.filter((i) => i.data === ultimo);
  return {entregues, fora_mzen: foraMzen, pontualidade: entregues + foraMzen ? Math.round(100 * entregues / (entregues + foraMzen)) : null,
    sem_postar: cards.filter((c) => c.fora_prazo && c.etapa === 'Aprovado, falta postar').length,
    esperando_cliente: cards.filter((c) => c.fora_prazo && c.etapa === 'Aguardando cliente').length,
    checklist_dia: ultimo, checklist_feitos: doDia.filter((i) => i.feito).length, checklist_total: doDia.length};
}

export function fluxo(cards) {
  return FLUXO.map((f, i) => {
    const cs = cards.filter((c) => c.aberto && c.etapa === f.etapa);
    return {...f, ordem: i + 1, agora: cs.length, fora_prazo: cs.filter((c) => c.fora_prazo).length};
  });
}

export function saudeClientes(cards, hoje) {
  const i30 = mais(hoje, -30); const out = [];
  for (const nome of [...new Set(cards.map((c) => c.cliente))]) {
    const cs = cards.filter((c) => c.cliente === nome);
    const entregues = cs.filter((c) => postadoEntre(c, i30, hoje)).length;
    const foraMzen = cs.filter((c) => c.fora_prazo && c.etapa !== 'Aguardando cliente').length;
    const espera = cs.filter((c) => c.fora_prazo && c.etapa === 'Aguardando cliente');
    const abertos = cs.filter((c) => c.aberto).length;
    if (!entregues && !abertos) continue;
    const pont = entregues + foraMzen ? Math.round(100 * entregues / (entregues + foraMzen)) : null;
    const maxEsp = Math.max(0, ...espera.map((c) => c.dias_na_etapa));
    const status = (foraMzen >= 3 || (pont != null && pont < 60)) ? 'Crítico' : (foraMzen >= 1 || maxEsp >= 14) ? 'Atenção' : 'Em dia';
    out.push({cliente: nome, status, pontualidade: pont, entregues, fora_mzen: foraMzen, esperando: espera.length, abertos});
  }
  const ordem = {'Crítico': 0, 'Atenção': 1, 'Em dia': 2};
  return out.sort((a, b) => ordem[a.status] - ordem[b.status] || b.fora_mzen - a.fora_mzen || b.esperando - a.esperando || a.cliente.localeCompare(b.cliente));
}

const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
const grupo = (arr, f) => arr.reduce((m, x) => { const k = f(x); (m[k] ||= []).push(x); return m; }, {});

export function alertas(cards, itens, hoje) {
  const fora = cards.filter((c) => c.fora_prazo);
  const out = [];
  for (const [cli, cs] of Object.entries(grupo(fora.filter((c) => c.etapa === 'Aprovado, falta postar'), (c) => c.cliente))) {
    const max = Math.max(...cs.map((c) => c.dias_na_etapa));
    out.push({nivel: 'alta', tipo: 'Postagem esquecida', cliente: cli, quem: 'Luana', cards: cs,
      texto: `${plural(cs.length, 'material aprovado', 'materiais aprovados')} e ainda não ${cs.length === 1 ? 'postado' : 'postados'}. O mais antigo está aprovado há ${max} dias.`, acao: 'Postar hoje'});
  }
  for (const [etapa, frase] of [['Na fila', 'parados na fila'], ['Em produção', 'em edição'], ['Ajustes', 'em ajustes'], ['Aprovação interna', 'esperando aprovação interna']]) {
    for (const [quem, cs] of Object.entries(grupo(fora.filter((c) => c.etapa === etapa), (c) => c.dono))) {
      const max = Math.max(...cs.map((c) => c.dias_na_etapa));
      out.push({nivel: 'alta', tipo: 'Prazo estourado', cliente: null, quem, cards: cs,
        texto: `${plural(cs.length, 'card', 'cards')} ${frase} além do prazo de ${plural(cs[0].prazo_dias, 'dia', 'dias')} (há até ${max} dias). Clientes: ${[...new Set(cs.map((c) => c.cliente))].slice(0, 4).join(', ')}.`,
        acao: etapa === 'Aprovação interna' ? 'Aprovar e enviar ao cliente' : 'Entregar hoje ou renegociar a data'});
    }
  }
  for (const [cli, cs] of Object.entries(grupo(fora.filter((c) => c.etapa === 'Aguardando cliente'), (c) => c.cliente))) {
    const max = Math.max(...cs.map((c) => c.dias_na_etapa));
    out.push({nivel: max >= 7 ? 'alta' : 'media', tipo: 'Cliente sem aprovar', cliente: cli, quem: 'Luana', cards: cs,
      texto: `${plural(cs.length, 'material esperando', 'materiais esperando')} aprovação do cliente há até ${max} dias.`,
      acao: max >= 14 ? 'Ligar ou marcar call com o cliente' : 'Cobrar a aprovação'});
  }
  const ultimo = itens.reduce((m, i) => (i.data > m ? i.data : m), '');
  const pend = itens.filter((i) => i.data === ultimo && !i.feito);
  if (pend.length) {
    const top = Object.entries(grupo(pend, (p) => p.cliente)).map(([k, v]) => [k, v.length]).sort((a, b) => b[1] - a[1]).slice(0, 3);
    out.push({nivel: 'media', tipo: 'Checklist do dia', cliente: null, quem: 'Luana', cards: [],
      texto: `${pend.length} tarefas do checklist MZEN de ${fmtData(ultimo)} ainda abertas, mais em ${top.map(([c, n]) => `${c} (${n})`).join(', ')}.`, acao: 'Fechar ou passar para o próximo dia'});
  }
  const i30 = mais(hoje, -30), i120 = mais(hoje, -120);
  for (const area of AREAS) {
    const p = cards.filter((c) => c.area === area);
    const e30 = p.filter((c) => postadoEntre(c, i30, hoje)).length;
    const media = p.filter((c) => postadoEntre(c, i120, i30)).length / 3;
    if (media >= 3 && e30 <= 0.8 * media) out.push({nivel: 'media', tipo: 'Ritmo em queda', cliente: null, quem: area, cards: [],
      texto: `${e30} entregas postadas nos últimos 30 dias, ${Math.round(100 * (1 - e30 / media))}% abaixo da média mensal (${Math.round(media)}).`, acao: 'Ver se falta demanda, aprovação ou capacidade'});
  }
  for (const [cli, cs] of Object.entries(grupo(cards, (c) => c.cliente))) {
    const abertos = cs.filter((c) => c.aberto).length;
    if (abertos && !cs.some((c) => postadoEntre(c, i30, hoje))) out.push({nivel: 'baixa', tipo: 'Sem entrega no mês', cliente: cli, quem: 'Luana', cards: [],
      texto: `Nenhuma entrega postada em 30 dias, com ${plural(abertos, 'card aberto', 'cards abertos')}.`, acao: 'Mostrar ao cliente o que está em andamento'});
  }
  const ordem = {alta: 0, media: 1, baixa: 2};
  return out.sort((a, b) => ordem[a.nivel] - ordem[b.nivel] || b.cards.length - a.cards.length);
}

export function mensal(cards, hoje, meses = 6) {
  const out = []; const base = dia(hoje.slice(0, 7) + '-01');
  for (let i = meses; i >= 1; i--) {
    const x = new Date(base); x.setUTCMonth(x.getUTCMonth() - i); const mes = iso(x).slice(0, 7);
    out.push({mes, ...Object.fromEntries(AREAS.map((a) => [a, cards.filter((c) => c.area === a && c.etapa === 'Postado' && (c.data_post || '').startsWith(mes)).length]))});
  }
  return out;
}

const semanaDe = (s) => { const d = dia(s); const w = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - w); return iso(d); };
const mediana = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const horas = (a, b) => (new Date(b) - new Date(a)) / 86400000;

// Performance por pessoa nos últimos 30 dias
export function pessoas(acoes, cards, itens, hoje) {
  const ini = mais(hoje, -30);
  const A = [...acoes].sort((a, b) => (a.data < b.data ? -1 : 1));
  const rec = A.filter((a) => a.data.slice(0, 10) > ini);
  const semanas = Array.from({length: 5}, (_, i) => semanaDe(mais(hoje, -7 * (4 - i))));
  const serie = (datas) => semanas.map((w) => ({semana: w, n: datas.filter((d) => semanaDe(d) === w).length}));
  const out = [];
  // Luana
  const posts = rec.filter((a) => a.pessoa === 'Luana Brito' && a.para_lista === 'Postados ou Concluídos');
  const aprovEm = {}; const lag = [];
  for (const a of A) {
    if (a.para_lista === 'Aprovado pelo cliente' || a.para_lista === 'Aprovados') aprovEm[a.card_id] = a.data;
    if (a.para_lista === 'Postados ou Concluídos' && aprovEm[a.card_id] && a.data.slice(0, 10) > ini) lag.push(horas(aprovEm[a.card_id], a.data));
  }
  const ultimo = itens.reduce((m, i) => (i.data > m ? i.data : m), '');
  const doDia = itens.filter((i) => i.data === ultimo);
  const semPostar = cards.filter((c) => c.etapa === 'Aprovado, falta postar');
  out.push({pessoa: 'Luana Brito', papel: 'Atendimento e postagem', cor: 'roxo', destaque: {valor: posts.length, rotulo: 'postagens'},
    serie: serie(posts.map((a) => a.data)), metricas: [
      {nome: 'Postado em até 1 dia após aprovação', valor: lag.length ? Math.round(100 * lag.filter((x) => x <= 1).length / lag.length) : null, unidade: '%', ruim: (v) => v < 70},
      {nome: 'Enviados para aprovação', valor: rec.filter((a) => a.pessoa === 'Luana Brito' && a.para_lista === 'Aprovação do Cliente').length, unidade: 'cards'},
      {nome: 'Aprovados esperando postagem', valor: semPostar.length, unidade: 'agora', ruim: (v) => v > 0},
      {nome: `Checklist do dia (${fmtData(ultimo)})`, valor: doDia.length ? Math.round(100 * doDia.filter((i) => i.feito).length / doDia.length) : null, unidade: '%', ruim: (v) => v < 70}]});
  // Débora
  const criado = {}; const prod = new Map(); const tProd = []; const noPrazo = [];
  for (const a of A.filter((x) => x.quadro === 'Design')) {
    if (a.tipo === 'criar') criado[a.card_id] = a.data;
    if (a.de_lista === 'Demandas' && ['Aprovação Interna', 'Aprovação do Cliente', 'Aprovados', 'Postados ou Concluídos'].includes(a.para_lista) && a.data.slice(0, 10) > ini && !prod.has(a.card_id)) {
      prod.set(a.card_id, a.data);
      if (criado[a.card_id]) tProd.push(horas(criado[a.card_id], a.data));
      const p = dataDoNome(a.card_nome || '', a.data.slice(0, 10)); if (p) noPrazo.push(difDias(a.data.slice(0, 10), p) <= 1);
    }
  }
  const ajustes = new Set(rec.filter((a) => a.quadro === 'Design' && a.para_lista === 'Ajustes e Alteração').map((a) => a.card_id));
  out.push({pessoa: 'Débora', papel: 'Design', cor: 'ciano', destaque: {valor: prod.size, rotulo: 'peças'},
    serie: serie([...prod.values()]), metricas: [
      {nome: 'Entregue em até 1 dia', valor: noPrazo.length ? Math.round(100 * noPrazo.filter(Boolean).length / noPrazo.length) : null, unidade: '%', ruim: (v) => v < 80},
      {nome: 'Peças que voltaram para ajuste', valor: prod.size ? Math.round(100 * ajustes.size / prod.size) : null, unidade: '%', ruim: (v) => v > 25},
      {nome: 'Tempo de produção (mediana)', valor: tProd.length ? +mediana(tProd).toFixed(1) : null, unidade: 'dias'},
      {nome: 'Na fila agora', valor: cards.filter((c) => c.area === 'Design' && c.etapa === 'Na fila').length, unidade: 'cards', ruim: (v) => v > 5}]});
  // Editores: quem move os próprios cards no quadro Editor
  const eds = [...new Set(rec.filter((a) => a.quadro === 'Edição de vídeo' && !['Luana Brito', 'Cilene Almeida'].includes(a.pessoa)).map((a) => a.pessoa))].sort();
  for (const ed of eds) {
    const ini_ = {}; const ent = new Map(); const dur = [];
    for (const a of A.filter((x) => x.quadro === 'Edição de vídeo' && x.pessoa === ed)) {
      if (a.para_lista === 'Edição em andamento' && !ini_[a.card_id]) ini_[a.card_id] = a.data;
      if (a.de_lista === 'Edição em andamento' && a.para_lista !== 'Edição em andamento' && a.data.slice(0, 10) > ini && !ent.has(a.card_id)) {
        ent.set(a.card_id, a.data); if (ini_[a.card_id]) dur.push(horas(ini_[a.card_id], a.data));
      }
    }
    const iniciados = new Set(rec.filter((a) => a.quadro === 'Edição de vídeo' && a.pessoa === ed && a.para_lista === 'Edição em andamento').map((a) => a.card_id));
    out.push({pessoa: ed, papel: 'Edição de vídeo', cor: 'azul', destaque: {valor: ent.size, rotulo: 'vídeos'},
      serie: serie([...ent.values()]), metricas: [
        {nome: 'Vídeos iniciados', valor: iniciados.size, unidade: 'vídeos'},
        {nome: 'Tempo de edição (mediana)', valor: dur.length ? +mediana(dur).toFixed(1) : null, unidade: 'dias', ruim: (v) => v > 3},
        {nome: 'Vídeos na fila ou em edição', valor: cards.filter((c) => c.area === 'Edição de vídeo' && ['Na fila', 'Em produção'].includes(c.etapa)).length, unidade: 'agora', ruim: (v) => v > 8}]});
  }
  return out;
}

// ---------- relatório do cliente ----------
export function relatorioCliente(nome, cards, itens, metricas, hoje, dias = 30) {
  const ini = mais(hoje, -dias);
  const cs = cards.filter((c) => c.cliente === nome);
  const entregues = cs.filter((c) => postadoEntre(c, ini, hoje)).sort((a, b) => (a.data_post < b.data_post ? 1 : -1));
  const formatos = {};
  for (const c of entregues) for (const f of (c.tipo ? c.tipo.split(', ') : [c.area === 'Design' ? 'Design' : 'Vídeo'])) formatos[normalizaFormato(f)] = (formatos[normalizaFormato(f)] || 0) + 1;
  const porSemana = Array.from({length: Math.ceil(dias / 7)}, (_, i) => {
    const fim = mais(hoje, -7 * (Math.ceil(dias / 7) - 1 - i)), comeco = mais(fim, -7);
    return {semana: fim, n: entregues.filter((c) => c.data_post > comeco && c.data_post <= fim).length};
  });
  const acoes = itens.filter((i) => i.cliente === nome && i.feito && i.data > ini && i.data <= hoje).sort((a, b) => (a.data < b.data ? 1 : -1));
  const mes = hoje.slice(0, 7) + '-01';
  return {cliente: nome, inicio: ini, fim: hoje, entregues, formatos: Object.entries(formatos).sort((a, b) => b[1] - a[1]),
    videos: entregues.filter((c) => c.area === 'Edição de vídeo').length, design: entregues.filter((c) => c.area === 'Design').length,
    producao: cs.filter((c) => c.aberto && c.etapa !== 'Aguardando cliente'), aguardando: cs.filter((c) => c.etapa === 'Aguardando cliente').sort((a, b) => b.dias_na_etapa - a.dias_na_etapa),
    proximos: cs.filter((c) => c.data_post && c.data_post > hoje).sort((a, b) => (a.data_post < b.data_post ? -1 : 1)),
    acoes, porSemana, redes: (metricas || []).filter((m) => m.cliente === nome)};
}
export function normalizaFormato(f) {
  const s = f.toLowerCase();
  if (s.includes('reels') || s.includes('vídeo') || s.includes('video') || s.includes('youtube')) return 'Vídeo / Reels';
  if (s.includes('carrossel')) return 'Carrossel';
  if (s.includes('story') || s.includes('stories')) return 'Stories';
  if (s.includes('estático') || s.includes('estatico')) return 'Post estático';
  if (s.includes('linkedin')) return 'LinkedIn';
  if (s.includes('site') || s.includes('matéria')) return 'Site / matéria';
  if (s.includes('e-mail') || s.includes('email') || s.includes('assinatura')) return 'E-mail';
  if (s.includes('anúncio') || s.includes('anuncio')) return 'Anúncio';
  return f === 'Design' ? 'Design' : f;
}
export const tiraData = (s) => String(s).replace(/^\s*\d{1,2}\/\d{1,2}\s*[-–·]?\s*/, '').replace(/^[A-ZÀ-Ú0-9 .&]+\s*[-–·|]\s*/, (m) => m.length < 30 ? '' : m) || s;
export const fmtData = (s) => (s ? String(s).slice(8, 10) + '/' + String(s).slice(5, 7) : '—');
export const ETAPA_CLIENTE = {'Na fila': 'Na fila de produção', 'Em produção': 'Em edição', 'Ajustes': 'Em ajustes', 'Aprovação interna': 'Revisão interna',
  'Aprovado, falta postar': 'Aprovado, será publicado', 'Aguardando cliente': 'Esperando sua aprovação', 'Postado': 'Publicado'};

// Nome da peça para o cliente: o título do card, ou o formato quando o card só tem data e cliente
export function tituloPeca(c) {
  const t = tiraData(c.card).trim();
  const soCliente = !t || t.toUpperCase() === c.cliente || cliente(t) === c.cliente && t.length < 25;
  if (!soCliente) return t;
  const f = c.tipo ? normalizaFormato(c.tipo.split(', ')[0]) : null;
  return f || (c.area === 'Design' ? 'Peça de design' : 'Vídeo');
}
export const formatoPeca = (c) => (c.tipo ? normalizaFormato(c.tipo.split(', ')[0]) : c.area === 'Design' ? 'Design' : 'Vídeo');
