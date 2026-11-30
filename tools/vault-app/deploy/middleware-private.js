// Soukromá varianta: přihlášení heslem přes formulář + dlouhá cookie (iOS appka z plochy neumí Basic Auth spolehlivě).
// Heslo je jen v env VAULT_PASSWORD projektu na Vercelu. Bez něj selže zavřeně. Basic Auth zůstává jako záloha pro curl.
import { next } from '@vercel/functions';

const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length && i < b.length; i++) d |= a[i] ^ b[i]; return d === 0; };
const COOKIE = 'vault_session';
const PUBLIC = /^\/(manifest\.webmanifest|icon-(180|192|512)\.png|sw\.js)$/; // nic citlivého, ale prohlížeč je stahuje bez cookie

// Dokumentová navigace dostane přihlašovací stránku se stavem 200 (iOS appka z plochy 401 stránku nevykreslí → černá obrazovka),
// datové požadavky (fetch JSON) dostanou čisté 401. Hlavička X-Vault-Login říká service workeru, ať stránku neukládá do cache.
const isDoc = (request) => {
  const dest = request.headers.get('sec-fetch-dest');
  return dest ? dest === 'document' : (request.headers.get('accept') || '').includes('text/html');
};
const page = (msg = '', doc = true) => !doc ? new Response('Přihlášení vyžadováno.', { status: 401, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } }) : new Response(
  `<!doctype html><html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#1e1e1e"><title>Vault</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#14161a;color:#e6e6e6;font:16px system-ui,sans-serif}
form{width:min(320px,86vw);display:grid;gap:12px}input,button{font:inherit;padding:14px;border-radius:10px;border:1px solid #333;background:#1e2127;color:inherit}
button{background:#c8102e;border-color:#c8102e;font-weight:600}p{color:#ff8a8a;margin:0;min-height:1.2em}</style></head>
<body><form method="post" action="/__login"><input type="password" name="password" placeholder="Heslo" autocomplete="current-password" autofocus required>
<button>Vstoupit</button><p>${msg}</p></form></body></html>`,
  { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Vault-Login': '1' } });

export default async function middleware(request) {
  const pass = process.env.VAULT_PASSWORD;
  if (!pass) return new Response('Server is not configured (VAULT_PASSWORD missing).', { status: 500, headers: { 'Cache-Control': 'no-store' } });
  const url = new URL(request.url);
  const token = hex(await sha('vault-session:' + pass));
  const priv = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };

  if (url.pathname === '/__login' && request.method === 'POST') {
    const given = String((await request.formData().catch(() => new FormData())).get('password') || '');
    if (same(await sha(given), await sha(pass))) {
      return new Response(null, { status: 303, headers: { ...priv, Location: '/', 'Set-Cookie': `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000` } });
    }
    await new Promise((r) => setTimeout(r, 1000)); // zpomalí hádání hesla
    return page('Špatné heslo.');
  }

  if (PUBLIC.test(url.pathname)) return next({ headers: { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'public, max-age=3600' } });

  const cookie = (request.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='));
  if (cookie && same(enc.encode(cookie.slice(COOKIE.length + 1)), enc.encode(token))) return next({ headers: priv });

  const h = request.headers.get('authorization') || '';
  if (h.startsWith('Basic ')) {
    try {
      const decoded = new TextDecoder().decode(Uint8Array.from(atob(h.slice(6).trim()), (c) => c.charCodeAt(0)));
      if (same(await sha(decoded.slice(decoded.indexOf(':') + 1)), await sha(pass))) return next({ headers: priv });
    } catch { /* špatná hlavička → login */ }
  }
  return page('', isDoc(request));
}
