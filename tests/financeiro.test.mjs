// Testes das contas que mexem com dinheiro e com os números do painel.
// Rodar: node --test tests/
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {financeiroMes, comPrazo, insightsCliente} from '../assets/logic.js';

const parametros = {aliquota_simples: 10, lucro_minimo_pct: 20, fundo_bonus_pct: 30, comissao_job_pct: 10};

test('entradas somam contratos ativos e jobs do mês (proposta e perdido não contam)', () => {
  const F = financeiroMes({mes: '2026-12', parametros,
    contratos: [{cliente: 'A', valor_mes: 5000, status: 'ativo'}, {cliente: 'B', valor_mes: 0, status: 'ativo'}],
    jobs: [{id: 1, data: '2026-12-03', valor: 1000, custo: 400, status: 'fechado'},
      {id: 2, data: '2026-12-10', valor: 9999, custo: 0, status: 'proposta'},
      {id: 3, data: '2026-11-30', valor: 7777, custo: 0, status: 'fechado'}]});
  assert.equal(F.entradas.rContratos, 5000);
  assert.equal(F.entradas.rJobs, 1000);
  assert.equal(F.entradas.receita, 6000);
  assert.equal(F.saidas.impostos, 600);
});

test('resultado = entradas − impostos − equipe − fixas − custos − bônus', () => {
  const F = financeiroMes({mes: '2026-12', parametros,
    contratos: [{cliente: 'A', valor_mes: 10000, status: 'ativo'}],
    fornecedores: [{nome: 'X', valor_mes: 3000}], despesas: [{valor: 1000}],
    jobs: [{id: 1, data: '2026-12-03', valor: 2000, custo: 500, status: 'fechado'}],
    bonus: [{mes: '2026-12', valor: 250, status: 'a pagar'}]});
  // 12000 − 1200 imposto − 3000 − 1000 − 500 = 6300 antes do bônus
  assert.equal(F.antesBonus, 6300);
  assert.equal(F.resultado, 6050);
});

test('fundo de bônus: 30% do que passa de 20% de lucro, descontando o que já foi dado', () => {
  const F = financeiroMes({mes: '2026-12', parametros,
    contratos: [{cliente: 'A', valor_mes: 10000, status: 'ativo'}],
    bonus: [{mes: '2026-12', valor: 500, status: 'pago'}]});
  // antes do bônus: 10000 − 1000 = 9000; mínimo 2000; excedente 7000; fundo 2100; livre 1600
  assert.equal(F.regra.fundo, 2100);
  assert.equal(F.regra.disponivel, 1600);
});

test('comissão sugerida sai do lucro do job (com imposto) e não repete job já premiado', () => {
  const F = financeiroMes({mes: '2026-12', parametros,
    jobs: [{id: 1, data: '2026-12-03', valor: 9450, custo: 6960, status: 'fechado', fechado_por: 'Luana'},
      {id: 2, data: '2026-12-05', valor: 1000, custo: 0, status: 'fechado', fechado_por: 'Rafael'}],
    bonus: [{mes: '2026-12', valor: 100, job_id: 2, status: 'pago'}]});
  assert.equal(F.sugestoes.length, 1);
  assert.equal(F.sugestoes[0].pessoa, 'Luana');
  assert.equal(F.sugestoes[0].valor, Math.round((9450 - 6960 - 945) * 0.1));
});

test('card parado há mais de 30 dias vira "esquecido" e sai dos atrasos', () => {
  const [velho, normal] = comPrazo([
    {id: 'a', aberto: true, etapa: 'Aprovado, falta postar', dias_na_etapa: 40, area: 'Design'},
    {id: 'b', aberto: true, etapa: 'Aprovado, falta postar', dias_na_etapa: 5, area: 'Design'}]);
  assert.equal(velho.esquecido, true);
  assert.equal(velho.fora_prazo, false);
  assert.equal(normal.esquecido, false);
});

test('insights: compara formatos só com 3 posts ou mais de cada', () => {
  const posts = (tipo, n, curt) => Array.from({length: n}, (_, i) => ({cliente: 'C', tipo, data: `2026-12-0${i + 1}`, curtidas: curt, comentarios: 0}));
  const poucos = insightsCliente({nome: 'C', hoje: '2026-12-09', posts: [...posts('Reels', 2, 100), ...posts('Imagem', 5, 10)]});
  assert.ok(!poucos.insights.some((x) => /formato que mais engaja/.test(x.titulo)));
  const bastante = insightsCliente({nome: 'C', hoje: '2026-12-09', posts: [...posts('Reels', 3, 100), ...posts('Imagem', 5, 10)]});
  assert.ok(bastante.insights.some((x) => /Reels é o formato que mais engaja/.test(x.titulo)));
});

