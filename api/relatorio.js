// Relatório do cliente aberto pelo link (sem login): /api/relatorio?t=TOKEN
import {db, baseUrl, json} from './_util.js';
import {montarRelatorio} from './_relatorio.js';

export default async function handler(req, res) {
  try {
    const t0 = new URL(req.url, 'http://x').searchParams.get('t') || '';
    const t = (t0.match(/[A-Za-z0-9_-]{20,}/) || [t0])[0];
    if (!t || !/^[A-Za-z0-9_-]{20,80}$/.test(t)) return json(res, 404, {erro: 'Link inválido'});
    const [link] = await db(`links_aprovacao?token=eq.${t}&ativo=eq.true&select=cliente`);
    if (!link) return json(res, 404, {erro: 'Link inválido ou desativado'});
    const {html} = await montarRelatorio(link.cliente, {base: baseUrl(req), token: t});
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Robots-Tag', 'noindex');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.end(html.replace('<head>', '<head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Relatório Mzen</title>'));
  } catch (e) { json(res, 500, {erro: e.message}); }
}
