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