// ---------- Caixa ----------
import {contasDoMes, fluxoCaixa, retiradasMes, lembretesCaixa} from '../assets/logic.js';
const baseCaixa = {
  mes: '2026-12', hoje: '2026-12-10',
  contratos: [{cliente: 'FEAD', valor_mes: 6500, dia_recebe: 10, dia_nota: 5, custo_extra: 1108, dia_custo_extra: 10, status: 'ativo'},
    {cliente: 'HCX', valor_mes: 6750, conta: 'mei', status: 'ativo'}, {cliente: 'TAURI', valor_mes: 5200, dia_recebe: 30, dia_nota: 25, status: 'ativo'}],
  fornecedores: [{nome: 'Tom', valor_mes: 2500, dia_paga: 10}, {nome: 'Rafael', funcao: 'Sócio · Films (retirada)', valor_mes: 3500}],
  despesas: [{nome: 'Coworking', valor: 700}], parametros: {parcela_tributaria: 336.31, parcelamento_dia: 20, retirada_cilene: 1500},
};
test('caixa: contas nascem dos contratos, equipe, parcelamento e retiradas; HCX fica na conta MEI', () => {
  const cs = contasDoMes(baseCaixa);
  assert.equal(cs.find((c) => c.pessoa === 'HCX').conta, 'mei');
  assert.equal(cs.find((c) => c.categoria === 'parcelamento').valor, 336.31);
  assert.equal(cs.filter((c) => c.categoria === 'retirada' && c.pessoa === 'Rafael').reduce((t, c) => t + c.valor, 0), 3500);
  assert.equal(cs.filter((c) => c.pessoa === 'Rafael' && c.categoria === 'equipe').length, 0);
  assert.equal(cs.find((c) => c.descricao === 'Coworking').data, null);
});
test('caixa: só pago com lançamento marcado; atrasado quando a data passou', () => {
  const cs = contasDoMes({...baseCaixa, hoje: '2026-12-11', lancamentos: [{id: 1, chave: 'equipe:Tom:2026-12', mes: '2026-12', status: 'pago', valor_pago: 2500, pago_em: '2026-12-10', comprovante: 'x.pdf'}]});
  assert.equal(cs.find((c) => c.pessoa === 'Tom').situacao, 'pago');
  assert.equal(cs.find((c) => c.pessoa === 'FEAD' && c.tipo === 'entra').situacao, 'atrasado');
});
test('caixa: saldo projetado parte do saldo do dia; HCX sem dia entra no fim do mês', () => {
  const cs = contasDoMes(baseCaixa);
  const f = fluxoCaixa({mes: '2026-12', contas: cs, saldoInicial: 7600, saldoData: '2026-12-10'});
  // 7600 + 6500 + 5200 − 1108 − 2500 − 336,31 − 700 − 3500 − 1500
  assert.equal(Math.round(f.final * 100) / 100, 16405.69);
  assert.ok(f.semDia.some((c) => c.descricao === 'Coworking'));
});
test('caixa: retirada acima do combinado aparece como passou', () => {
  const cs = contasDoMes({...baseCaixa, lancamentos: [{id: 9, mes: '2026-12', tipo: 'sai', categoria: 'retirada', pessoa: 'Rafael', valor: 4000, status: 'pago', pago_em: '2026-12-05', descricao: 'extra'}]});
  const r = retiradasMes({mes: '2026-12', contas: cs, ...baseCaixa}).find((s) => s.nome === 'Rafael');
  assert.equal(r.passou, 500);
  const L2 = lembretesCaixa({contas: cs, hoje: '2026-12-08'});
  assert.ok(L2.vencendo.some((c) => c.pessoa === 'Tom'));
});
test('caixa: retirada avulsa abate as parcelas previstas do sócio (não conta duas vezes)', () => {
  const cs = contasDoMes({...baseCaixa, lancamentos: [{id: 9, mes: '2026-12', tipo: 'sai', categoria: 'retirada', pessoa: 'Rafael', valor: 2000, status: 'pago', pago_em: '2026-12-05', descricao: 'extra'}]});
  const prev = cs.filter((c) => c.pessoa === 'Rafael' && c.situacao !== 'pago').reduce((t, c) => t + c.valor, 0);
  assert.equal(prev, 1500);
});
import {notasPendentes} from '../assets/logic.js';
test('contábil: nota com dia depois do recebimento é do mês anterior; nota com número sai da lista', () => {
  const ct = [{cliente: 'LEV', valor_mes: 833, dia_recebe: 5, dia_nota: 30, status: 'ativo'}, {cliente: 'OC', valor_mes: 2500, dia_recebe: 10, dia_nota: 5, status: 'ativo'}];
  const cs = contasDoMes({mes: '2027-01', hoje: '2026-12-20', contratos: ct, lancamentos: [{id: 1, chave: 'cliente:OC:2027-01', mes: '2027-01', nota_numero: '123'}]});
  const ns = notasPendentes(cs, '2026-12-20');
  assert.deepEqual(ns.map((n) => [n.cliente, n.dia]), [['LEV', '2026-12-30']]);
});
test('caixa: DAS usa a base informada (faturamento do mês anterior)', () => {
  const cs = contasDoMes({...baseCaixa, parametros: {...baseCaixa.parametros, aliquota_simples: 5}, dasBase: 10000});
  assert.equal(cs.find((c) => c.categoria === 'imposto').valor, 500);
});
test('caixa: contrato cancelando para depois do mês do fim', () => {
  const ct = [{cliente: 'MON', valor_mes: 950, dia_recebe: 25, status: 'cancelando', renovacao: '2026-12-31'}];
  assert.equal(contasDoMes({mes: '2026-12', contratos: ct}).length, 1);
  assert.equal(contasDoMes({mes: '2027-01', contratos: ct}).length, 0);
});

