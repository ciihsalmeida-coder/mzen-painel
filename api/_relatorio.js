// Monta o relatório de um cliente a partir do banco (usado pelo e-mail, pelo WhatsApp e pelo link público)
import {db, hojeSP} from './_util.js';
import {relatorioCliente, comPrazo} from '../assets/logic.js';
import {htmlRelatorio} from '../assets/relatorio-email.js';

export async function montarRelatorio(cliente, {dias = 30, periodo, base, token} = {}) {
  const c = encodeURIComponent(cliente);
  const hoje = hojeSP();
  const [cards, itens, redes, [cli], [notas]] = await Promise.all([
    db(`cards?cliente=eq.${c}`), db(`checklist_itens?cliente=eq.${c}`), db(`social_metricas?cliente=eq.${c}&order=mes.desc&limit=8`),
    db(`clientes?nome=eq.${c}`), db(`relatorio_notas?cliente=eq.${c}&periodo=eq.${encodeURIComponent(periodo || hoje.slice(0, 7))}`)]);
  const rel = relatorioCliente(cliente, comPrazo(cards), itens.map((i) => ({...i, feito: !!i.feito})), redes, hoje, +dias);
  const html = htmlRelatorio(rel, {nomeExibicao: cli?.nome_exibicao, notas, logoUrl: base ? `${base}/assets/logo.png` : null,
    linkAprovacao: token && rel.aguardando.length ? `${base}/aprovar.html?t=${token}` : null});
  return {rel, html, cli: cli || {nome: cliente}, hoje};
}
