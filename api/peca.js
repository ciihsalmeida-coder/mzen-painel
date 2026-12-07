// Mostra ao cliente a arte anexada no card do Trello, sem ele precisar de conta no Trello.
// GET ?t=TOKEN&c=CARD&a=ANEXO  → só funciona para cards que estão no link de aprovação daquele cliente.
import {db, linkValido, anexosDoCard, baixarAnexo} from './_util.js';


export default async function handler(req, res) {
  try {
    const q = new URL(req.url, 'http://x').searchParams;
    const c = q.get('c') || '', a = q.get('a') || '';
    if (!/^[0-9a-f]{24}$/i.test(c) || !/^[0-9a-f]{24}$/i.test(a)) return fim(res, 400, 'Pedido inválido');
    const link = await linkValido(q.get('t'));
    if (!link) return fim(res, 404, 'Link inválido');
    const [peca] = await db(`calendario?id=eq.tr-${c}&cliente=eq.${encodeURIComponent(link.cliente)}&select=id`);
    if (!peca) return fim(res, 404, 'Peça não encontrada');

    const r = await baixarAnexo(c, a);
    if (!r) return fim(res, 502, 'Não foi possível abrir o arquivo');
    if (r.grande) return fim(res, 413, 'Arquivo grande demais para a prévia');
    const buf = r.buf, tipo = r.tipo;
    res.statusCode = 200;
    res.setHeader('Content-Type', tipo);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Robots-Tag', 'noindex');
    res.end(buf);
  } catch (e) { fim(res, 500, 'Erro ao abrir o arquivo'); }
}
function fim(res, status, msg) { res.statusCode = status; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.end(msg); }