// ---------- Conciliação bancária ----------
import {lerExtrato, sugerirConciliacao, chaveLinha} from '../assets/logic.js';
const CSV_INTER = ` Extrato Conta Corrente 
Conta ;450647692
Período ;02/12/2026 a 06/12/2026
Saldo ;2.814,14

Data Lançamento;Histórico;Descrição;Valor;Saldo
06/12/2026;Pix enviado ;Rafael Octavio De Almeida;-50,00;13.474,57
04/12/2026;Pix recebido;Brachmann Worldwide Logistics Ltda;9.450,00;14.304,57
03/12/2026;Pagamento de Título;CENTRAL INTERC VIAGENS LTDA;-1.116,46;5.135,57
`;
test('extrato: lê o CSV do Inter com valores em real', () => {
  const e = lerExtrato(CSV_INTER, 'Extrato.csv');
  assert.equal(e.banco, 'Inter');
  assert.equal(e.linhas.length, 3);
  assert.deepEqual(e.linhas[1], {data: '2026-12-04', historico: 'Pix recebido', descricao: 'Brachmann Worldwide Logistics Ltda', valor: 9450, saldo: 14304.57});
  assert.equal(e.saldoFinal, 13474.57);
  assert.notEqual(chaveLinha('Inter', e.linhas[0]), chaveLinha('Inter', e.linhas[2]));
});
test('extrato: lê OFX', () => {
  const ofx = '<OFX><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261208120000<TRNAMT>-2500.00<MEMO>PIX TOM EDITOR</STMTTRN></BANKTRANLIST><LEDGERBAL><BALAMT>7600.00</LEDGERBAL></OFX>';
  const e = lerExtrato(ofx, 'btg.ofx');
  assert.equal(e.banco, 'BTG'); assert.equal(e.linhas[0].valor, -2500); assert.equal(e.linhas[0].data, '2026-12-08'); assert.equal(e.saldoFinal, 7600);
});
test('extrato: acha o lançamento pelo valor e data; palpita retirada de sócio e transferência', () => {
  const contas = [{chave: 'job:1', tipo: 'entra', valor: 9450, data: '2026-12-03', pessoa: 'BRACHMANN', situacao: 'atrasado'}, {chave: 'x', tipo: 'entra', valor: 9450, data: '2026-12-20', situacao: 'previsto'}];
  assert.equal(sugerirConciliacao({data: '2026-12-04', valor: 9450, descricao: 'Brachmann Worldwide'}, contas).par.chave, 'job:1');
  assert.deepEqual(sugerirConciliacao({data: '2026-12-06', valor: -50, descricao: 'Rafael Octavio De Almeida'}, [], {socios: ['Rafael', 'Cilene']}).palpite, {acao: 'criar', categoria: 'retirada', pessoa: 'Rafael'});
  assert.equal(sugerirConciliacao({data: '2026-12-06', valor: -3000, descricao: 'Aplicação porquinho'}, []).palpite.acao, 'ignorar');
});
test('extrato: pix que já estão somados num lançamento único se juntam a ele (não duplica a retirada)', () => {
  const viagem = {id: 7, tipo: 'sai', categoria: 'retirada', pessoa: 'Rafael', valor: 1321.84, valor_pago: 1321.84, data: '2026-12-06', situacao: 'pago', descricao: 'Viagem a Goiânia', observacoes: 'Pagos direto pelo Inter à Igreja Videira'};
  const s1 = sugerirConciliacao({data: '2026-12-04', valor: -250, descricao: 'Rafael Octavio De Almeida'}, [viagem], {socios: ['Rafael']});
  assert.equal(s1.par.id, 7); assert.equal(s1.par.juntar, true);
  assert.equal(sugerirConciliacao({data: '2026-12-05', valor: -80, descricao: 'Igreja Videira Sao Paulo'}, [viagem]).par.id, 7);
  // sem saldo livre no lançamento: volta a sugerir criar a retirada
  assert.equal(sugerirConciliacao({data: '2026-12-04', valor: -250, descricao: 'Rafael Octavio'}, [viagem], {socios: ['Rafael'], ligados: {7: 1200}}).par, null);
});

