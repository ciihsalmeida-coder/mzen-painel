// Mzen · regras de negócio usadas pelo app (navegador) e pela sincronização (servidor).
// Funções puras: recebem linhas e devolvem linhas.

export const AREAS = ['Edição de vídeo', 'Design'];
export const ETAPAS = ['Na fila', 'Em produção', 'Ajustes', 'Aprovação interna', 'Aguardando cliente', 'Aprovado, falta postar'];

// Coluna do Trello → etapa do fluxo
export const COLUNAS = {
  'Demandas': 'Na fila', 'OAB': 'Na fila', 'Edição em andamento': 'Em produção',
  'Ajustes': 'Ajustes', 'Ajustes e Alteração': 'Ajustes', 'Aprovação Interna': 'Aprovação interna',
  'Aprovação do Cliente': 'Aguardando cliente', 'Aprovado pelo cliente': 'Aprovado, falta postar',
  'Aprovados': 'Aprovado, falta postar', 'Agendado': 'Agendado', 'Agendados': 'Agendado', 'Postados ou Concluídos': 'Postado'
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
    'Aprovação interna': 'Cilene', 'Aguardando cliente': 'Luana', 'Aprovado, falta postar': 'Luana', 'Agendado': 'Luana'}[c.etapa] || '—';
}

const ALIAS = [['LEVEDICA','LEVIDICA'],['LETÍCIA','LEVIDICA'],['LEVIDICA','LEVIDICA'],['ICGT','IGCT'],['IGCT','IGCT'],['WOLFF','WOLFF'],['SCHRYVER','SCHRYVER'],
  ['FEADUANEIROS','FEADUANEIROS'],['FEA','FEADUANEIROS'],['ESTIMA','ESTIMA NUTRIÇÃO'],['BRAHCMANN','BRACHMANN'],['BRACHAMNN','BRACHMANN'],['BRACHMANN','BRACHMANN'],
  ['GLOBAL TRADE','GT SUMMIT'],['GT SUMMIT','GT SUMMIT'],['SUMMIT','GT SUMMIT'],['CONGRESSO OAB','OAB'],['OAB','OAB'],['RENATO','ADEMICON'],['ADEMICON','ADEMICON'],
  ['NICOLAS','NICOLAS BONATO'],['LAB COMEX','LABCOMEX'],['LABCOMEX','LABCOMEX'],['CONFRA','CONFRA DO COMEX'],['· E-MAIL','E-MAIL'],['MALA FIRST','FIRST'],
  ['MULHERES DO COMEX','MOC'],['MONNIKE','MONNIKE'],['TAURI','TAURI'],['OCANA','OCANA'],['FIRST','FIRST'],['HCX','HCX'],['MZEN','MZEN'],['MOC','MOC'],['HUBIZ','HUBIZ'],['ASCENSUS','ASCENSUS']];

// Cards que não são de um cliente (peças internas ou genéricas)
export const NAO_CLIENTE = new Set(['E-MAIL', 'DESTAQUES', 'OUTROS']);
export const ehCliente = (n) => !NAO_CLIENTE.has(n);

