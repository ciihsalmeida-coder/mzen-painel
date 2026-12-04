// Relatório do dia da Luana: o que estava previsto, o que ela declarou e o que o Instagram confirma.
import {db, esc} from './_util.js';
import {previstosDoDia, fmtData} from '../assets/logic.js';

const ST = {postado: ['✅', 'Postado'], reagendado: ['⏭️', 'Reagendado'], nao_saiu: ['❌', 'Não saiu']};

export async function montarDiario(hoje, pessoa = 'Luana', cardsJa) {
  const [f, ck, posts, cards, cal, clientes, recs] = await Promise.all([
    db(`fechamentos?data=eq.${hoje}&pessoa=eq.${encodeURIComponent(pessoa)}&select=*`),
    db(`checkins?data=eq.${hoje}&pessoa=eq.${encodeURIComponent(pessoa)}&select=*`),
    db(`posts_redes?data=gte.${hoje}T00:00:00-03:00&select=cliente,data,tipo,link,legenda`).catch(() => []),
    cardsJa ? Promise.resolve(cardsJa) : db('cards?select=*'),
    db(`calendario?data=eq.${hoje}&select=*`).catch(() => []),
    db('clientes?select=nome,nome_exibicao'),
    db(`recados?para=eq.gestao&criado_em=gte.${hoje}T00:00:00-03:00&select=texto,criado_em&order=criado_em.asc`).catch(() => [])]);
  const nome = (c) => clientes.find((x) => x.nome === c)?.nome_exibicao || c;
  const prev = previstosDoDia(cards, cal, posts.filter((p) => String(p.data).slice(0, 10) === hoje || true), hoje);
  const fech = f[0] || null;
  const linhas = prev.map((i) => {
    const c = ck.find((x) => x.ref === i.ref);
    const ig = posts.some((p) => p.cliente === i.cliente);
    const st = c ? ST[c.status] : ['⚪', 'Sem resposta'];
    const confere = c?.status === 'postado' && !ig ? ' <b style="color:#E5484D">(Instagram ainda não mostra)</b>' : ig ? ' <span style="color:#17A673">(no ar no Instagram)</span>' : '';
    return `<tr><td style="padding:6px 8px;border-bottom:1px solid #eee">${st[0]} ${st[1]}</td><td style="padding:6px 8px;border-bottom:1px solid #eee"><b>${esc(nome(i.cliente))}</b> · ${esc(i.formato || '')}${i.atrasado ? ' <span style="color:#E5484D">· atrasado desde ' + fmtData(i.data) + '</span>' : ''}<br><span style="color:#6B6880">${esc(i.descricao || '')}</span>${c?.nota ? '<br><i>' + esc(c.nota) + '</i>' : ''}${c?.link ? ' · <a href="' + esc(c.link) + '">link</a>' : ''}${confere}</td></tr>`;
  }).join('');
  const declarados = ck.filter((x) => x.status === 'postado').length;
  const semResp = prev.filter((i) => !ck.some((x) => x.ref === i.ref)).length;
  const clientesNoAr = [...new Set(posts.map((p) => nome(p.cliente)))];
  const resumo = !fech ? '⚠️ A Luana NÃO enviou o fechamento do dia.' : `Fechamento enviado às ${new Date(fech.enviado_em).toLocaleTimeString('pt-BR', {timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit'})}.`;
  const bloco = (t, x) => (x ? `<p style="margin:10px 0 4px;font-weight:700">${t}</p><p style="margin:0;white-space:pre-wrap">${esc(x)}</p>` : '');
  const html = `<div style="font-family:Arial,sans-serif;max-width:640px;color:#17151F">
    <h2 style="margin:0 0 4px">Diário da Luana · ${fmtData(hoje)}</h2>
    <p style="margin:0 0 12px;color:${fech ? '#17A673' : '#E5484D'};font-weight:700">${resumo}</p>
    <p style="margin:0 0 12px">${prev.length} peças previstas ou atrasadas · ${declarados} declaradas como postadas · ${semResp} sem resposta · Instagram mostra posts hoje de: ${clientesNoAr.length ? esc(clientesNoAr.join(', ')) : 'nenhum cliente conectado'}.</p>
    ${prev.length ? `<table style="border-collapse:collapse;width:100%;font-size:14px">${linhas}</table>` : '<p>Nada previsto para hoje.</p>'}
    ${fech?.obs ? `<div style="margin:14px 0;padding:10px 12px;background:#F3ECFE;border-left:3px solid #7B2BE9;border-radius:6px"><b>Anotações da ${esc(pessoa)} para você</b><p style="margin:6px 0 0;white-space:pre-wrap">${esc(fech.obs)}</p></div>` : ''}
    ${recs.length ? `<p style="margin:10px 0 4px;font-weight:700">Recados que ela mandou hoje</p>${recs.map((r) => `<p style="margin:0 0 6px">${new Date(r.criado_em).toLocaleTimeString('pt-BR', {timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit'})} · ${esc(r.texto)}</p>`).join('')}` : ''}
    ${fech ? bloco('O que fiz hoje', fech.feito) + bloco('O que travou', fech.bloqueios) + bloco('Prioridade de amanhã', fech.amanha) : ''}
    <p style="margin-top:16px;font-size:12px;color:#6B6880">O Instagram é lido pelo Windsor e pode atrasar algumas horas. A conferência final sai no aviso da manhã.</p></div>`;
  return {html, enviado: !!fech, previstos: prev.length, declarados, semResp, obs: !!fech?.obs};
}