// ---------- Fidelidade do painel ----------
import {ajustarRealidade, cliente as clienteDoCard} from '../assets/logic.js';
test('painel: data repetida no nome do card não vira cliente', () => {
  assert.equal(clienteDoCard('11/12 11/12 HCX - Especialização'), 'HCX');
});
test('painel: post no Instagram ou no fechamento da Luana conta como postado; data vencida há 3 semanas sai dos atrasos', () => {
  const cards = [{id: 'a', aberto: true, etapa: 'Aprovado, falta postar', cliente: 'FIRST', data_post: '2026-12-09'},
    {id: 'b', aberto: true, etapa: 'Aprovado, falta postar', cliente: 'LABCOMEX', data_post: '2026-12-08'},
    {id: 'c', aberto: true, etapa: 'Aguardando cliente', cliente: 'OCANA', data_post: '2026-10-13', fora_prazo: true},
    {id: 'd', aberto: true, etapa: 'Aprovado, falta postar', cliente: 'MONNIKE', data_post: '2026-12-12'}];
  const r = Object.fromEntries(ajustarRealidade(cards, {posts: [{id: 1, cliente: 'FIRST', data: '2026-12-09T21:05:00Z'}],
    fechamentos: [{pessoa: 'Luana', data: '2026-12-08', feito: 'subiu post ocana, labcomex e moc'}], hoje: '2026-12-15'}).map((c) => [c.id, c]));
  assert.equal(r.a.evidencia.fonte, 'instagram'); assert.equal(r.a.etapa, 'Postado');
  assert.equal(r.b.evidencia.fonte, 'fechamento');
  assert.equal(r.c.vencido, true); assert.equal(r.c.fora_prazo, false);
  assert.equal(r.d.etapa, 'Aprovado, falta postar');
});
test('painel: card de e-mail não é confirmado por post do Instagram', () => {
  const [c] = ajustarRealidade([{id: 'e', aberto: true, etapa: 'Aprovado, falta postar', cliente: 'FIRST', card: '19/11 FIRST · E-mail - Incoterms', data_post: '2026-12-09'}],
    {posts: [{id: 1, cliente: 'FIRST', data: '2026-12-09T21:05:00Z'}], fechamentos: [], hoje: '2026-12-10'});
  assert.equal(c.etapa, 'Aprovado, falta postar');
});