export function cliente(nome) {
  nome = String(nome || '').replace(/\p{Cf}/gu, ''); // caracteres invisíveis que o Trello às vezes guarda no nome
  const m = /^\s*(?:\d{1,2}\/\d{1,2}\s*[-–]?\s*)+(.*)$/.exec(nome);
  const resto = (m ? m[1] : nome).toUpperCase().replace(/^[\s·•\-–]+/, '').trim();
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
        tipo: (c.labels || []).map((l) => l.name).filter((n) => n && !ETIQUETAS_IGNORADAS.has(n)).join(', '), link: c.shortUrl, titulo: extrairTitulo(c.desc), briefing_ok: briefingOk(c.desc), link_peca: linkPeca(c.desc, c.attachments)});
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
    // parado há mais de 30 dias na mesma etapa = card esquecido no Trello: vai para a limpeza e não infla os atrasos
    const esquecido = !!c.aberto && (c.dias_na_etapa || 0) > 30;
    const fora = p != null && c.dias_na_etapa > p && !esquecido;
    return {...c, prazo_dias: p, dono: c.aberto ? dono(c) : '—', fora_prazo: fora, esquecido};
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
  for (const nome of [...new Set(cards.map((c) => c.cliente))].filter(ehCliente)) {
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
  for (const [cli, cs] of Object.entries(grupo(cards.filter((c) => ehCliente(c.cliente)), (c) => c.cliente))) {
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
// Título da peça a partir da descrição do card (só a primeira linha útil; nunca guarda o resto do texto)
const INSTRUCAO = /^(debs|deb|lu\b|@|obs|ajust|pfv|por favor|refer|link|drive|briefing|foto|imagem|cena|take|grava|aqui |mesclar|usar |copy:?$|legenda:?$|cards?:?$|texto:?$|roteiro:?$)/i;
// Briefing completo = tem título e o texto (arte/roteiro) ou a legenda
export function briefingOk(desc) {
  if (desc == null) return null;
  const d = String(desc);
  const titulo = /t[ií]tulo\s*:/i.test(d) || !!extrairTitulo(d);
  const texto = /(texto|roteiro|cards?|legenda|copy)\s*:?\s*\n|legenda\s*:/i.test(d) || d.length > 400;
  return titulo && texto;
}
// Link para o cliente ver a peça (Drive, Canva, Figma, vídeo). Só links, nunca o texto da descrição.
const HOSTS_PECA = /(drive\.google|docs\.google|canva\.com|canva\.link|figma\.com|dropbox\.com|frame\.io|youtu\.?be|vimeo\.com|wetransfer|we\.tl|onedrive|1drv\.ms|sharepoint)/i;
export function linkPeca(desc, anexos) {
  const doAnexo = (anexos || []).find((a) => a && !a.isUpload && /^https?:\/\//.test(a.url || '') && !/trello\.com/.test(a.url));
  if (doAnexo) return doAnexo.url;
  if (!desc || /senha|password|login\s*:/i.test(desc)) return null;
  const urls = desc.match(/https?:\/\/[^\s)\]>"']+/g) || [];
  return urls.find((u) => HOSTS_PECA.test(u)) || null;
}
export function extrairTitulo(desc) {
  if (!desc) return null;
  if (/senha|password|login\s*:/i.test(desc)) return null;
  const limpa = (l) => l.replace(/~~[^~]*~~/g, '').replace(/[*_#>`]/g, '').replace(/\\-/g, '').replace(/^\s*[-•]\s*/, '').replace(/\s+/g, ' ').trim();
  const linhas = String(desc).split(/\n/).map(limpa).filter(Boolean);
  const t = linhas.find((l) => /^t[ií]tulo\s*:/i.test(l));
  if (t) return t.replace(/^t[ií]tulo\s*:\s*/i, '').slice(0, 110) || null;
  const capa = linhas.find((l) => /^(1\.\s*)?capa\s*:/i.test(l));
  const boa = linhas.find((l) => !INSTRUCAO.test(l) && l.split(' ').length >= 3 && !/^\d+\.\s/.test(l) && !/^https?:/.test(l));
  let r = boa || (capa ? capa.replace(/^(1\.\s*)?capa\s*:\s*/i, '') : null);
  if (!r) return null;
  r = r.replace(/^(gancho|tema|t[íi]tulo do v[íi]deo|headline|chamada)\s*:\s*/i, '').replace(/^[“"']+|[”"']+$/g, '').trim();
  return r ? r.slice(0, 110) : null;
}

export function tituloPeca(c) {
  const t = tiraData(c.card).trim();
  const soCliente = !t || t.toUpperCase() === c.cliente || cliente(t) === c.cliente && t.length < 25;
  if (!soCliente) return t;
  if (c.titulo) return c.titulo;
  const f = c.tipo ? normalizaFormato(c.tipo.split(', ')[0]) : null;
  return f || (c.area === 'Design' ? 'Peça de design' : 'Vídeo');
}
export const formatoPeca = (c) => (c.tipo ? normalizaFormato(c.tipo.split(', ')[0]) : c.area === 'Design' ? 'Design' : 'Vídeo');

// ---------- Jornada da Luana (gamificação) ----------
// XP vem do histórico real do Trello: postar, postar rápido, mandar para aprovação, fechar checklist.
export const XP = {post: 10, rapido: 5, envio: 5, checklist: 2};
export const NIVEIS = ['Estagiária do feed', 'Guardiã da pauta', 'Caçadora de aprovações', 'Mestre das postagens', 'Rainha do Comex', 'Lenda do engajamento', 'Diretora de Galáxias'];
export const LIMIARES = [0, 200, 450, 800, 1250, 1800, 2500];
export function luana(acoes, cards, itens, hoje, pessoa = 'Luana Brito', fechamentos = []) {
  const A = [...acoes].sort((a, b) => (a.data < b.data ? -1 : 1));
  const ini = mais(hoje, -30);
  const minhas = A.filter((a) => a.pessoa === pessoa && a.data.slice(0, 10) > ini);
  const aprovEm = {};
  let xp = 0; const porDia = {}; const eventos = [];
  const marca = (d, n) => { porDia[d] = (porDia[d] || 0) + n; };
  let rapidos = 0, posts = 0, envios = 0;
  for (const a of A) {
    if (a.para_lista === 'Aprovado pelo cliente' || a.para_lista === 'Aprovados') aprovEm[a.card_id] = a.data;
    if (a.pessoa !== pessoa || a.data.slice(0, 10) <= ini) continue;
    const d = a.data.slice(0, 10);
    if (a.para_lista === 'Postados ou Concluídos') {
      let g = XP.post; posts++;
      if (aprovEm[a.card_id] && horas(aprovEm[a.card_id], a.data) <= 1) { g += XP.rapido; rapidos++; }
      xp += g; marca(d, g); eventos.push({data: a.data, xp: g, texto: `Postou ${tiraData(a.card_nome || '')}`.slice(0, 90)});
    } else if (a.para_lista === 'Aprovação do Cliente') {
      xp += XP.envio; envios++; marca(d, XP.envio); eventos.push({data: a.data, xp: XP.envio, texto: `Enviou para aprovação: ${tiraData(a.card_nome || '')}`.slice(0, 90)});
    }
  }
  for (const f of fechamentos.filter((x) => x.data > ini)) { xp += 10; marca(f.data, 10); eventos.push({data: f.enviado_em || f.data, xp: 10, texto: 'Fechou o dia'}); }
  const feitos = itens.filter((i) => i.feito && i.data > ini);
  for (const i of feitos) { xp += XP.checklist; marca(i.data, XP.checklist); }
  // sequência: dias úteis seguidos com alguma entrega (hoje ainda pode contar)
  let seq = 0; let d = hoje; if (!porDia[d]) d = mais(d, -1);
  for (let guarda = 0; guarda < 60; guarda++) {
    const dw = dia(d).getUTCDay();
    if (dw === 0 || dw === 6) { d = mais(d, -1); continue; }
    if (!porDia[d]) break; seq++; d = mais(d, -1);
  }
  const nivel = LIMIARES.filter((l) => xp >= l).length;
  const base = LIMIARES[nivel - 1], prox = LIMIARES[nivel];
  const POR_NIVEL = prox ? prox - base : 1, noNivel = prox ? xp - base : 1;
  const semPostar = cards.filter((c) => c.aberto && c.etapa === 'Aprovado, falta postar').sort((a, b) => b.dias_na_etapa - a.dias_na_etapa);
  const esperando = cards.filter((c) => c.aberto && c.etapa === 'Aguardando cliente').sort((a, b) => b.dias_na_etapa - a.dias_na_etapa);
  const ultimo = itens.reduce((m, i) => (i.data > m ? i.data : m), '');
  const chk = itens.filter((i) => i.data === ultimo);
  // missões: o que está atrasado primeiro
  const missoes = [];
  const atrasPost = semPostar.filter((c) => c.dias_na_etapa > 1);
  if (atrasPost.length) missoes.push({id: 'postar', nivel: 'chefao', icone: '🔥', titulo: `Postar ${atrasPost.length} ${atrasPost.length === 1 ? 'material aprovado' : 'materiais aprovados'}`,
    texto: `O cliente já aprovou e ainda não foi ao ar. O mais antigo está esperando há ${atrasPost[0].dias_na_etapa} dias.`, xp: atrasPost.length * (XP.post + XP.rapido), cards: atrasPost});
  // regra das 48h úteis: passou do prazo, avisa o cliente que segue aprovado e agenda
  const cobrar = esperando.filter((c) => diasUteis(c.desde, hoje) >= 2);
  const porCli = grupo(cobrar, (c) => c.cliente);
  for (const [cli, cs] of Object.entries(porCli).sort((a, b) => b[1][0].dias_na_etapa - a[1][0].dias_na_etapa)) {
    const max = cs[0].dias_na_etapa;
    missoes.push({id: 'tacita-' + cli, nivel: max >= 7 ? 'chefao' : 'missao', icone: '⏱️', cliente: cli,
      titulo: `Prazo de 48h vencido: ${cli}`,
      texto: `${plural(cs.length, 'peça sem resposta', 'peças sem resposta')} há mais de 2 dias úteis (até ${max} dias). Pela regra, seguem aprovadas: mande a mensagem ao cliente, agende e mova para Agendado.`,
      xp: 5 * cs.length, cards: cs, mensagem: mensagemTacita(cli, cs)});
  }
  const noPrazo = semPostar.filter((c) => c.dias_na_etapa <= 1);
  if (noPrazo.length) missoes.push({id: 'postar-hoje', nivel: 'missao', icone: '📲', titulo: `Postar ${plural(noPrazo.length, 'peça aprovada', 'peças aprovadas')} ainda no prazo`,
    texto: 'Postando hoje você ganha o bônus de rapidez.', xp: noPrazo.length * (XP.post + XP.rapido), cards: noPrazo});
  const pend = chk.filter((i) => !i.feito);
  if (pend.length) missoes.push({id: 'checklist', nivel: 'missao', icone: '✅', titulo: `Fechar ${plural(pend.length, 'tarefa', 'tarefas')} do checklist de ${fmtData(ultimo)}`,
    texto: pend.slice(0, 4).map((i) => `${i.cliente}: ${i.tarefa}`).join(' · '), xp: pend.length * XP.checklist, cards: []});
  // conquistas
  const conquistas = [
    {id: 'zero', icone: '🛡️', nome: 'Feed em dia', desc: 'Nenhum aprovado esperando mais de 1 dia', ok: atrasPost.length === 0},
    {id: 'seq5', icone: '🔥', nome: 'Em chamas', desc: '5 dias úteis seguidos entregando', ok: seq >= 5},
    {id: 'rapida', icone: '⚡', nome: 'Raio', desc: '10 posts no mesmo dia da aprovação (30 dias)', ok: rapidos >= 10},
    {id: 'p30', icone: '🚀', nome: 'Foguete', desc: '30 postagens em 30 dias', ok: posts >= 30},
    {id: 'envios', icone: '📬', nome: 'Carteira cheia', desc: '20 envios para aprovação em 30 dias', ok: envios >= 20},
    {id: 'carteira', icone: '💚', nome: 'Carteira saudável', desc: 'Todos os clientes com nota 80 ou mais', ok: (() => { const c = carteira(cards, [], hoje); return c.length > 0 && c.every((x) => x.nota >= 80); })()},
    {id: 'fech', icone: '📋', nome: 'Dia fechado', desc: 'Fechou o dia 5 dias úteis seguidos', ok: (() => { let n = 0, d = hoje; for (let g = 0; g < 10 && n < 5; g++) { const w = dia(d).getUTCDay(); if (w && w !== 6) { if (!fechamentos.some((f) => f.data === d)) break; n++; } d = mais(d, -1); } return n >= 5; })()},
    {id: 'chk', icone: '🏆', nome: 'Checklist perfeito', desc: '100% do checklist do último dia', ok: chk.length > 0 && chk.every((i) => i.feito)},
  ];
  return {xp, nivel, nomeNivel: NIVEIS[nivel - 1], proxNivel: NIVEIS[nivel] || null, noNivel, porNivel: POR_NIVEL, seq, posts, rapidos, envios,
    missoes, conquistas, eventos: eventos.reverse().slice(0, 8), semPostar, esperando,
    semana: Array.from({length: 7}, (_, i) => { const x = mais(hoje, i - 6); return {dia: x, xp: porDia[x] || 0}; })};
}

// ---------- Programação da semana (mensagem para o cliente) ----------
export function programacaoSemana(nome, cards, calendario, hoje, {contato, nomeExibicao} = {}) {
  const w = (dia(hoje).getUTCDay() + 6) % 7; // 0 = segunda
  const ini = w >= 4 ? mais(hoje, 7 - w) : mais(hoje, -w); // de sexta em diante, já mostra a próxima semana
  const fim = mais(ini, 6);
  const dentro = (d) => d && d >= ini && d <= fim;
  const DS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  let itens = calendario.filter((p) => p.cliente === nome && dentro(p.data)).map((p) => ({data: p.data, formato: p.formato, tema: p.tema, status: p.status}));
  if (!itens.length) itens = cards.filter((c) => c.cliente === nome && dentro(c.data_post)).map((c) => ({data: c.data_post, formato: formatoPeca(c), tema: tituloPeca(c), status: c.etapa}));
  itens.sort((a, b) => (a.data < b.data ? -1 : 1));
  const linhas = itens.map((p) => `• ${DS[dia(p.data).getUTCDay()]} ${fmtData(p.data)} · ${p.formato ? p.formato + ': ' : ''}${p.tema}`);
  const oi = contato ? `Oi, ${contato.split(' ')[0]}!` : 'Oi!';
  const texto = itens.length
    ? `${oi} Aqui é a Mzen 💜\n\nEssa é a programação de ${nomeExibicao || nome} para a semana de ${fmtData(ini)} a ${fmtData(fim)}:\n\n${linhas.join('\n')}\n\nQualquer ajuste, é só responder por aqui. Boa semana! 🚀`
    : '';
  return {ini, fim, itens, texto};
}

// ---------- Insights automáticos ----------
export function insights(cards, acoes, itens, hoje) {
  const out = [];
  const i30 = mais(hoje, -30), i60 = mais(hoje, -60);
  const p30 = cards.filter((c) => postadoEntre(c, i30, hoje)).length, p60 = cards.filter((c) => postadoEntre(c, i60, i30)).length;
  if (p60) { const v = Math.round(100 * (p30 - p60) / p60); out.push({icone: v >= 0 ? '📈' : '📉', tom: v >= 0 ? 'ok' : 'bad', texto: `A agência postou ${p30} peças nos últimos 30 dias, ${Math.abs(v)}% ${v >= 0 ? 'a mais' : 'a menos'} que nos 30 dias anteriores (${p60}).`}); }
  const esp = cards.filter((c) => c.aberto && c.etapa === 'Aguardando cliente');
  const porCli = grupo(esp, (c) => c.cliente);
  const top = Object.entries(porCli).filter(([k]) => ehCliente(k)).sort((a, b) => b[1].length - a[1].length)[0];
  if (top && top[1].length >= 5) out.push({icone: '⏳', tom: 'warn', texto: `${top[0]} concentra ${top[1].length} das ${esp.length} peças esperando aprovação. Vale propor uma call de aprovação em lote ou um aprovador substituto.`});
  const lag = []; const aprov = {};
  for (const a of [...acoes].sort((x, y) => (x.data < y.data ? -1 : 1))) {
    if (a.para_lista === 'Aprovado pelo cliente' || a.para_lista === 'Aprovados') aprov[a.card_id] = a.data;
    if (a.para_lista === 'Postados ou Concluídos' && aprov[a.card_id] && a.data.slice(0, 10) > i30) lag.push(horas(aprov[a.card_id], a.data));
  }
  if (lag.length >= 5) { const m = mediana(lag); out.push({icone: m <= 1 ? '⚡' : '🐢', tom: m <= 1 ? 'ok' : 'warn', texto: `Entre a aprovação do cliente e a postagem passam ${m < 1 ? 'menos de 1 dia' : m.toFixed(1).replace('.', ',') + ' dias'} (mediana de ${lag.length} posts).`}); }
  const dsem = {}; cards.filter((c) => postadoEntre(c, mais(hoje, -90), hoje)).forEach((c) => { const k = dia(c.data_post).getUTCDay(); dsem[k] = (dsem[k] || 0) + 1; });
  const nomesD = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const ord = Object.entries(dsem).sort((a, b) => b[1] - a[1]);
  if (ord.length >= 3) out.push({icone: '🗓️', tom: '', texto: `Nos últimos 90 dias, ${nomesD[ord[0][0]]} foi o dia com mais posts (${ord[0][1]}) e ${nomesD[ord[ord.length - 1][0]]} o com menos (${ord[ord.length - 1][1]}).`});
  const semMes = Object.entries(grupo(cards.filter((c) => ehCliente(c.cliente)), (c) => c.cliente)).filter(([, cs]) => cs.some((c) => c.aberto) && !cs.some((c) => postadoEntre(c, i30, hoje))).map(([k]) => k);
  if (semMes.length) out.push({icone: '👀', tom: 'bad', texto: `${semMes.slice(0, 4).join(', ')} ${semMes.length === 1 ? 'não teve' : 'não tiveram'} nenhuma postagem em 30 dias. É o tipo de cliente que diz "não teve entrega": mande o relatório com o que está em andamento.`});
  const emProd = cards.filter((c) => c.aberto && ['Na fila', 'Em produção', 'Ajustes'].includes(c.etapa) && c.briefing_ok != null && ehCliente(c.cliente));
  const sem = emProd.filter((c) => c.briefing_ok === false).length;
  if (emProd.length >= 5 && sem) out.push({icone: '✍️', tom: sem / emProd.length > 0.3 ? 'bad' : 'warn', texto: `${sem} de ${emProd.length} peças em produção estão sem briefing completo (título + texto). É a peça que mais volta para ajuste. Use "Nova demanda".`});
  return out;
}

// ---------- Carteira da Luana: como está cada cliente ----------
export function carteira(cards, metricas, hoje, posts = [], inicios = {}) {
  const out = [];
  for (const [cli, cs0] of Object.entries(grupo(cards.filter((c) => ehCliente(c.cliente)), (c) => c.cliente))) {
    const inicio = inicios[cli] && inicios[cli] <= hoje ? inicios[cli] : null;
    const i30 = [mais(hoje, -30), inicio ? mais(inicio, -1) : null].filter(Boolean).sort().pop();
    // antes do início do contrato não conta (peças antigas não pesam na nota)
    const cs = inicio ? cs0.filter((c) => !c.data_post || c.data_post >= inicio || c.aberto && c.etapa !== 'Aprovado, falta postar' && c.etapa !== 'Aguardando cliente') : cs0;
    const postados = cs.filter((c) => c.etapa === 'Postado' && c.data_post && c.data_post <= hoje).sort((a, b) => (a.data_post < b.data_post ? 1 : -1));
    const p30 = postados.filter((c) => c.data_post > i30).length;
    const abertos = cs.filter((c) => c.aberto);
    if (!p30 && !abertos.length) continue;
    const semPostar = abertos.filter((c) => c.etapa === 'Aprovado, falta postar');
    const esperando = abertos.filter((c) => c.etapa === 'Aguardando cliente');
    const atrasoPost = semPostar.filter((c) => c.dias_na_etapa > 1).length;
    const maxEsp = Math.max(0, ...esperando.map((c) => c.dias_na_etapa));
    const ig = posts.filter((p) => p.cliente === cli && String(p.data).slice(0, 10) > i30).map((p) => String(p.data).slice(0, 10)).sort().reverse();
    const ig30 = ig.filter((d) => d > i30 && d <= hoje).length;
    const temIg = posts.some((p) => p.cliente === cli);
    const ultimo = [postados[0]?.data_post, ig[0]].filter(Boolean).sort().pop() || null;
    const semPost = ultimo ? difDias(hoje, ultimo) : null;
    const proximos = abertos.filter((c) => c.data_post && c.data_post >= hoje).sort((a, b) => (a.data_post < b.data_post ? -1 : 1));
    // nota de 0 a 100: quanto a Luana está cuidando bem do cliente
    let nota = 100;
    nota -= Math.min(40, atrasoPost * 15);
    nota -= maxEsp > 14 ? 25 : maxEsp > 7 ? 15 : maxEsp > 3 ? 5 : 0;
    nota -= inicio && semPost == null ? 0 : semPost == null ? 20 : semPost > 14 ? 25 : semPost > 7 ? 10 : 0;
    nota = Math.max(0, nota);
    const status = nota >= 80 ? 'Em dia' : nota >= 55 ? 'Atenção' : 'Crítico';
    const igm = (metricas || []).filter((m) => m.cliente === cli && /instagram/i.test(m.rede)).sort((a, b) => (a.mes < b.mes ? 1 : -1));
    const dica = atrasoPost ? `Postar ${atrasoPost === 1 ? 'o aprovado' : 'os ' + atrasoPost + ' aprovados'}`
      : maxEsp > 7 ? 'Cobrar aprovação (ligar)' : maxEsp > 3 ? 'Cobrar aprovação'
      : semPost != null && semPost > 7 ? `Sem post há ${semPost} dias: mostrar o que está em produção`
      : !proximos.length ? 'Sem posts agendados: alinhar pauta' : 'Tudo certo 👏';
    out.push({cliente: cli, nota, status, p30, semPostar: semPostar.length, atrasoPost, esperando: esperando.length, maxEsp, ultimo, semPost,
      inicio, proximo: proximos[0]?.data_post || null, ig: igm[0] || null, igAnterior: igm[1] || null, ig30: temIg ? ig30 : null, dica});
  }
  return out.sort((a, b) => a.nota - b.nota || b.esperando - a.esperando);
}

// =================== GESTÃO (só Cilene) ===================
export const SEMAFORO = (pct) => (pct == null ? 'cinza' : pct >= 40 ? 'ok' : pct >= 25 ? 'warn' : 'bad');
const ATIVO = (c) => c.status !== 'encerrado';

// Estimativa de % do tempo de cada pessoa por cliente, pelo volume de cards dos últimos 30 dias
export function estimarAlocacao(cards, hoje) {
  const i30 = mais(hoje, -30);
  const conta = (filtro) => {
    const m = {};
    for (const c of cards) {
      if (!ehCliente(c.cliente) || !filtro(c)) continue;
      const recente = c.aberto || (c.etapa === 'Postado' && c.data_post && c.data_post > i30 && c.data_post <= hoje);
      if (recente) m[c.cliente] = (m[c.cliente] || 0) + 1;
    }
    const tot = Object.values(m).reduce((a, b) => a + b, 0) || 1;
    return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Math.round(1000 * v / tot) / 10]));
  };
  return {'Débora': conta((c) => c.area === 'Design'), 'Tom': conta((c) => c.area === 'Edição de vídeo'), 'Luana': conta(() => true)};
}

export function rentabilidade({contratos = [], fornecedores = [], alocacao = [], despesas = [], parametros = {}, cards = [], hoje}) {
  const aliq = (parametros.aliquota_simples ?? 0) / 100, hora = parametros.valor_hora_cilene ?? 0;
  const est = estimarAlocacao(cards, hoje);
  const forn = fornecedores.filter((f) => f.ativo !== false);
  // por fornecedor: usa o que foi preenchido à mão; se nada foi preenchido para ele, usa a estimativa do Trello
  const pctDe = {}; const origem = {};
  for (const f of forn) {
    const manual = alocacao.filter((a) => a.fornecedor === f.nome && a.pct != null);
    if (manual.length) { pctDe[f.nome] = Object.fromEntries(manual.map((a) => [a.cliente, +a.pct])); origem[f.nome] = 'manual'; }
    else if (est[f.nome]) { pctDe[f.nome] = est[f.nome]; origem[f.nome] = 'estimativa'; }
    else { pctDe[f.nome] = {}; origem[f.nome] = 'sem rateio'; }
  }
  const horasCilene = Object.fromEntries(alocacao.filter((a) => a.fornecedor === 'Cilene' && a.horas != null).map((a) => [a.cliente, +a.horas]));
  const nomes = [...new Set([...contratos.filter(ATIVO).map((c) => c.cliente), ...Object.values(pctDe).flatMap(Object.keys)])];
  const linhas = nomes.map((cli) => {
    const ct = contratos.find((c) => c.cliente === cli);
    const receita = ct && ATIVO(ct) ? +ct.valor_mes || 0 : 0;
    const imposto = receita * aliq;
    const equipe = forn.map((f) => ({nome: f.nome, pct: pctDe[f.nome][cli] || 0, valor: (+f.valor_mes || 0) * (pctDe[f.nome][cli] || 0) / 100})).filter((x) => x.valor > 0);
    const custoEquipe = equipe.reduce((a, x) => a + x.valor, 0);
    const hc = horasCilene[cli] || 0, custoCilene = hc * hora;
    const extra = +ct?.custo_extra || 0;
    const margemCaixa = receita - imposto - custoEquipe - extra;
    const margem = margemCaixa - custoCilene;
    return {cliente: cli, contrato: ct || null, receita, imposto, equipe, custoEquipe, horasCilene: hc, custoCilene, extra, margemCaixa, margem,
      pct: receita ? Math.round(100 * margem / receita) : null, semHoras: !hc && receita > 0};
  }).sort((a, b) => (a.pct ?? -999) - (b.pct ?? -999));
  const receita = linhas.reduce((a, l) => a + l.receita, 0);
  const totalForn = forn.reduce((a, f) => a + (+f.valor_mes || 0), 0);
  const alocado = linhas.reduce((a, l) => a + l.custoEquipe, 0);
  const fixas = despesas.reduce((a, d) => a + (+d.valor || 0), 0) + (+parametros.parcela_tributaria || 0);
  const impostos = linhas.reduce((a, l) => a + l.imposto, 0), extras = linhas.reduce((a, l) => a + l.extra, 0);
  const lucroCaixa = receita - impostos - totalForn - extras - fixas;
  const horasCil = linhas.reduce((a, l) => a + l.horasCilene, 0);
  return {linhas, origem, resumo: {receita, totalForn, naoAlocado: totalForn - alocado, fixas, impostos, extras, lucroCaixa,
    lucroPct: receita ? Math.round(100 * lucroCaixa / receita) : null, equipePct: receita ? Math.round(100 * totalForn / receita) : null,
    horasCilene: horasCil, valorHorasCilene: horasCil * hora,
    maior: linhas.filter((l) => l.receita).sort((a, b) => b.receita - a.receita)[0] || null}};
}

// Risco de perder o cliente (0 = tranquilo, 100 = saindo)
export function retencao({contratos = [], cards = [], envios = [], reunioes = [], posts = [], hoje, rent, inicios = {}}) {
  return contratos.filter((c) => c.status !== 'encerrado').map((ct) => {
    const cli = ct.cliente; const inicio = inicios[cli] && inicios[cli] <= hoje ? inicios[cli] : null;
    const i30 = [mais(hoje, -30), inicio ? mais(inicio, -1) : null].filter(Boolean).sort().pop();
    const novo = inicio && difDias(hoje, inicio) < 30;
    const cs = cards.filter((c) => c.cliente === cli && (!novo || !c.data_post || c.data_post >= inicio));
    const motivos = []; let r = 0;
    if (ct.status === 'cancelando') { r = 100; motivos.push('Avisou que vai sair'); }
    if (ct.status === 'aviso') { r += 40; motivos.push('Em aviso / renegociação'); }
    if (ct.risco_manual === 'alto') { r += 35; motivos.push('Você marcou risco alto'); } else if (ct.risco_manual === 'medio') { r += 15; motivos.push('Você marcou risco médio'); }
    const rel = envios.filter((e) => e.cliente === cli && e.tipo === 'relatorio').map((e) => String(e.enviado_em).slice(0, 10)).sort().pop();
    const diasRel = rel ? difDias(hoje, rel) : null;
    if (diasRel == null && !novo) { r += 20; motivos.push('Nunca recebeu relatório pelo painel'); } else if (diasRel > 35) { r += 20; motivos.push(`Último relatório há ${diasRel} dias`); }
    const reu = reunioes.filter((x) => x.cliente === cli).map((x) => x.data).sort().pop();
    const diasReu = reu ? difDias(hoje, reu) : null;
    if (diasReu == null || diasReu > 30) { r += 10; motivos.push(diasReu == null ? 'Sem contato registrado' : `Último contato há ${diasReu} dias`); }
    const temIg = posts.some((p) => p.cliente === cli);
    const noAr = posts.filter((p) => p.cliente === cli && String(p.data).slice(0, 10) > i30 && String(p.data).slice(0, 10) <= hoje).length;
    const entregues = temIg ? noAr : cs.filter((c) => c.etapa === 'Postado' && c.data_post > i30 && c.data_post <= hoje).length;
    if (novo) motivos.push(`Contrato novo: conta a partir de ${fmtData(inicio)}`);
    if (temIg && noAr < 8 && !novo) { r += 15; motivos.push(`Só ${noAr} posts no ar no Instagram em 30 dias`); }
    const abertos = cs.filter((c) => c.aberto).length;
    if (!entregues && abertos && !novo) { r += 20; motivos.push('Nenhuma entrega no mês (cliente sente que "não teve nada")'); }
    const atrasos = cs.filter((c) => c.fora_prazo && c.etapa !== 'Aguardando cliente').length;
    if (atrasos >= 3) { r += 15; motivos.push(`${atrasos} atrasos da Mzen`); } else if (atrasos) { r += 5; motivos.push(`${atrasos} ${atrasos === 1 ? 'atraso' : 'atrasos'} da Mzen`); }
    const esp = cs.filter((c) => c.aberto && c.etapa === 'Aguardando cliente');
    const maxEsp = Math.max(0, ...esp.map((c) => c.dias_na_etapa));
    if (maxEsp > 14) { r += 10; motivos.push(`Cliente sem aprovar há ${maxEsp} dias (desengajado?)`); }
    if (ct.renovacao) { const d = difDias(ct.renovacao, hoje); if (d >= 0 && d <= 45) { r += 10; motivos.push(`Renovação em ${d} dias`); } }
    const rr = rent?.linhas.find((l) => l.cliente === cli);
    r = Math.min(100, r);
    const nivel = r >= 60 ? 'Risco' : r >= 30 ? 'Atenção' : 'Saudável';
    const acao = ct.status === 'cancelando' ? 'Entrevista de saída + proposta de reativação em 60 dias'
      : diasRel == null || diasRel > 35 ? 'Mandar o relatório do mês com os números'
      : !entregues && abertos ? 'Mostrar o que está em produção (relatório parcial)'
      : diasReu == null || diasReu > 30 ? 'Marcar uma conversa de 20 min'
      : maxEsp > 14 ? 'Ligar e aprovar em lote'
      : atrasos >= 3 ? 'Resolver os atrasos antes do cliente perceber'
      : r >= 30 ? 'Reunião de alinhamento + entregar algo além do escopo' : 'Manter o ritmo';
    return {cliente: cli, valor: +ct.valor_mes || 0, status: ct.status, risco: r, nivel, motivos, acao, diasRel, diasReu, entregues, atrasos, maxEsp,
      margemPct: rr?.pct ?? null, renovacao: ct.renovacao};
  }).sort((a, b) => b.risco - a.risco || b.valor - a.valor);
}

export const DIARIAS = [['Foto', 700], ['Vídeo', 700], ['Editor', 700], ['Social', 600], ['Assistente', 500]];
export const PRODUTOS = [['Pontual Essencial', 3800], ['Pontual Pro (mesmo dia)', 6500], ['Pontual Premium (multicâmera)', 11500], ['Anual · 4 eventos (mês)', 4000], ['Anual · 8 eventos (mês)', 5500], ['Anual · 12+ eventos (mês)', 7500], ['Avulso', 0]];
export function contaEvento(ev, aliquota = 0) {
  const custo = (ev.custos || []).reduce((a, c) => a + (+c.qtd || 1) * (+c.valor || 0), 0);
  const imposto = (+ev.valor || 0) * aliquota / 100;
  const margem = (+ev.valor || 0) - custo - imposto;
  return {custo, imposto, margem, pct: +ev.valor ? Math.round(100 * margem / ev.valor) : null};
}

// Conferência: o que o Trello diz que foi postado × o que de fato foi ao ar no Instagram (30 dias)
export function conferencia(cards, posts, hoje, inicios = {}) {
  const clis = [...new Set(posts.map((p) => p.cliente))];
  return clis.map((cli) => {
    const i30 = [mais(hoje, -30), inicios[cli] ? mais(inicios[cli], -1) : null].filter(Boolean).sort().pop();
    const ps = posts.filter((p) => p.cliente === cli && String(p.data).slice(0, 10) > i30 && String(p.data).slice(0, 10) <= hoje);
    const tr = cards.filter((c) => c.cliente === cli && c.etapa === 'Postado' && c.data_post && c.data_post > i30 && c.data_post <= hoje);
    const trTipo = grupo(tr, (c) => c.area === 'Design' ? 'Design' : 'Vídeo');
    const igTipo = grupo(ps, (p) => p.tipo || 'Post');
    const semanas = Array.from({length: 4}, (_, i) => { const fim = mais(hoje, -7 * i), ini = mais(fim, -7); return ps.filter((p) => { const d = String(p.data).slice(0, 10); return d > ini && d <= fim; }).length; }).reverse();
    const ultimo = ps.map((p) => String(p.data).slice(0, 10)).sort().pop() || null;
    const inicio = inicios[cli] && inicios[cli] > mais(hoje, -30) ? inicios[cli] : null;
    // compara por DIA (um carrossel ou reels pode ter vários cards de arte no Trello)
    const diasIg = [...new Set(posts.filter((p) => p.cliente === cli && String(p.data).slice(0, 10) > i30).map((p) => String(p.data).slice(0, 10)))];
    const diasTr = [...new Set(tr.map((c) => c.data_post))].sort();
    const perto = (d) => diasIg.some((x) => Math.abs(difDias(x, d)) <= 1);
    const semPost = diasTr.filter((d) => !perto(d));
    const dif = semPost.length;
    const engaj = ps.reduce((a, p) => a + (p.curtidas || 0) + (p.comentarios || 0), 0);
    return {cliente: cli, instagram: ps.length, trello: tr.length, dif, semanas, ultimo, diasSem: ultimo ? difDias(hoje, ultimo) : null,
      porTipoIg: Object.fromEntries(Object.entries(igTipo).map(([k, v]) => [k, v.length])), porTipoTrello: Object.fromEntries(Object.entries(trTipo).map(([k, v]) => [k, v.length])),
      mediaEngaj: ps.length ? Math.round(engaj / ps.length) : null,
      diasTrello: diasTr.length, semPost,
      alerta: semPost.length ? `${semPost.length} ${semPost.length === 1 ? 'dia marcado' : 'dias marcados'} como postado no Trello sem post no Instagram: ${semPost.map(fmtData).join(', ')}`
        : !inicio && ps.length < 8 ? `Só ${ps.length} posts no Instagram em 30 dias (menos de 2 por semana)` : null,
      inicio, posts: ps.sort((a, b) => (a.data < b.data ? 1 : -1))};
  }).sort((a, b) => b.dif - a.dif || a.instagram - b.instagram);
}

// ---------- Fechamento do dia ----------
// O que tinha que ir ao ar hoje (ou já devia ter ido) e se o Instagram confirma
export function previstosDoDia(cards, calendario, posts, hoje) {
  const noArHoje = (cli) => posts.filter((p) => p.cliente === cli && String(p.data).slice(0, 10) === hoje);
  const itens = [];
  for (const c of cards) {
    if (!ehCliente(c.cliente)) continue;
    const hojeCard = c.data_post === hoje && (c.aberto || c.etapa === 'Postado');
    const atrasado = c.aberto && c.etapa === 'Aprovado, falta postar';
    if (!hojeCard && !atrasado) continue;
    itens.push({ref: 'card:' + c.id, cliente: c.cliente, descricao: tituloPeca(c), formato: formatoPeca(c), data: c.data_post, etapa: c.etapa, link: c.link,
      atrasado: atrasado && c.data_post && c.data_post < hoje, aprovado: c.etapa === 'Aprovado, falta postar' || c.etapa === 'Postado'});
  }
  for (const p of calendario) {
    if (String(p.data).slice(0, 10) !== hoje || itens.some((i) => i.cliente === p.cliente && i.data === hoje)) continue;
    itens.push({ref: 'cal:' + p.id, cliente: p.cliente, descricao: p.tema, formato: p.formato, data: hoje, etapa: p.status === 'aprovado' ? 'Aprovado no calendário' : 'Calendário (' + p.status + ')', aprovado: p.status === 'aprovado'});
  }
  for (const i of itens) i.ig = noArHoje(i.cliente).length;
  return itens.sort((a, b) => (b.atrasado - a.atrasado) || a.cliente.localeCompare(b.cliente));
}
export function diario(fechamentos, checkins, posts, cards, calendario, hoje, dias = 14, pessoa = 'Luana') {
  return Array.from({length: dias}, (_, i) => mais(hoje, -i)).filter((d) => { const w = dia(d).getUTCDay(); return w !== 0 && w !== 6; }).map((d) => {
    const f = fechamentos.find((x) => x.data === d && x.pessoa === pessoa) || null;
    const ck = checkins.filter((x) => x.data === d && x.pessoa === pessoa);
    const previstos = cards.filter((c) => ehCliente(c.cliente) && c.data_post === d).length + calendario.filter((p) => String(p.data).slice(0, 10) === d).length;
    const ig = posts.filter((p) => String(p.data).slice(0, 10) === d);
    return {data: d, fechamento: f, postadosDeclarados: ck.filter((x) => x.status === 'postado').length, naoSaiu: ck.filter((x) => x.status === 'nao_saiu').length,
      reagendados: ck.filter((x) => x.status === 'reagendado').length, checkins: ck, previstos, noAr: ig.length, clientesNoAr: [...new Set(ig.map((p) => p.cliente))]};
  });
}

// ---------- Conciliação Trello × Instagram (card a card) ----------
const PALAVRAS_FORA = new Set('para pelo pela com sem que como mais mas por dos das nos nas uma uns umas você voce sua seu suas seus isso essa esse este esta empresa'.split(' '));
const palavras = (s) => new Set(String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !PALAVRAS_FORA.has(w) && !/^\d+$/.test(w)));
const parecido = (a, b) => { const A = palavras(a), B = palavras(b); if (!A.size || !B.size) return 0; let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.min(A.size, B.size); };
const formatoGrupo = (f) => { f = String(f || '').toLowerCase(); return /stor/.test(f) ? 'Stories' : /reel|v[ií]deo/.test(f) ? 'Reels' : /carross/.test(f) ? 'Carrossel' : /est[aá]tic|imagem|arte|post/.test(f) ? 'Imagem' : null; };

export function conciliacao(cards, posts, hoje, {dias = 30, inicios = {}} = {}) {
  const out = [];
  for (const cli of [...new Set(posts.map((p) => p.cliente))]) {
    const ini = [mais(hoje, -dias), inicios[cli] ? mais(inicios[cli], -1) : null].filter(Boolean).sort().pop();
    const ps = posts.filter((p) => p.cliente === cli && String(p.data).slice(0, 10) > ini && String(p.data).slice(0, 10) <= hoje)
      .map((p) => ({...p, dia: String(p.data).slice(0, 10), grupo: formatoGrupo(p.tipo), usados: 0}));
    const cs = cards.filter((c) => c.cliente === cli && c.data_post && c.data_post > ini && c.data_post <= hoje && (c.etapa === 'Postado' || c.etapa === 'Aprovado, falta postar' || c.etapa === 'Agendado'))
      .map((c) => ({card: c, titulo: tituloPeca(c), formato: formatoPeca(c), grupo: formatoGrupo(formatoPeca(c)), soData: !c.titulo && !palavras(tiraData(c.card).replace(new RegExp(cli, 'i'), '')).size}));
    const pares = [];
    for (const c of cs) {
      if (c.grupo === 'Stories') continue;
      for (const p of ps) {
        const d = Math.abs(difDias(p.dia, c.card.data_post));
        const txt = parecido(c.card.card + ' ' + c.titulo + ' ' + (c.card.titulo || ''), p.legenda);
        if (d > 3 && txt < 0.5) continue;
        if (d > 12) continue;
        let s = (d === 0 ? 50 : d === 1 ? 38 : d === 2 ? 22 : d === 3 ? 10 : 0) + Math.round(50 * txt);
        if (c.grupo && p.grupo) s += c.grupo === p.grupo ? 12 : -12;
        if (s >= 45) pares.push({c, p, s, d, txt});
      }
    }
    pares.sort((a, b) => b.s - a.s);
    const casado = new Map();
    for (const x of pares) {
      if (casado.has(x.c)) continue;
      // um carrossel/post pode ter vários cards de arte no mesmo dia; com tema próprio, 1 card por post
      const podeDividir = x.d <= 1 && x.c.soData;
      if (x.p.usados && !podeDividir) continue;
      x.p.usados++; casado.set(x.c, x);
    }
    for (const c of cs) {
      const m = casado.get(c);
      const etapa = c.card.etapa;
      let status, acao;
      if (c.grupo === 'Stories') { status = 'stories'; acao = 'Story não aparece nos dados: confirme no fechamento'; }
      else if (m && etapa === 'Postado') { status = 'conferido'; acao = null; }
      else if (m) { status = 'no_ar_sem_mover'; acao = 'Já está no ar: mover o card para Postados'; }
      else if (etapa === 'Postado') { status = 'postado_sem_post'; acao = 'Marcado como postado, mas não achei no Instagram: confirmar (outra rede? apagado?)'; }
      else if (etapa === 'Agendado') { status = c.card.data_post < hoje ? 'agendado_nao_saiu' : 'agendado'; acao = c.card.data_post < hoje ? 'Agendado e não saiu: conferir o agendamento' : null; }
      else { status = 'aprovado_nao_saiu'; acao = 'Aprovado e não saiu: postar ou reagendar'; }
      out.push({tipo: 'card', cliente: cli, status, acao, card: c.card, titulo: c.titulo, formato: c.formato, data: c.card.data_post,
        post: m?.p || null, confianca: m ? Math.min(100, m.s) : null, motivo: m ? (m.txt >= 0.5 ? 'texto da legenda' : m.d === 0 ? 'mesmo dia e formato' : `data a ${m.d} dia(s)`) : null});
    }
    for (const p of ps) if (!p.usados) out.push({tipo: 'post', cliente: cli, status: 'post_sem_card', acao: 'Saiu no Instagram sem card no Trello (fora do fluxo ou card sem data)', post: p, data: p.dia});
  }
  const resumo = (cli) => { const r = out.filter((x) => !cli || x.cliente === cli); const n = (s) => r.filter((x) => x.status === s).length;
    return {conferido: n('conferido'), postado_sem_post: n('postado_sem_post'), no_ar_sem_mover: n('no_ar_sem_mover'), aprovado_nao_saiu: n('aprovado_nao_saiu') + n('agendado_nao_saiu'), stories: n('stories'), post_sem_card: n('post_sem_card'), agendado: n('agendado'),
      total: r.filter((x) => x.tipo === 'card' && x.status !== 'stories').length}; };
  return {itens: out.sort((a, b) => (a.data < b.data ? 1 : -1)), resumo, clientes: [...new Set(out.map((x) => x.cliente))]};
}

// ---------- Aprovação tácita (48h úteis) ----------
export function diasUteis(de, ate) { let n = 0, d = mais(String(de).slice(0, 10), 1); const fim = String(ate).slice(0, 10); while (d <= fim) { const w = dia(d).getUTCDay(); if (w && w !== 6) n++; d = mais(d, 1); } return n; }
export function mensagemTacita(cliente, cards, contato) {
  const oi = contato ? `Oi, ${contato.split(' ')[0]}!` : 'Oi!';
  return `${oi} Tudo bem? Aqui é a Mzen 💜\n\nAs peças abaixo foram enviadas para aprovação e, como não tivemos retorno no prazo de 48h úteis, seguem aprovadas e entram na programação:\n\n${cards.map((c) => `• ${c.data_post ? fmtData(c.data_post) + ' · ' : ''}${tituloPeca(c)}`).join('\n')}\n\nSe quiser mudar alguma coisa, é só responder aqui até amanhã cedo. Obrigada!`;
}

export const MODELO_BRIEFING = (b) => [
  `Título: ${b.titulo || ''}`, `Cliente: ${b.cliente || ''}`, `Formato: ${b.formato || ''}`, `Data de postagem: ${b.data ? fmtData(b.data) : ''}`, ...(b.entrega ? [`Entrega da arte: ${fmtData(b.entrega)}`] : []),
  `Objetivo: ${b.objetivo || ''}`, '', 'Texto da arte / roteiro:', b.texto || '', '', 'Legenda:', b.legenda || '', '',
  `Referência: ${b.referencia || '—'}`, `Observações: ${b.obs || '—'}`].join('\n');

// ---------- Financeiro do mês: tudo num só lugar ----------
// Entradas: contratos + jobs avulsos + eventos da produtora. Saídas: equipe, fixas, impostos, custos diretos, bônus.
const ATIVO_MES = (c, mes) => c.status !== 'encerrado' && (!c.inicio || String(c.inicio).slice(0, 7) <= mes);
export function financeiroMes({mes, contratos = [], jobs = [], eventos = [], fornecedores = [], despesas = [], parametros = {}, bonus = []}) {
  const aliq = +(parametros.aliquota_simples ?? 0);
  const ct = contratos.filter((c) => ATIVO_MES(c, mes) && +c.valor_mes).map((c) => ({cliente: c.cliente, valor: +c.valor_mes, status: c.status}));
  const js = jobs.filter((j) => String(j.data).slice(0, 7) === mes && !['proposta', 'perdido'].includes(j.status))
    .map((j) => ({...j, valor: +j.valor || 0, custo: +j.custo || 0, lucro: (+j.valor || 0) - (+j.custo || 0) - (+j.valor || 0) * aliq / 100}));
  const evs = eventos.filter((e) => String(e.data || '').slice(0, 7) === mes && ['fechado', 'realizado', 'pago'].includes(e.status))
    .map((e) => ({...e, ...contaEvento(e, aliq)}));
  const rContratos = ct.reduce((a, x) => a + x.valor, 0);
  const rJobs = js.reduce((a, x) => a + x.valor, 0);
  const rEventos = evs.reduce((a, x) => a + (+x.valor || 0), 0);
  const receita = rContratos + rJobs + rEventos;
  const equipe = fornecedores.filter((f) => f.ativo !== false).reduce((a, f) => a + (+f.valor_mes || 0), 0);
  const fixas = despesas.reduce((a, d) => a + (+d.valor || 0), 0) + (+parametros.parcela_tributaria || 0);
  const extras = contratos.filter((c) => ATIVO_MES(c, mes)).reduce((a, c) => a + (+c.custo_extra || 0), 0);
  const rMei = ct.filter((x) => (contratos.find((c) => c.cliente === x.cliente) || {}).conta === 'mei').reduce((a, x) => a + x.valor, 0);
  const impostos = (receita - rMei) * aliq / 100; // o que é faturado pelo MEI (HCX) não paga o Simples da MZen
  const custoJobs = js.reduce((a, x) => a + x.custo, 0), custoEventos = evs.reduce((a, x) => a + x.custo, 0);
  const bonusMes = bonus.filter((b) => b.mes === mes && b.status !== 'sugerido');
  const bonusTotal = bonusMes.reduce((a, b) => a + (+b.valor || 0), 0);
  const antesBonus = receita - impostos - equipe - fixas - extras - custoJobs - custoEventos;
  const resultado = antesBonus - bonusTotal;
  // regra de bônus
  const minimo = receita * (+(parametros.lucro_minimo_pct ?? 20)) / 100;
  const excedente = Math.max(0, antesBonus - minimo);
  const fundo = excedente * (+(parametros.fundo_bonus_pct ?? 30)) / 100;
  const disponivel = Math.max(0, fundo - bonusTotal);
  const com = +(parametros.comissao_job_pct ?? 10);
  const sugestoes = js.filter((j) => j.fechado_por && j.lucro > 0 && !bonus.some((b) => b.job_id === j.id))
    .map((j) => ({job: j, pessoa: j.fechado_por, valor: Math.round(j.lucro * com / 100)}));
  return {mes, entradas: {contratos: ct, jobs: js, eventos: evs, rContratos, rJobs, rEventos, receita},
    saidas: {impostos, equipe, fixas, extras, custoJobs, custoEventos, bonus: bonusTotal}, bonusMes,
    antesBonus, resultado, pct: receita ? Math.round(100 * resultado / receita) : null,
    regra: {minimo, excedente, fundo, disponivel, comissaoPct: com, minimoPct: +(parametros.lucro_minimo_pct ?? 20), fundoPct: +(parametros.fundo_bonus_pct ?? 30)},
    sugestoes, podeBonus: disponivel > 0};
}

// ---------- Insights do relatório: o "e daí" e o "e agora" a partir dos dados de produção, redes e aprovação ----------
const DIAS_SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const pct = (a, b) => (b ? Math.round((100 * (a - b)) / b) : null);
const media = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
const fmtN = (n) => Number(Math.round(n)).toLocaleString('pt-BR');
export function insightsCliente({nome, cards = [], posts = [], metricas = [], calendario = [], hoje, dias = 30}) {
  const ini = mais(hoje, -dias), iniAnt = mais(ini, -dias);
  const cs = cards.filter((c) => c.cliente === nome);
  const ent = cs.filter((c) => postadoEntre(c, ini, hoje)).length, entAnt = cs.filter((c) => postadoEntre(c, iniAnt, ini)).length;
  const dia = (p) => String(p.data).slice(0, 10);
  const inter = (p) => (+p.curtidas || 0) + (+p.comentarios || 0);
  const ps = posts.filter((p) => p.cliente === nome && dia(p) > ini && dia(p) <= hoje);
  const psAnt = posts.filter((p) => p.cliente === nome && dia(p) > iniAnt && dia(p) <= ini);
  const tipoDe = (p) => { const t = String(p.tipo || '').toLowerCase(); return /reel|v[íi]deo/.test(t) ? 'Reels' : /carros|carousel|album/.test(t) ? 'Carrossel' : /imag|image|photo|est[áa]t/.test(t) ? 'Post estático' : p.tipo || 'Outro'; };
  const grupo = (xs, f) => { const g = {}; for (const p of xs) (g[f(p)] ||= []).push(p); return Object.entries(g).map(([k, v]) => ({k, n: v.length, media: media(v.map(inter))})).sort((a, b) => b.media - a.media); };
  const porFormato = grupo(ps, tipoDe);
  const porDia = grupo(ps, (p) => DIAS_SEM[new Date(dia(p) + 'T12:00:00').getDay()]);
  const melhores = ps.slice().sort((a, b) => inter(b) - inter(a)).slice(0, 3).map((p) => ({...p, interacoes: inter(p), formato: tipoDe(p)}));
  const mInter = media(ps.map(inter)), mInterAnt = media(psAnt.map(inter));
  // seguidores: dois últimos meses de cada rede
  const redes = {};
  for (const m of metricas.filter((x) => x.cliente === nome && x.seguidores)) (redes[m.rede] ||= []).push(m);
  const seg = Object.entries(redes).map(([rede, ms]) => { ms.sort((a, b) => (a.mes < b.mes ? -1 : 1)); const u = ms[ms.length - 1], a = ms[ms.length - 2]; return {rede, atual: +u.seguidores, antes: a ? +a.seguidores : null}; });
  // aprovação: do envio do link até a resposta do cliente
  const dec = calendario.filter((p) => p.cliente === nome && p.enviado_em && p.decidido_em && String(p.decidido_em).slice(0, 10) > ini);
  const horas = dec.map((p) => (new Date(p.decidido_em) - new Date(p.enviado_em)) / 36e5).filter((x) => x >= 0);
  const ajustes = dec.filter((p) => p.status === 'ajuste' || (p.comentario_cliente && p.status !== 'aprovado')).length;
  const parados = cs.filter((c) => c.etapa === 'Aguardando cliente' && (c.dias_na_etapa || 0) >= 3);

  const out = [];
  const add = (tipo, titulo, texto) => out.push({tipo, titulo, texto});
  if (ent && entAnt) { const v = pct(ent, entAnt); if (v >= 10) add('bom', `${v}% mais entregas`, `Foram ${ent} peças publicadas, contra ${entAnt} nos ${dias} dias anteriores.`);
    else if (v <= -20) add('atencao', `Ritmo menor que o período anterior`, `Foram ${ent} peças publicadas, contra ${entAnt} nos ${dias} dias anteriores.`); }
  else if (ent) add('bom', `${ent} ${ent === 1 ? 'peça publicada' : 'peças publicadas'}`, `Tudo o que foi ao ar no período está listado abaixo.`);
  for (const s of seg) if (s.antes) { const d = s.atual - s.antes; if (d > 0) add('bom', `+${fmtN(d)} seguidores no ${s.rede}`, `De ${fmtN(s.antes)} para ${fmtN(s.atual)} (${pct(s.atual, s.antes) || '<1'}% de crescimento no mês).`);
    else if (d < 0) add('atencao', `${s.rede} perdeu ${fmtN(-d)} seguidores`, `De ${fmtN(s.antes)} para ${fmtN(s.atual)}. Vale olhar o que saiu do ar e reforçar os formatos que mais engajam.`); }
  if (ps.length >= 3 && psAnt.length >= 3) { const v = pct(mInter, mInterAnt); if (v >= 10) add('bom', `Engajamento por post subiu ${v}%`, `Média de ${fmtN(mInter)} interações por post, contra ${fmtN(mInterAnt)} no período anterior.`);
    else if (v <= -15) add('atencao', `Engajamento por post caiu ${-v}%`, `Média de ${fmtN(mInter)} interações por post, contra ${fmtN(mInterAnt)} no período anterior.`); }
  const fBons = porFormato.filter((f) => f.n >= 3);
  if (fBons.length >= 2 && fBons[0].media > 0) { const a = fBons[0], b = fBons[fBons.length - 1]; const x = b.media ? a.media / b.media : null;
    if (x && x >= 1.3) { add('bom', `${a.k} é o formato que mais engaja`, `${a.k} teve em média ${fmtN(a.media)} interações por post, ${x.toFixed(1).replace('.', ',')}x mais que ${b.k.toLowerCase()} (${fmtN(b.media)}).`);
      add('ideia', `Mais ${a.k.toLowerCase()} no próximo calendário`, `Como ${a.k.toLowerCase()} rende mais, vamos dar mais espaço a esse formato nas próximas semanas.`); } }
  const dBons = porDia.filter((d) => d.n >= 2);
  if (ps.length >= 6 && dBons.length >= 2 && dBons[0].media >= 1.25 * media(ps.map(inter))) add('ideia', `${dBons[0].k[0].toUpperCase() + dBons[0].k.slice(1)} é o melhor dia`, `Os posts de ${dBons[0].k} tiveram em média ${fmtN(dBons[0].media)} interações. Vale guardar esse dia para os conteúdos mais importantes.`);
  if (melhores[0] && melhores[0].interacoes > 0) add('bom', `Post de destaque: ${fmtN(melhores[0].interacoes)} interações`, `${melhores[0].formato} de ${fmtData(dia(melhores[0]))}${melhores[0].legenda ? ': “' + String(melhores[0].legenda).replace(/\s+/g, ' ').slice(0, 90) + (String(melhores[0].legenda).length > 90 ? '…”' : '”') : ''}.`);
  if (horas.length >= 2) { const hm = media(horas);
    if (hm <= 24) add('bom', 'Aprovações rápidas', `As peças foram aprovadas em média ${hm < 1 ? 'em menos de 1 hora' : `em ${Math.round(hm)}h`}. Isso mantém o calendário em dia.`);
    else if (hm > 48) add('ideia', 'Aprovar em até 24h', `Hoje a resposta leva em média ${Math.round(hm / 24)} dias. Aprovando em até 24h, cada peça sai na data planejada.`); }
  if (dec.length >= 3) { const prim = dec.length - ajustes; add(prim / dec.length >= 0.8 ? 'bom' : 'ideia', `${Math.round((100 * prim) / dec.length)}% aprovadas de primeira`,
    prim / dec.length >= 0.8 ? `${prim} de ${dec.length} peças foram aprovadas sem pedido de ajuste.` : `${ajustes} de ${dec.length} peças voltaram para ajuste. Um briefing mais detalhado antes da produção ajuda a acertar de primeira.`); }
  if (parados.length) add('atencao', `${parados.length} ${parados.length === 1 ? 'peça parada' : 'peças paradas'} esperando aprovação`, `Há ${parados.length === 1 ? 'uma peça pronta' : 'peças prontas'} há 3 dias ou mais. Aprovando, elas entram no ar na próxima data livre.`);
  const ordem = {bom: 0, atencao: 1, ideia: 2};
  return {insights: out.sort((a, b) => ordem[a.tipo] - ordem[b.tipo]).slice(0, 8), melhores, porFormato, porDia,
    numeros: {posts: ps.length, mInter, mInterAnt, seg, ent, entAnt, horasAprov: horas.length ? media(horas) : null}};
}

// ---------- Caixa: contas a pagar e a receber do mês, saldo projetado e retiradas dos sócios ----------
// As contas fixas nascem sozinhas de contratos, equipe, despesas fixas, imposto, parcelamento e retiradas.
// O que a Cilene muda (valor, data, pago com comprovante) fica em `lancamentos`, ligado pela mesma `chave`.
const ultimoDia = (mes) => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m, 0)).getUTCDate(); };
export const diaNoMes = (mes, d) => (d ? `${mes}-${String(Math.min(+d, ultimoDia(mes))).padStart(2, '0')}` : null);
const SOCIO = (f) => /s[óo]cio|retirada/i.test(f.funcao || '');
const somaM = (m, n) => { const d = new Date(m + '-01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };

function geradas({mes, contratos = [], fornecedores = [], despesas = [], parametros: p = {}, jobs = [], outras = [], adiant = {}, dasBase = null}) {
  const L = [];
  // contrato cancelando/encerrando: para depois do mês do fim (renovacao)
  const ativo = (c) => c.status !== 'encerrado' && (!c.inicio || String(c.inicio).slice(0, 7) <= mes) && !(['cancelando', 'aviso'].includes(c.status) && c.renovacao && String(c.renovacao).slice(0, 7) < mes);
  for (const c of contratos.filter(ativo)) {
    if (+c.valor_mes > 0) L.push({chave: `cliente:${c.cliente}:${mes}`, tipo: 'entra', categoria: 'cliente', descricao: c.cliente, pessoa: c.cliente, conta: c.conta || 'mzen', vence: diaNoMes(mes, c.dia_recebe), valor: +c.valor_mes,
      nota_dia: c.dia_nota ? diaNoMes(c.dia_recebe && +c.dia_nota > +c.dia_recebe ? somaM(mes, -1) : mes, c.dia_nota) : null, sem_nota: !!c.sem_nota});
    if (+c.custo_extra > 0) L.push({chave: `extra:${c.cliente}:${mes}`, tipo: 'sai', categoria: 'fixa', descricao: c.custo_extra_nome || `Ferramenta do cliente ${c.cliente}`, pessoa: c.cliente, conta: 'mzen', vence: diaNoMes(mes, c.dia_custo_extra), valor: +c.custo_extra});
  }
  for (const j of jobs.filter((j) => !['proposta', 'perdido'].includes(j.status) && String(j.recebe_em || j.data).slice(0, 7) === mes && +j.valor > 0))
  {
    L.push({chave: `job:${j.id}`, tipo: 'entra', categoria: 'avulso', descricao: j.descricao, pessoa: j.cliente, conta: 'mzen', vence: String(j.recebe_em || j.data).slice(0, 10), valor: +j.valor, pagoAuto: j.status === 'recebido'});
    // custo direto do job (fornecedor, impressão, freela): sai no mesmo mês, sem dia até ser definido
    if (+j.custo > 0) L.push({chave: `jobcusto:${j.id}`, tipo: 'sai', categoria: 'avulso', descricao: `Custo do job: ${j.descricao}`, pessoa: j.cliente, conta: 'mzen', vence: null, valor: +j.custo});
  }
  for (const o of outras) L.push({conta: 'mzen', categoria: 'avulso', ...o});
  for (const f of fornecedores.filter((f) => f.ativo !== false && +f.valor_mes > 0)) {
    if (SOCIO(f)) continue;
    L.push({chave: `equipe:${f.nome}:${mes}`, tipo: 'sai', categoria: 'equipe', descricao: f.nome + (f.funcao && f.funcao !== '—' ? ` · ${f.funcao}` : ''), pessoa: f.nome, conta: 'mzen', vence: diaNoMes(mes, f.dia_paga), valor: +f.valor_mes, sem_nota: !!f.sem_nota});
  }
  for (const d of despesas.filter((d) => +d.valor > 0))
    L.push({chave: `fixa:${d.nome}:${mes}`, tipo: 'sai', categoria: 'fixa', descricao: d.nome, conta: 'mzen', vence: diaNoMes(mes, d.dia_vence), valor: +d.valor, sem_nota: !!d.sem_nota});
  // DAS: alíquota efetiva sobre o que entra na conta da MZen no mês (estimativa; o valor da guia pode ser corrigido no lançamento)
  const recMzen = L.filter((x) => x.tipo === 'entra' && x.conta === 'mzen').reduce((s, x) => s + x.valor, 0);
  // o DAS do dia 20 é sobre o faturamento do mês anterior (dasBase); sem ele, estima pelo mês corrente
  const baseDas = dasBase != null ? dasBase : recMzen;
  if (+p.aliquota_simples) L.push({chave: `imposto:das:${mes}`, tipo: 'sai', categoria: 'imposto', descricao: 'Simples Nacional (DAS)', conta: 'mzen', vence: diaNoMes(mes, p.das_dia || 20), valor: Math.round(baseDas * p.aliquota_simples / 100)});
  if (+p.parcela_tributaria) L.push({chave: `parcelamento:${mes}`, tipo: 'sai', categoria: 'parcelamento', descricao: 'Parcelamento tributário', conta: 'mzen', vence: diaNoMes(mes, p.parcelamento_dia), valor: +p.parcela_tributaria});
  // Retiradas combinadas: metade no dia 10 e metade no dia 26 (depois das entradas); o que passou no mês anterior é descontado
  for (const s of socios({fornecedores, parametros: p})) {
    const comb = Math.max(0, s.combinado - (adiant[s.nome] || 0));
    const d1 = p[`retirada_${s.chave}_dia1`] || 10, d2 = p[`retirada_${s.chave}_dia2`] || 26;
    const a = Math.round(comb / 2), b = comb - a;
    if (a) L.push({chave: `retirada:${s.nome}:${mes}:1`, tipo: 'sai', categoria: 'retirada', descricao: `Retirada ${s.nome} (1ª metade)`, pessoa: s.nome, conta: 'mzen', vence: diaNoMes(mes, d1), valor: a});
    if (b) L.push({chave: `retirada:${s.nome}:${mes}:2`, tipo: 'sai', categoria: 'retirada', descricao: `Retirada ${s.nome} (2ª metade)`, pessoa: s.nome, conta: 'mzen', vence: diaNoMes(mes, d2), valor: b});
  }
  return L;
}
export function socios({fornecedores = [], parametros: p = {}}) {
  const xs = fornecedores.filter((f) => f.ativo !== false && SOCIO(f)).map((f) => ({nome: f.nome, chave: f.nome.toLowerCase(), combinado: +f.valor_mes || 0}));
  if (+p.retirada_cilene) xs.push({nome: 'Cilene', chave: 'cilene', combinado: +p.retirada_cilene});
  return xs;
}
// Junta o que nasce sozinho com o que foi lançado/alterado. Situação: pago (só com comprovante) · atrasado · previsto.
export function contasDoMes(args) {
  const {mes, lancamentos = [], hoje} = args;
  const doMes = lancamentos.filter((l) => l.mes === mes);
  const porChave = new Map(doMes.filter((l) => l.chave).map((l) => [l.chave, l]));
  const base = geradas(args).map((g) => { const l = porChave.get(g.chave); porChave.delete(g.chave); return l ? {...g, ...Object.fromEntries(Object.entries(l).filter(([, v]) => v != null)), auto: true} : {...g, auto: true}; });
  const manuais = doMes.filter((l) => !l.chave || porChave.has(l.chave));
  const todas = [...base, ...manuais].filter((x) => x.status !== 'cancelado').map((x) => {
    const pago = x.status === 'pago' || (x.pagoAuto && !x.id);
    const valor = pago && x.valor_pago != null ? +x.valor_pago : +x.valor || 0;
    const situacao = pago ? 'pago' : x.vence && hoje && x.vence < hoje ? 'atrasado' : 'previsto';
    return {...x, mes: x.mes || mes, valor, situacao, data: pago ? x.pago_em || x.vence : x.vence};
  }).sort((a, b) => String(a.data || '9999').localeCompare(String(b.data || '9999')) || (a.tipo === 'entra' ? -1 : 1));
  // Retirada avulsa já feita conta como parte do combinado: abate das parcelas previstas que ainda não saíram
  const res = [];
  for (const c of todas) {
    if (c.categoria === 'retirada' && c.auto && c.situacao !== 'pago') {
      const avulsa = todas.filter((x) => x.categoria === 'retirada' && !x.auto && x.pessoa === c.pessoa && x.situacao === 'pago').reduce((t, x) => t + x.valor, 0);
      const usado = res.filter((x) => x.categoria === 'retirada' && x.auto && x.pessoa === c.pessoa && x.situacao !== 'pago').reduce((t, x) => t + (x.abatido || 0), 0);
      const abate = Math.min(c.valor, Math.max(0, avulsa - usado));
      if (abate) { if (abate === c.valor) { res.push({...c, abatido: abate, valor: 0, oculto: true}); continue; } res.push({...c, abatido: abate, valor: c.valor - abate}); continue; }
    }
    res.push(c);
  }
  return res.filter((c) => !c.oculto);
}
// Faturamento da MZen no mês (o que vira a base do DAS do mês seguinte). O que cai no MEI fica de fora.
export const faturamentoMzen = (contas) => contas.filter((c) => c.tipo === 'entra' && c.conta !== 'mei' && ['cliente', 'avulso'].includes(c.categoria)).reduce((t, c) => t + (+c.valor || 0), 0);
// Quanto cada sócio já tirou, quanto falta e quanto passou do combinado
export function retiradasMes({mes, contas, fornecedores, parametros, adiant = {}}) {
  return socios({fornecedores, parametros}).map((s) => {
    const combinado = Math.max(0, s.combinado - (adiant[s.nome] || 0));
    const tirou = contas.filter((c) => c.categoria === 'retirada' && c.pessoa === s.nome && c.situacao === 'pago').reduce((t, c) => t + c.valor, 0);
    return {...s, combinadoMes: combinado, desconto: adiant[s.nome] || 0, tirou, falta: Math.max(0, combinado - tirou), passou: Math.max(0, tirou - combinado)};
  });
}
// Saldo do caixa dia a dia, a partir do saldo informado (saldo_inicial na data saldo_data, AAAAMMDD)
export function fluxoCaixa({mes, contas, saldoInicial = 0, saldoData, inicioMes}) {
  const fim = `${mes}-${String(ultimoDia(mes)).padStart(2, '0')}`;
  const de = saldoData && saldoData.slice(0, 7) === mes ? saldoData : `${mes}-01`;
  let saldo = saldoData && saldoData.slice(0, 7) === mes ? saldoInicial : inicioMes ?? saldoInicial;
  const conta = contas; // o que cai no MEI (HCX) é transferido para a MZen, então entra no caixa
  const antes = conta.filter((c) => c.situacao !== 'pago' && c.data && c.data < de);
  const semDia = conta.filter((c) => c.situacao !== 'pago' && !c.data);
  const dias = [];
  const sinal = (c) => (c.tipo === 'entra' ? c.valor : -c.valor);
  for (let d = de; d <= fim; d = mais(d, 1)) {
    const doDia = conta.filter((c) => c.data === d && !(c.situacao === 'pago' && saldoData && c.data <= saldoData));
    if (d === fim) doDia.push(...semDia);
    saldo += doDia.reduce((t, c) => t + sinal(c), 0);
    dias.push({dia: d, saldo, entra: doDia.filter((c) => c.tipo === 'entra').reduce((t, c) => t + c.valor, 0), sai: doDia.filter((c) => c.tipo === 'sai').reduce((t, c) => t + c.valor, 0), itens: doDia});
  }
  const menor = dias.reduce((m, x) => (x.saldo < m.saldo ? x : m), dias[0] || {saldo, dia: de});
  return {de, fim, dias, final: saldo, menor, antes, semDia};
}
// Lembretes: vence em até N dias, atrasados (cobrar/pagar) e notas a emitir
// Notas a emitir: entradas de cliente com dia de nota e ainda sem número registrado
export function notasPendentes(contas, hoje) {
  return contas.filter((c) => c.tipo === 'entra' && c.nota_dia && !c.nota_numero && !c.sem_nota)
    .map((c) => ({cliente: c.pessoa || c.descricao, dia: c.nota_dia, valor: c.valor, chave: c.chave, atrasada: c.nota_dia < hoje, item: c}))
    .sort((a, b) => a.dia.localeCompare(b.dia));
}
// Boletos a enviar: toda cobrança de cliente precisa de boleto (tenha nota ou não), até o dia da nota (ou 5 dias antes de vencer)
export function boletosPendentes(contas, hoje) {
  return contas.filter((c) => c.tipo === 'entra' && c.categoria === 'cliente' && c.situacao !== 'pago' && !c.boleto_em && c.vence)
    .map((c) => ({cliente: c.pessoa || c.descricao, dia: c.nota_dia || mais(c.vence, -5), valor: c.valor, chave: c.chave, atrasada: (c.nota_dia || mais(c.vence, -5)) < hoje, item: c}))
    .sort((a, b) => a.dia.localeCompare(b.dia));
}
export function lembretesCaixa({contas, proximas = [], hoje, dias = 2}) {
  const ate = mais(hoje, dias), mes = hoje.slice(0, 7);
  const aberto = contas.filter((c) => c.situacao !== 'pago');
  const notas = notasPendentes([...contas, ...proximas], hoje).filter((n) => n.dia <= ate);
  const boletos = boletosPendentes([...contas, ...proximas], hoje).filter((n) => n.dia <= ate);
  return {
    vencendo: aberto.filter((c) => c.data && c.data >= hoje && c.data <= ate),
    cobrar: aberto.filter((c) => c.tipo === 'entra' && c.situacao === 'atrasado'),
    pagar: aberto.filter((c) => c.tipo === 'sai' && c.situacao === 'atrasado'),
    notas, boletos, semDia: aberto.filter((c) => !c.data)};
}
export {somaM as somaMesL};

// ---------- Conciliação bancária: ler extrato (CSV do Inter, CSV genérico, OFX) e achar o lançamento de cada linha ----------
const numBR = (s) => { const t = String(s ?? '').replace(/[R$\s]/g, ''); if (!t) return null; const n = /,\d{1,2}$/.test(t) ? +t.replace(/\./g, '').replace(',', '.') : +t.replace(/,/g, ''); return Number.isFinite(n) ? n : null; };
const dataBR = (s) => { const m = String(s || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); if (m) return `${m[3]}-${m[2]}-${m[1]}`; const i = String(s || '').match(/(\d{4})-?(\d{2})-?(\d{2})/); return i ? `${i[1]}-${i[2]}-${i[3]}` : null; };
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export function lerExtrato(texto, nomeArquivo = '') {
  const txt = String(texto || '').replace(/^﻿/, '');
  // OFX (BTG e a maioria dos bancos exportam assim)
  if (/<OFX>|<STMTTRN>/i.test(txt)) {
    const linhas = [...txt.matchAll(/<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>)|<\/BANKTRANLIST>)/gi)].map((m) => {
      const tag = (t) => (m[1].match(new RegExp(`<${t}>([^<\\r\\n]*)`, 'i')) || [])[1]?.trim() || '';
      return {data: dataBR(tag('DTPOSTED')), historico: tag('TRNTYPE'), descricao: tag('MEMO') || tag('NAME'), valor: numBR(tag('TRNAMT').replace('.', ',')), saldo: null};
    }).filter((l) => l.data && l.valor);
    const bal = (txt.match(/<LEDGERBAL>[\s\S]*?<BALAMT>([^<\r\n]+)/i) || [])[1];
    return {banco: /btg/i.test(txt + nomeArquivo) ? 'BTG' : 'Banco', linhas, saldoFinal: bal ? numBR(bal.replace('.', ',')) : null};
  }
  const rows = txt.split(/\r?\n/).map((r) => r.split(/;|\t/).map((c) => c.trim().replace(/^"|"$/g, '')));
  const iCab = rows.findIndex((r) => r.some((c) => /^data/i.test(semAcento(c))) && r.some((c) => /valor/i.test(semAcento(c))));
  if (iCab < 0) throw new Error('Não achei as colunas de data e valor neste arquivo. Mande o extrato em CSV ou OFX.');
  const cab = rows[iCab].map(semAcento);
  const col = (re, menos = -1) => cab.findIndex((c, i) => i !== menos && re.test(c));
  const cD = col(/^data/), cV = col(/^valor/), cS = col(/^saldo/), cH = col(/historico|tipo|lancamento$/, cD), cDesc = col(/descri|detalhe|favorecido|nome/);
  const linhas = rows.slice(iCab + 1).filter((r) => r.length > 1 && dataBR(r[cD]) && numBR(r[cV]) != null)
    .map((r) => ({data: dataBR(r[cD]), historico: cH >= 0 ? r[cH] : '', descricao: cDesc >= 0 ? r[cDesc] : '', valor: numBR(r[cV]), saldo: cS >= 0 ? numBR(r[cS]) : null}));
  const banco = /inter/i.test(nomeArquivo) || /Extrato Conta Corrente/i.test(txt.slice(0, 200)) ? 'Inter' : /btg/i.test(nomeArquivo + txt.slice(0, 300)) ? 'BTG' : 'Banco';
  // saldo mais recente: a linha de data mais nova que tem saldo (o Inter lista do mais novo para o mais velho)
  const comSaldo = linhas.filter((l) => l.saldo != null).sort((a, b) => b.data.localeCompare(a.data));
  return {banco, linhas, saldoFinal: comSaldo[0]?.saldo ?? null};
}
// Chave única da linha: o mesmo extrato subido duas vezes não duplica
export function chaveLinha(conta, l, n = 0) { return [conta, l.data, l.valor.toFixed(2), semAcento(l.descricao).slice(0, 40), l.saldo != null ? l.saldo.toFixed(2) : 'n' + n].join('|'); }
// Sugestões: mesmo valor (±1 centavo), mesmo sentido, data até 6 dias de diferença; depois, pelo nome de quem recebeu/pagou
const distDias = (a, b) => Math.abs((Date.parse(a) - Date.parse(b)) / 864e5);
export function sugerirConciliacao(linha, contas, {socios = [], usados = new Set(), ligados = {}} = {}) {
  const tipo = linha.valor > 0 ? 'entra' : 'sai', v = Math.abs(linha.valor), desc = semAcento(`${linha.historico} ${linha.descricao}`);
  // Lançamento que junta várias linhas (ex.: os pix de uma viagem num lançamento só): pago, lançado à mão, perto da data,
  // com saldo livre para esta linha e com o nome da pessoa ou da descrição da linha no texto dele
  const nomeLinha = semAcento(linha.descricao).split(/\s+/).slice(0, 2).join(' ');
  const juntar = contas.filter((c) => c.id && c.tipo === tipo && c.situacao === 'pago' && !c.chave && distDias(c.data || linha.data, linha.data) <= 7
    && (+c.valor_pago || c.valor) - (ligados[c.id] || 0) >= v - 0.01 && (+c.valor_pago || c.valor) - v > 0.01
    && (desc.includes(semAcento(c.pessoa || '~').split(/\s+/)[0]) || (nomeLinha && semAcento(`${c.descricao} ${c.observacoes || ''}`).includes(nomeLinha))));
  const cand = contas.filter((c) => c.tipo === tipo && Math.abs((c.situacao === 'pago' && c.valor_pago != null ? +c.valor_pago : c.valor) - v) < 0.011 && !usados.has(c.id || c.chave))
    .map((c) => ({c, d: distDias(c.data || c.vence || linha.data, linha.data), nome: semAcento(c.pessoa || c.descricao).split(/\s+/)[0]}))
    .filter((x) => x.d <= 6).sort((a, b) => (desc.includes(b.nome) ? -1 : 0) - (desc.includes(a.nome) ? -1 : 0) || a.d - b.d);
  const par = cand[0]?.c || (juntar[0] ? {...juntar[0], juntar: true} : null);
  // sem par: palpite do que é
  let palpite = null;
  const socio = socios.find((s) => desc.includes(semAcento(s.split(' ')[0])));
  if (/aplica|resgate|porquinho|cofrinho|cdb|invest|poupan|transferencia entre contas|mesma titularidade/.test(desc)) palpite = {acao: 'ignorar', motivo: 'Transferência entre contas da MZen'};
  else if (tipo === 'sai' && socio) palpite = {acao: 'criar', categoria: 'retirada', pessoa: socio};
  else if (/darf|das |simples nacional|receita federal/.test(desc)) palpite = {acao: 'criar', categoria: 'imposto'};
  else if (/tarifa|iof|juros|anuidade|manutencao/.test(desc)) palpite = {acao: 'criar', categoria: 'fixa', descricao: 'Tarifa bancária'};
  return {par, outros: cand.slice(1, 4).map((x) => x.c), palpite};
}

