// Avisos no celular (Web Push) sem bibliotecas externas: VAPID (RFC 8292) + criptografia aes128gcm (RFC 8291).
import crypto from 'node:crypto';
import {db, registrarFalha} from './_util.js';

const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64u = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
const hmac = (chave, dados) => crypto.createHmac('sha256', chave).update(dados).digest();

// Chaves VAPID: geradas uma vez e guardadas no cofre do banco (tabela segredos, só o servidor lê)
let cache = null;
export async function chavesVapid() {
  if (cache) return cache;
  const [linha] = await db('segredos?chave=eq.vapid&select=valor');
  if (linha) return (cache = JSON.parse(linha.valor));
  const {publicKey, privateKey} = crypto.generateKeyPairSync('ec', {namedCurve: 'prime256v1'});
  const jwk = privateKey.export({format: 'jwk'});
  const pub = Buffer.concat([Buffer.from([4]), deB64u(jwk.x), deB64u(jwk.y)]);
  const v = {publica: b64u(pub), jwk};
  await db('segredos?on_conflict=chave', {method: 'POST', body: {chave: 'vapid', valor: JSON.stringify(v)}, headers: {Prefer: 'resolution=ignore-duplicates,return=minimal'}});
  const [salvo] = await db('segredos?chave=eq.vapid&select=valor'); // se dois pedidos geraram juntos, vale o que ficou no banco
  return (cache = JSON.parse(salvo.valor));
}

function jwtVapid(endpoint, v) {
  const aud = new URL(endpoint).origin;
  const cab = b64u(JSON.stringify({typ: 'JWT', alg: 'ES256'}));
  const corpo = b64u(JSON.stringify({aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:' + (process.env.EMAIL_AVISOS || 'cilene@mzen.com.br').split(',')[0].trim()}));
  const chave = crypto.createPrivateKey({key: v.jwk, format: 'jwk'});
  const assinatura = crypto.sign('sha256', Buffer.from(`${cab}.${corpo}`), {key: chave, dsaEncoding: 'ieee-p1363'});
  return `${cab}.${corpo}.${b64u(assinatura)}`;
}

// Criptografa a mensagem para um aparelho (RFC 8291)
export function cifrar(texto, p256dh, auth, {sal = crypto.randomBytes(16), efemera = null} = {}) {
  const uaPub = deB64u(p256dh), segredo = deB64u(auth);
  const ecdh = efemera || crypto.createECDH('prime256v1'); if (!efemera) ecdh.generateKeys();
  const asPub = ecdh.getPublicKey();
  const compartilhado = ecdh.computeSecret(uaPub);
  const prkChave = hmac(segredo, compartilhado);
  const ikm = hmac(prkChave, Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub, Buffer.from([1])]));
  const prk = hmac(sal, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: nonce\0'), Buffer.from([1])])).subarray(0, 12);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const cifrado = Buffer.concat([c.update(Buffer.concat([Buffer.from(texto, 'utf8'), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([sal, rs, Buffer.from([asPub.length]), asPub, cifrado]);
}

async function enviarUm(insc, msg, v) {
  const corpo = cifrar(JSON.stringify(msg), insc.p256dh, insc.auth);
  const r = await fetch(insc.endpoint, {method: 'POST', body: corpo, headers: {
    'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'normal',
    Authorization: `vapid t=${jwtVapid(insc.endpoint, v)}, k=${v.publica}`}});
  if (r.status === 404 || r.status === 410) await db(`push_inscricoes?endpoint=eq.${encodeURIComponent(insc.endpoint)}`, {method: 'DELETE'}).catch(() => {});
  return r.status;
}

// Para quem: {gestao: true} e/ou {nomes: ['Luana']} e/ou {emails: [...]}
export async function avisar(para, {titulo, texto, url = '/', tag}) {
  try {
    const equipe = await db('equipe?select=email,nome,papel');
    const alvo = new Set((para.emails || []).map((e) => e.toLowerCase()));
    for (const p of equipe) {
      if (para.gestao && /gest/i.test(p.papel || '')) alvo.add(p.email.toLowerCase());
      if ((para.nomes || []).some((n) => new RegExp(n, 'i').test(p.nome || '') || new RegExp(n, 'i').test(p.email || ''))) alvo.add(p.email.toLowerCase());
    }
    if (!alvo.size) return 0;
    const inscs = (await db('push_inscricoes?select=endpoint,email,p256dh,auth')).filter((i) => alvo.has(i.email.toLowerCase()));
    if (!inscs.length) { await registrarFalha('celular', [...alvo], titulo, 'Ninguém com o aviso no celular ativado'); return 0; }
    const v = await chavesVapid();
    const res = await Promise.all(inscs.map((i) => enviarUm(i, {titulo, texto, url, tag}, v).catch(() => 0)));
    return res.filter((s) => s >= 200 && s < 300).length;
  } catch { return 0; }
}