test('fidelidade: artigo postado no LinkedIn em outra data é reconhecido pelo título', async () => {
  const L = await import('../assets/logic.js');
  const cards = [{id: 'a', cliente: 'FEADUANEIROS', card: '11/11 FEADUANEIROS', tipo: 'Estático', titulo: 'DUIMP: o sistema muda, a responsabilidade técnica fica', etapa: 'Aprovado, falta postar', aberto: true, data_post: '2026-11-11'},
    {id: 'b', cliente: 'FEADUANEIROS', card: '14/12 FEADUANEIROS', titulo: 'Porto e aeroporto: onde a carga espera', etapa: 'Aprovado, falta postar', aberto: true, data_post: '2026-12-14'}];
  const posts = [{id: 'li-1', cliente: 'FEADUANEIROS', rede: 'LinkedIn', data: '2026-12-15T13:00:00Z', link: 'x', legenda: 'No artigo "O sistema muda, a responsabilidade técnica fica", Rita Fernandes fala sobre o papel do despachante'}];
  const r = L.ajustarRealidade(cards, {posts, fechamentos: [], hoje: '2026-12-15'});
  assert.equal(r[0].etapa, 'Postado'); assert.equal(r[0].evidencia.fonte, 'linkedin');
  assert.equal(r[1].etapa, 'Aprovado, falta postar');   // post do LinkedIn não marca peça de Instagram por data
});

test('status único: cada fonte leva à etapa certa e o Trello atrasado não engana', async () => {
  const {statusPeca, pecasDoPainel} = await import('../assets/logic.js');
  const agora = '2026-12-21T15:00:00.000Z';
  const card = (etapa, extra = {}) => ({id: 'c1', cliente: 'FIRST', card: '22/12 FIRST', etapa, aberto: etapa !== 'Postado', ...extra});
  assert.equal(statusPeca({card: card('Na fila')}), 'Em produção');
  assert.equal(statusPeca({card: card('Aprovação interna')}), 'Com a Cilene');
  assert.equal(statusPeca({card: card('Aguardando cliente'), cal: {status: 'enviado'}}), 'Com o cliente');
  assert.equal(statusPeca({card: card('Aguardando cliente'), cal: {status: 'aprovado'}}), 'Aprovada sem data');   // 48h ou link: Trello ainda não andou
  assert.equal(statusPeca({card: card('Aprovado, falta postar'), cal: {status: 'enviado'}}), 'Aprovada sem data'); // aprovou no quadro dele
  assert.equal(statusPeca({card: card('Ajustes'), cal: {status: 'ajuste'}}), 'Ajuste');
  assert.equal(statusPeca({card: card('Aprovado, falta postar'), ag: {status: 'agendado', quando: '2026-12-22T14:30:00.000Z'}, agora}), 'Agendada');
  assert.equal(statusPeca({card: card('Aprovado, falta postar'), ag: {status: 'agendado', quando: '2026-12-20T14:30:00.000Z'}, agora}), 'Atrasada');
  assert.equal(statusPeca({card: card('Aprovado, falta postar'), ag: {status: 'postado', quando: '2026-12-20T14:30:00.000Z'}, agora}), 'Postada');
  assert.equal(statusPeca({card: card('Postado'), cal: {status: 'ajuste'}}), 'Postada');   // foi ao ar: vale o real
  assert.equal(statusPeca({cal: {status: 'rascunho'}}), 'Planejada');
  const ps = pecasDoPainel({agora, cards: [card('Aguardando cliente'), {id: 'x', cliente: 'OUTROS', etapa: 'Na fila', aberto: true}],
    calendario: [{id: 'tr-c1', cliente: 'FIRST', status: 'aprovado'}, {id: 'k9', cliente: 'FIRST', status: 'aprovado', tema: 'Artigo', data: '2026-12-23'}],
    agendamentos: [{ref: 'k9', status: 'cancelado', quando: '2026-12-23T12:00:00Z'}, {ref: 'k9', status: 'agendado', quando: '2026-12-23T13:00:00Z', criado_em: '2026-12-21'}]});
  assert.deepEqual(ps.map((p) => [p.ref, p.etapa]), [['c1', 'Aprovada sem data'], ['k9', 'Agendada']]);   // peça genérica fora; cancelado ignorado
});

test('status único: artigo sem card vira Postada quando o post do LinkedIn repete o título', async () => {
  const {pecasDoPainel} = await import('../assets/logic.js');
  const ps = pecasDoPainel({calendario: [{id: 'a1', cliente: 'FEADUANEIROS', status: 'aprovado', tema: 'DUIMP: o sistema muda, a responsabilidade técnica fica', data: '2026-12-07'}],
    posts: [{cliente: 'FEADUANEIROS', rede: 'LinkedIn', data: '2026-12-15T13:00:00Z', link: 'L', legenda: 'No artigo "O sistema muda, a responsabilidade técnica fica", Rita Fernandes'}]});
  assert.equal(ps[0].etapa, 'Postada'); assert.equal(ps[0].evidencia.fonte, 'linkedin');
});