export const distDiasApp = (a, b) => Math.abs((Date.parse(a) - Date.parse(b)) / 864e5);

// ---------- Fidelidade: o que de fato aconteceu, além do que está no Trello ----------
// Um card "Aprovado, falta postar" pode já estar no ar e só não ter sido movido no Trello. Prova, em ordem de força:
// 1) um post real no Instagram do cliente entre a véspera e 2 dias depois da data do card; 2) o fechamento do dia da Luana citando o cliente.
const APELIDOS = {FEADUANEIROS: ['fea', 'feaduaneiros'], LABCOMEX: ['labcomex', 'lab comex', 'labcomec'], MONNIKE: ['monnike', 'labcomex', 'lab comex'], FIRST: ['first'], OCANA: ['ocana'],
  TAURI: ['tauri'], ASCENSUS: ['ascensus'], BRACHMANN: ['brachmann'], LEVIDICA: ['levidica', 'leticia', 'letícia'], MOC: ['moc', 'mulheres do comex']};
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const diaSP = (iso) => new Date(new Date(iso).getTime() - 3 * 3600e3).toISOString().slice(0, 10);
const PALAVRAS_VAZIAS = new Set(['para', 'como', 'com', 'que', 'dos', 'das', 'uma', 'por', 'mais', 'sobre', 'entre', 'onde', 'quem', 'precisa']);
const palavrasTitulo = (t) => [...new Set(norm(t).split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !PALAVRAS_VAZIAS.has(w)))];
export function ajustarRealidade(cards, {posts = [], fechamentos = [], hoje}) {
  const usados = new Set();
  const pend = cards.map((c) => (/\d{1,2}\/\d{1,2}/.test(c.cliente || '') ? {...c, cliente: cliente(c.card || c.cliente)} : c)).filter((c) => c.aberto && c.etapa === 'Aprovado, falta postar' && c.data_post && c.data_post <= hoje).sort((a, b) => a.data_post.localeCompare(b.data_post));
  const evid = {};
  for (const c of pend) {
    // e-mail marketing não vai ao Instagram: só vale o fechamento que fala em e-mail
    const ehEmail = /e-?mail|newsletter/i.test(`${c.card || ''} ${c.tipo || ''}`);
    const ehLinkedin = /linkedin|artigo/i.test(`${c.card || ''} ${c.tipo || ''}`);
    // 1) o texto do post repete o título da peça (vale em qualquer data depois da prevista, Instagram ou LinkedIn)
    const tw = palavrasTitulo(c.titulo);
    const porTexto = tw.length >= 3 && posts.find((x) => !usados.has(x.id || x.link) && x.cliente === c.cliente && diaSP(x.data) >= mais(c.data_post, -1)
      && tw.filter((w) => norm(x.legenda).includes(w)).length / tw.length >= 0.6);
    // 2) post da mesma rede perto da data prevista
    const p = porTexto || (ehEmail ? null : posts.find((x) => !usados.has(x.id || x.link) && x.cliente === c.cliente && (x.rede || 'Instagram') === (ehLinkedin ? 'LinkedIn' : 'Instagram')
      && diaSP(x.data) >= mais(c.data_post, -1) && diaSP(x.data) <= mais(c.data_post, 2)));
    if (p) { usados.add(p.id || p.link); evid[c.id] = {fonte: (p.rede || 'Instagram').toLowerCase(), quando: diaSP(p.data), link: p.link}; continue; }
    const nomes = APELIDOS[c.cliente] || [norm(c.cliente)];
    const f = fechamentos.find((x) => /luana/i.test(x.pessoa || 'Luana') && x.data >= c.data_post && x.data <= mais(c.data_post, 2) && nomes.some((n) => norm(x.feito).includes(n))
      && (!ehEmail || /e-?mail/.test(norm(x.feito))));
    if (f) evid[c.id] = {fonte: 'fechamento', quando: f.data};
  }
  return cards.map((c0) => {
    // cliente gravado com a data junto ("11/12 HCX"): refaz pelo nome do card
    const c = /\d{1,2}\/\d{1,2}/.test(c0.cliente || '') ? {...c0, cliente: cliente(c0.card || c0.cliente)} : c0;
    if (evid[c.id]) return {...c, etapa_trello: c.etapa, etapa: 'Postado', aberto: false, fora_prazo: false, trello_desatualizado: true, evidencia: evid[c.id]};
    // data do post já passou há mais de 3 semanas e o card continua esperando: é peça vencida (reagendar ou arquivar), não atraso do dia
    if (c.aberto && ['Aprovado, falta postar', 'Aguardando cliente'].includes(c.etapa) && c.data_post && c.data_post < mais(hoje, -21))
      return {...c, esquecido: true, vencido: true, fora_prazo: false};
    return c;
  });
}

