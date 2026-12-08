// HTML do relatório do cliente para e-mail (tabelas e estilos inline, compatível com Gmail e Outlook)
import {fmtData, tituloPeca, ETAPA_CLIENTE} from './logic.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const num = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR'));

export function htmlRelatorio(rel, {nomeExibicao, notas, logoUrl, linkAprovacao} = {}) {
  const nome = esc(nomeExibicao || rel.cliente);
  const kpi = (v, r, cor) => `<td width="25%" style="padding:6px"><div style="border:1px solid #ECEAF5;border-top:3px solid ${cor};border-radius:10px;padding:14px 10px;text-align:center">
    <div style="font-size:28px;font-weight:700;color:#1b1b1f">${v}</div><div style="font-size:12px;color:#6b6b76;margin-top:2px">${r}</div></div></td>`;
  const lista = (itens, cols) => itens.length ? `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${itens.map((i) =>
    `<tr>${cols.map((c, k) => `<td style="padding:8px 0;border-bottom:1px solid #F0EEF7;${k ? 'color:#1b1b1f' : 'color:#6b6b76;width:58px'}">${c(i)}</td>`).join('')}</tr>`).join('')}</table>`
    : '<p style="color:#6b6b76;font-size:14px">Nada neste período.</p>';
  const sec = (t, html) => `<tr><td style="padding:22px 28px 0"><h3 style="margin:0 0 8px;font-size:16px;color:#1b1b1f"><span style="display:inline-block;width:4px;height:14px;background:#7B2BE9;border-radius:2px;margin-right:8px;vertical-align:-1px"></span>${t}</h3>${html}</td></tr>`;
  const redes = rel.redes.length ? `<table width="100%" style="font-size:14px">${rel.redes.map((m) => `<tr><td style="padding:6px 0"><b>${esc(m.rede)}</b> (${fmtData(m.mes).slice(3)})</td>
    <td style="text-align:right">${num(m.seguidores)} seguidores · ${num(m.alcance)} de alcance · ${num(m.engajamento)} interações</td></tr>`).join('')}</table>` : '';
  const I = rel.ins || {insights: [], melhores: [], porFormato: []};
  const COR = {bom: ['#E7F6EE', '#0F6B3E', 'Resultado'], atencao: ['#FDF1DC', '#8A4B00', 'Atenção'], ideia: ['#F3EEFE', '#5B1FC0', 'Próximo passo']};
  const insights = I.insights.length ? `<table width="100%" cellpadding="0" cellspacing="0">${I.insights.map((x) => `<tr><td style="padding:0 0 8px"><div style="background:${COR[x.tipo][0]};border-radius:10px;padding:12px 14px">
    <div style="font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${COR[x.tipo][1]}">${COR[x.tipo][2]}</div>
    <div style="font-size:15px;font-weight:700;color:#1b1b1f;margin-top:2px">${esc(x.titulo)}</div><div style="font-size:14px;line-height:1.5;color:#3a3a44;margin-top:2px">${esc(x.texto)}</div></div></td></tr>`).join('')}</table>` : '';
  const maxF = Math.max(1, ...I.porFormato.map((f) => f.media));
  const formatos = I.porFormato.length >= 2 ? `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${I.porFormato.map((f) => `<tr>
    <td style="padding:6px 0;width:130px;color:#1b1b1f">${esc(f.k)} <span style="color:#8b8b96">(${f.n})</span></td>
    <td style="padding:6px 8px"><div style="background:#F0EEF7;border-radius:99px;height:10px"><div style="background:#7B2BE9;border-radius:99px;height:10px;width:${Math.max(4, Math.round((100 * f.media) / maxF))}%"></div></div></td>
    <td style="padding:6px 0;width:90px;text-align:right;color:#1b1b1f"><b>${num(Math.round(f.media))}</b> <span style="color:#8b8b96;font-size:12px">por post</span></td></tr>`).join('')}</table>` : '';
  const melhores = I.melhores.filter((p) => p.interacoes > 0).length ? `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${I.melhores.filter((p) => p.interacoes > 0).map((p, k) => `<tr>
    <td style="padding:8px 0;border-bottom:1px solid #F0EEF7;width:28px;color:#7B2BE9;font-weight:700">${k + 1}º</td>
    <td style="padding:8px 0;border-bottom:1px solid #F0EEF7;color:#1b1b1f">${p.link ? `<a href="${esc(p.link)}" style="color:#1b1b1f">` : ''}${esc(String(p.legenda || p.formato).replace(/\s+/g, ' ').slice(0, 80))}${p.link ? '</a>' : ''}
      <div style="font-size:12px;color:#8b8b96">${esc(p.formato)} · ${fmtData(String(p.data).slice(0, 10))}</div></td>
    <td style="padding:8px 0;border-bottom:1px solid #F0EEF7;text-align:right;white-space:nowrap"><b>${num(p.interacoes)}</b> <span style="color:#8b8b96;font-size:12px">interações</span></td></tr>`).join('')}</table>` : '';
  return `<!doctype html><html><body style="margin:0;background:#F6F5FB;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#F6F5FB;padding:24px 0"><tr><td align="center">
  <table width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:#fff;border-radius:14px;overflow:hidden">
    <tr><td style="height:6px;background:#7B2BE9"></td></tr>
    <tr><td style="padding:24px 28px 0">
      <table width="100%"><tr><td><div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#7B2BE9;font-weight:700">Relatório de trabalho</div>
        <div style="font-size:26px;font-weight:700;color:#1b1b1f;margin-top:4px">${nome}</div>
        <div style="font-size:13px;color:#6b6b76;margin-top:2px">${fmtData(rel.inicio)} a ${fmtData(rel.fim)}</div></td>
        ${logoUrl ? `<td align="right"><img src="${logoUrl}" alt="Mzen" height="36" style="height:36px"></td>` : ''}</tr></table></td></tr>
    <tr><td style="padding:18px 28px 0"><div style="background:#F3EEFE;border-radius:10px;padding:14px 16px;font-size:15px;line-height:1.5;color:#1b1b1f">
      Neste período a Mzen entregou <b>${rel.entregues.length} peças</b> para você${rel.videos ? ` (${rel.videos} ${rel.videos === 1 ? 'vídeo' : 'vídeos'} e ${rel.design} de design)` : ''} e registrou <b>${rel.acoes.length} ${rel.acoes.length === 1 ? 'ação' : 'ações'} de acompanhamento</b>.
      ${rel.aguardando.length ? ` <b>${rel.aguardando.length} ${rel.aguardando.length === 1 ? 'peça está pronta' : 'peças estão prontas'}</b> esperando a sua aprovação para publicar.` : ''}</div></td></tr>
    <tr><td style="padding:12px 22px 0"><table width="100%" cellpadding="0" cellspacing="0"><tr>
      ${kpi(rel.entregues.length, 'peças entregues', '#7B2BE9')}${kpi(rel.producao.length, 'em produção', '#4A78E2')}${kpi(rel.aguardando.length, 'esperando você', '#F5A524')}${kpi(rel.acoes.length, 'ações da equipe', '#2DB7E0')}</tr></table></td></tr>
    ${insights ? sec('O que os números dizem', insights) : ''}
    ${melhores ? sec('Posts que mais engajaram', melhores) : ''}
    ${formatos ? sec('Engajamento por formato', formatos) : ''}
    ${notas?.destaques ? sec('Destaques do período', `<p style="font-size:14px;line-height:1.6;color:#1b1b1f;white-space:pre-line;margin:0">${esc(notas.destaques)}</p>`) : ''}
    ${rel.formatos.length ? sec('O que foi entregue', `<p style="font-size:14px;margin:0;color:#1b1b1f">${rel.formatos.map(([f, n]) => `<span style="display:inline-block;background:#F3EEFE;color:#5B1FC0;border-radius:99px;padding:4px 10px;margin:0 6px 6px 0">${esc(f)} · <b>${n}</b></span>`).join('')}</p>`) : ''}
    ${rel.aguardando.length ? sec('Esperando a sua aprovação', lista(rel.aguardando, [(c) => fmtData(c.data_post), (c) => esc(tituloPeca(c))]) +
      (linkAprovacao ? `<p style="margin:14px 0 0"><a href="${linkAprovacao}" style="background:#7B2BE9;color:#fff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px">Aprovar agora</a></p>` : '')) : ''}
    ${sec('Entregue', lista(rel.entregues.slice(0, 25), [(c) => fmtData(c.data_post), (c) => esc(tituloPeca(c))]))}
    ${rel.producao.length ? sec('Em produção', lista(rel.producao.slice(0, 15), [(c) => esc(ETAPA_CLIENTE[c.etapa] || c.etapa), (c) => esc(tituloPeca(c))])) : ''}
    ${rel.acoes.length ? sec('Ações da equipe', lista(rel.acoes.slice(0, 15), [(i) => fmtData(i.data), (i) => esc(i.tarefa)])) : ''}
    ${redes ? sec('Resultados nas redes', redes) : ''}
    ${notas?.proximos ? sec('Próximos passos', `<p style="font-size:14px;line-height:1.6;color:#1b1b1f;white-space:pre-line;margin:0">${esc(notas.proximos)}</p>`) : ''}
    <tr><td style="padding:26px 28px 24px"><div style="border-top:1px solid #ECEAF5;padding-top:14px;font-size:12px;color:#8b8b96">Relatório preparado pela Mzen Marketing com os registros de produção da equipe e os números das redes. Dúvidas? É só responder este e-mail.</div></td></tr>
  </table></td></tr></table></body></html>`;
}
