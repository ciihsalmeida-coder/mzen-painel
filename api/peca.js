// Mostra ao cliente a arte anexada no card do Trello, sem ele precisar de conta no Trello.
// GET ?t=TOKEN&c=CARD&a=ANEXO  → só funciona para cards que estão no link de aprovação daquele cliente.
import {db, linkValido, anexosDoCard, trelloAuth} from './_util.js';

const LIMITE = 4.3e6; // limite de resposta da Vercel (~4,5 MB)

export default async function handler(req, res) {
  try {
    const q = new URL(req.url, 'http://x').searchParams;
    const c = q.get('c') || '', a = q.get('a') || '';
    if (!/^[0-9a-f]{24}$/i.test(c) || !/^[0-9a-f]{24}$/i.test(a)) return fim(res, 400, 'Pedido inválido');
    const link = await linkValido(q.get('t'));
    if (!link) return fim(res, 404, 'Link inválido');
    const [peca] = await db(`calendario?id=eq.tr-${c}&cliente=eq.${encodeURIComponent(link.cliente)}&select=id`);
    if (!peca) return fim(res, 404, 'Peça não encontrada');
    const anexo = (await anexosDoCard(c)).find((x) => x.id === a);
    if (!anexo) return fim(res, 404, 'Arquivo não encontrado');

    // imagem: usa a prévia do Trello até ~1600px (mais leve no celular); se não houver, o original
    let url = `https://api.trello.com/1/cards/${c}/attachments/${a}/download/${encodeURIComponent(anexo.name)}`;
    let tipo = anexo.mimeType;
    if (tipo.startsWith('image/')) {
      const pv = (anexo.previews || []).filter((p) => p.width <= 1600 && p.bytes && p.bytes < LIMITE).sort((x, y) => y.width - x.width)[0];
      if (pv && (anexo.bytes > 1.5e6 || !anexo.bytes)) { url = pv.url; tipo = /\.png/i.test(pv.url) ? 'image/png' : 'image/jpeg'; }
    }
    const r = await fetch(url, {headers: trelloAuth(), redirect: 'follow'});
    if (!r.ok) return fim(res, 502, 'Não foi possível abrir o arquivo');
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > LIMITE) return fim(res, 413, 'Arquivo grande demais para a prévia');
    res.statusCode = 200;
    res.setHeader('Content-Type', r.headers.get('content-type') || tipo);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Robots-Tag', 'noindex');
    res.end(buf);
  } catch (e) { fim(res, 500, 'Erro ao abrir o arquivo'); }
}
function fim(res, status, msg) { res.statusCode = status; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.end(msg); }