// ---------------- Status único da peça ----------------
// Uma regra só para "em que pé está" cada peça: junta o card do Trello (já ajustado pelo que foi ao ar),
// o item do calendário (link de aprovação), o agendamento e o post. Todas as telas perguntam aqui.
export const ETAPAS_PECA = [
  {k: 'Planejada', cor: 'var(--muted2)', dono: 'Mzen'},
  {k: 'Em produção', cor: 'var(--azul, #3b82f6)', dono: 'Produção'},
  {k: 'Com a Cilene', cor: 'var(--roxo)', dono: 'Cilene'},
  {k: 'Com o cliente', cor: 'var(--warn)', dono: 'Cliente'},
  {k: 'Ajuste', cor: '#ea580c', dono: 'Produção'},
  {k: 'Aprovada sem data', cor: '#0891b2', dono: 'Mzen'},
  {k: 'Agendada', cor: 'var(--ok)', dono: 'Mzen'},
  {k: 'Atrasada', cor: 'var(--bad)', dono: 'Mzen'},
  {k: 'Postada', cor: 'var(--muted)', dono: '—'},
  {k: 'Não vai sair', cor: 'var(--muted2)', dono: '—'},
];
export function statusPeca({card, cal, ag, agora = new Date().toISOString()} = {}) {
  const et = card?.etapa;
  const st = cal?.status;
  const agAtivo = ag && ag.status === 'agendado' ? ag : null;
  if (et === 'Postado' || st === 'publicado' || ag?.status === 'postado') return 'Postada';
  if (ag?.status === 'descartado') return 'Não vai sair';
  if (agAtivo) return agAtivo.quando < agora ? 'Atrasada' : 'Agendada';
  if (st === 'ajuste') return 'Ajuste';
  if (st === 'aprovado' || et === 'Aprovado, falta postar') return 'Aprovada sem data';
  if (st === 'enviado' || et === 'Aguardando cliente') return 'Com o cliente';
  if (et === 'Aprovação interna') return 'Com a Cilene';
  if (et === 'Ajustes') return 'Ajuste';
  if (et === 'Na fila' || et === 'Em produção') return 'Em produção';
  if (card) return card.aberto === false ? 'Postada' : 'Em produção';
  return 'Planejada';
}
// Lista única de peças dos clientes: cards do Trello + itens do calendário sem card, cada uma com o seu status
// post que repete o título da peça (Instagram ou LinkedIn), a partir da véspera da data prevista
function postDaPeca(titulo, cliente, data, posts) {
  const tw = palavrasTitulo(titulo);
  if (tw.length < 3) return null;
  return posts.find((x) => x.cliente === cliente && (!data || diaSP(x.data) >= mais(data, -1)) && tw.filter((w) => norm(x.legenda).includes(w)).length / tw.length >= 0.6) || null;
}
export function pecasDoPainel({cards = [], calendario = [], agendamentos = [], posts = [], agora = new Date().toISOString()} = {}) {
  const calPor = new Map(calendario.map((p) => [String(p.id), p]));
  const agPor = new Map();
  for (const a of [...agendamentos].filter((a) => a.status !== 'cancelado').sort((x, y) => (x.criado_em || '').localeCompare(y.criado_em || '')))
    agPor.set(String(a.ref), a);   // fica o mais recente
  const out = [];
  for (const c of cards) {
    if (!ehCliente(c.cliente)) continue;
    const cal = calPor.get('tr-' + c.id) || null; const ag = agPor.get(String(c.id)) || null;
    out.push({ref: c.id, cliente: c.cliente, titulo: tituloPeca(c), data: c.data_post || cal?.data || null, card: c, cal, ag, etapa: statusPeca({card: c, cal, ag, agora})});
  }
  for (const p of calendario) {
    if (String(p.id).startsWith('tr-') || !ehCliente(p.cliente)) continue;
    const ag = agPor.get(String(p.id)) || null;
    let etapa = statusPeca({cal: p, ag, agora}); let evidencia = null;
    // peça sem card (ex.: artigo do LinkedIn): o post publicado prova que foi ao ar
    if (etapa !== 'Postada' && etapa !== 'Planejada') { const x = postDaPeca(p.tema, p.cliente, p.data, posts); if (x) { etapa = 'Postada'; evidencia = {fonte: (x.rede || 'Instagram').toLowerCase(), quando: diaSP(x.data), link: x.link}; } }
    out.push({ref: p.id, cliente: p.cliente, titulo: p.tema, data: p.data || null, card: null, cal: p, ag, etapa, evidencia});
  }
  return out;
}
