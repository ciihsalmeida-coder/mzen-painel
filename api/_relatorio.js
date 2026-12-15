// Monta o relatório de um cliente a partir do banco (usado pelo e-mail, pelo WhatsApp e pelo link público)
import {db, hojeSP} from './_util.js';
import {relatorioCliente, comPrazo, ajustarRealidade, insightsCliente, mais} from '../assets/logic.js';
import {htmlRelatorio} from '../assets/relatorio-email.js';

export async function montarRelatorio(cliente, {dias = 30, periodo, base, token} = {}) {
  const c = encodeURIComponent(cliente);
  const hoje = hojeSP();
  const desde = mais(hoje, -2 * dias);
  const [cards, itens, redes, [cli], [notas], posts, cal] = await Promise.all([
    db(`cards?cliente=eq.${c}`), db(`checklist_itens?cliente=eq.${c}`), db(`social_metricas?cliente=eq.${c}&order=mes.desc&limit=8`),
    db(`clientes?nome=eq.${c}&select=nome,nome_exibicao`), db(`relatorio_notas?cliente=eq.${c}&periodo=eq.${encodeURIComponent(periodo || hoje.slice(0, 7))}`),
    db(`posts_redes?cliente=eq.${c}&data=gte.${desde}&select=cliente,rede,data,tipo,link,legenda,curtidas,comentarios`).catch(() => []),
    db(`calendario?cliente=eq.${c}&decidido_em=gte.${desde}&select=cliente,status,enviado_em,decidido_em,comentario_cliente`).catch(() => [])]);
  const fech = await db(`fechamentos?data=gte.${desde}&select=data,pessoa,feito`).catch(() => []);
  const cp = ajustarRealidade(comPrazo(cards), {posts, fechamentos: fech, hoje});
  const rel = relatorioCliente(cliente, cp, itens.map((i) => ({...i, feito: !!i.feito})), redes, hoje, +dias);
  rel.ins = insightsCliente({nome: cliente, cards: cp, posts, metricas: redes, calendario: cal, hoje, dias: +dias});
  const html = htmlRelatorio(rel, {nomeExibicao: cli?.nome_exibicao, notas, logoUrl: base ? `${base}/assets/logo.png` : null,
    linkAprovacao: token && rel.aguardando.length ? `${base}/aprovar.html?t=${token}` : null});
  return {rel, html, cli: cli || {nome: cliente}, hoje};
}
