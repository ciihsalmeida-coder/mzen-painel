// Entrega ao navegador o endereço do Supabase e a chave pública (anon), lidos das variáveis da Vercel.
// Assim ninguém precisa editar arquivos: tudo fica nas configurações do projeto.
export default function handler(req, res) {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.end(`export const SUPABASE_URL = ${JSON.stringify(process.env.SUPABASE_URL || '')};\nexport const SUPABASE_ANON_KEY = ${JSON.stringify(process.env.SUPABASE_ANON_KEY || '')};\n`);
}
