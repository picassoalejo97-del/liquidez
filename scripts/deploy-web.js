#!/usr/bin/env node
/**
 * Compila la versión web y la publica en Vercel (producción, proyecto "liquidez").
 *
 * Requisitos:
 * - EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY definidas (en .env o en el entorno).
 * - Un token de Vercel con acceso al equipo. En la nube de Claude Code lo agrega el
 *   proxy del entorno; en otra máquina, definir VERCEL_TOKEN.
 * - VERCEL_TEAM_ID (por defecto, el equipo del proyecto).
 *
 * Uso: npm run deploy:web
 */
const { execSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const TEAM = process.env.VERCEL_TEAM_ID || 'team_M3YiNVrHAomkVSguVo4EMkfQ';
const API = 'https://api.vercel.com';
const DIST = path.join(__dirname, '..', 'dist');
const auth = { Authorization: `Bearer ${process.env.VERCEL_TOKEN || 'proxy-injected'}` };

function build() {
  // EXPO_OFFLINE: no consultar servicios de Expo durante la compilación (no hacen falta para exportar).
  const env = { ...process.env, CI: '1', EXPO_OFFLINE: '1' };
  if (!env.EXPO_PUBLIC_SUPABASE_URL && !fs.existsSync(path.join(__dirname, '..', '.env'))) {
    throw new Error('Falta EXPO_PUBLIC_SUPABASE_URL (o un archivo .env).');
  }
  fs.rmSync(DIST, { recursive: true, force: true });
  execSync('npx expo export -p web', { stdio: 'inherit', env, cwd: path.join(__dirname, '..') });
  fs.writeFileSync(path.join(DIST, 'vercel.json'), JSON.stringify({ rewrites: [{ source: '/(.*)', destination: '/index.html' }] }));
  const entry = fs.readdirSync(path.join(DIST, '_expo/static/js/web')).find((f) => f.startsWith('entry-'));
  const code = fs.readFileSync(path.join(DIST, '_expo/static/js/web', entry), 'utf8');
  if (!code.includes('.supabase.co')) throw new Error('La compilación no incluye la URL de Supabase: revisá las variables.');
}

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

async function deploy() {
  const files = [];
  for (const f of walk(DIST)) {
    const buf = fs.readFileSync(f);
    const sha = crypto.createHash('sha1').update(buf).digest('hex');
    const r = await fetch(`${API}/v2/files?teamId=${TEAM}`, {
      method: 'POST', headers: { ...auth, 'Content-Type': 'application/octet-stream', 'x-vercel-digest': sha }, body: buf,
    });
    if (!r.ok) throw new Error(`Subida de ${f}: ${r.status} ${await r.text()}`);
    files.push({ file: path.relative(DIST, f).split(path.sep).join('/'), sha, size: buf.length });
  }
  const r = await fetch(`${API}/v13/deployments?teamId=${TEAM}&skipAutoDetectionConfirmation=1`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'liquidez', project: 'liquidez', target: 'production', files,
      projectSettings: { framework: null, buildCommand: null, installCommand: null, outputDirectory: null } }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Despliegue: ${r.status} ${JSON.stringify(j).slice(0, 400)}`);
  let d = j;
  for (let i = 0; i < 60 && !['READY', 'ERROR', 'CANCELED'].includes(d.readyState); i++) {
    await new Promise((s) => setTimeout(s, 3000));
    d = await (await fetch(`${API}/v13/deployments/${j.id}?teamId=${TEAM}`, { headers: auth })).json();
  }
  console.log(`Estado: ${d.readyState} · ${d.url} · ${(d.alias || []).join(' ')}`);
  if (d.readyState !== 'READY') process.exit(1);
}

build();
deploy().catch((e) => { console.error(e.message); process.exit(1); });
