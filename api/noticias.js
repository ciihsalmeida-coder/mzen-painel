// Radar Comex: notícias recentes de comércio exterior (Google Notícias, RSS público).
// Cache de 1 hora na Vercel para não bater no Google a cada visita.
import {json} from './_util.js';

const BUSCAS = [
  ['Comex', 'comércio exterior Brasil'],
  ['Receita / Aduana', 'Receita Federal aduana OR Siscomex OR "despacho aduaneiro"'],
  ['Importação', 'importação Brasil tarifa OR imposto'],
  ['Exportação', 'exportações brasileiras'],
  ['Logística', 'frete marítimo OR porto de Santos OR logística internacional'],
];
const limpa = (s = '') => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]+>/g, '').trim();
const tag = (item, t) => limpa((item.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1]);

async function busca([tema, q]) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:7d')}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;
  const r = await fetch(url, {headers: {'User-Agent': 'Mozilla/5.0 MzenPainel'}});
  if (!r.ok) return [];
  const xml = await r.text();
  return (xml.match(/<item>[\s\S]*?<\/item>/g) || []).slice(0, 6).map((it) => {
    const fonte = tag(it, 'source');
    let titulo = tag(it, 'title'); if (fonte && titulo.endsWith(' - ' + fonte)) titulo = titulo.slice(0, -(fonte.length + 3));
    return {tema, titulo, link: tag(it, 'link'), fonte, data: new Date(tag(it, 'pubDate')).toISOString()};
  });
}

export default async function handler(req, res) {
  try {
    const listas = await Promise.all(BUSCAS.map((b) => busca(b).catch(() => [])));
    const vistos = new Set(); const itens = [];
    for (const n of listas.flat().sort((a, b) => (a.data < b.data ? 1 : -1))) {
      const k = n.titulo.toLowerCase().slice(0, 60); if (vistos.has(k)) continue; vistos.add(k); itens.push(n);
    }
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=7200');
    json(res, 200, {ok: true, itens: itens.slice(0, 20)});
  } catch (e) { json(res, 500, {ok: false, erro: e.message}); }
}
