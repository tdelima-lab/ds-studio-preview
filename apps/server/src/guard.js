// Quem pode falar com o servidor local. Escutar só em localhost não basta: qualquer página aberta no navegador
// também alcança localhost, e daqui se lê e grava tokens e se abre PR com o token do git da pessoa.
//   · a plataforma: mesma origem (a página e o pedido no mesmo host:porta)
//   · o plugin do Figma: só as rotas dele, com o código de pareamento (o iframe do plugin não tem origem própria)
//   · programas da máquina (curl, CLI): não mandam Origin nem Sec-Fetch-Site, e já têm o acesso da própria pessoa
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const PLUGIN_HEADER = 'x-ds-pairing';
const PLUGIN_ROUTES = new Set(['POST /api/figma/ping', 'POST /api/figma/import', 'GET /api/figma/export', 'POST /api/figma/pushed']);
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

// Sem 0/O, 1/I/L e U: o código é lido numa tela e digitado em outra. 10 caracteres ≈ 49 bits.
const ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
export const newPairingCode = () => {
  const c = Array.from({ length: 10 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
  return `${c.slice(0, 5)}-${c.slice(5)}`;
};
const digest = (s) => crypto.createHash('sha256').update(String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')).digest();
export const sameCode = (a, b) => Boolean(a && b) && crypto.timingSafeEqual(digest(a), digest(b));

/** Código guardado na máquina da pessoa (.dsp, fora do git): o plugin pareia uma vez e continua valendo ao reiniciar. */
export async function pairingStore(file) {
  let code = null;
  try { code = JSON.parse(await fs.readFile(file, 'utf8')).code || null; } catch {}
  const renew = async () => {
    const next = newPairingCode();
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify({ code: next }, null, 2), { mode: 0o600 });
    code = next;
    return code;
  };
  if (!code) await renew();
  return { get: () => code, renew };
}

const hostName = (host) => /^(\[[^\]]+\]|[^:]+)(:\d+)?$/.exec(String(host ?? '').toLowerCase())?.[1];

/** Decide sobre um pedido. Devolve { allow, cors, status, code }. Função pura, para testar sem subir o servidor. */
export function decide({ method, path: route, headers }, pairingCode) {
  const host = String(headers.host ?? '').toLowerCase();
  // Host de fora = domínio de terceiro apontado para 127.0.0.1 (DNS rebinding)
  if (!LOOPBACK.has(hostName(host))) return { allow: false, status: 403, code: 'HOST_BLOCKED' };

  const { origin } = headers;
  const site = headers['sec-fetch-site'];
  const fromPlatform = origin !== undefined ? origin === `http://${host}` : site === undefined || site === 'same-origin' || site === 'none';
  if (fromPlatform) return { allow: true };

  if (method === 'OPTIONS') { // o navegador pergunta antes, sem o código; quem decide é o pedido seguinte
    const wanted = `${headers['access-control-request-method']} ${route}`;
    return PLUGIN_ROUTES.has(wanted) ? { allow: true, cors: true, preflight: true } : { allow: false, status: 403, code: 'ORIGIN_BLOCKED' };
  }
  if (!PLUGIN_ROUTES.has(`${method} ${route}`)) return { allow: false, status: 403, code: 'ORIGIN_BLOCKED' };
  if (!sameCode(headers[PLUGIN_HEADER], pairingCode)) return { allow: false, cors: true, status: 401, code: 'PLUGIN_UNPAIRED' };
  return { allow: true, cors: true };
}

const MESSAGES = {
  HOST_BLOCKED: 'Endereço recusado: use http://localhost.',
  ORIGIN_BLOCKED: 'Pedido recusado: não veio da plataforma.',
  PLUGIN_UNPAIRED: 'Plugin não pareado: confira o código na página Figma do DS Studio.',
};

export const guard = (getCode) => (req, res, next) => {
  const d = decide(req, getCode());
  res.vary('Origin');
  if (d.cors) {
    res.set('Access-Control-Allow-Origin', '*'); // só nas rotas do plugin; o que protege é o código
    res.set('Access-Control-Allow-Headers', `Content-Type, ${PLUGIN_HEADER}`);
    res.set('Access-Control-Allow-Methods', 'GET, POST');
  }
  if (!d.allow) return res.status(d.status).json({ error: MESSAGES[d.code], code: d.code });
  if (d.preflight) return res.sendStatus(204);
  next();
};
