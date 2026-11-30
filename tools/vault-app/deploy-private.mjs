// Osobní vault pro telefon: export (vše včetně share:false a builds) -> vercel deploy --prod -> kontrola, že anonym dostane 401.
// Projekt a heslo: D:\AppCache\vault-private\site\.vercel (link) + env VAULT_PASSWORD na Vercelu; heslo v D:\AppCache\vault-private\password.txt.
// Použití: node deploy-private.mjs
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = 'D:/AppCache/vault-private/site';
const URL_ = process.env.VAULT_PRIVATE_URL || 'https://vault-pvt-14b2f4.vercel.app';
const run = (cmd, args, cwd) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit', cwd, shell: process.platform === 'win32' && cmd !== process.execPath });
  if (r.status !== 0) { console.error(`${cmd} ${args.join(' ')} selhalo (exit ${r.status})`); process.exit(r.status || 1); }
};
if (!fs.existsSync(path.join(SITE, '.vercel', 'project.json'))) { console.error(`Chybí ${SITE}/.vercel/project.json (vercel link).`); process.exit(1); }
run(process.execPath, ['export-static.mjs', '--private', '--builds', '--out', SITE], HERE);
run('vercel', ['deploy', '--prod', '--yes'], SITE);
const r = await fetch(URL_ + '/data/vault.json');
console.log(`Kontrola ${URL_}: ${r.status} ${r.status === 401 ? '(OK, bez přihlášení nic)' : '(!! čekal jsem 401)'}`);
if (r.status !== 401) process.exit(2);
