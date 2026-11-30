#!/usr/bin/env node
/**
 * Verifica la compilación web antes de publicarla (la usa Vercel al compilar desde
 * GitHub): si falta la configuración de Supabase, la compilación falla y no se
 * publica una versión rota.
 */
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'dist', '_expo/static/js/web');
const entry = fs.existsSync(dir) && fs.readdirSync(dir).find((f) => f.startsWith('entry-'));
if (!entry) {
  console.error('No se encontró la compilación web (dist/_expo/static/js/web/entry-*.js).');
  process.exit(1);
}
const code = fs.readFileSync(path.join(dir, entry), 'utf8');
if (!code.includes('.supabase.co')) {
  console.error('La compilación no incluye la URL de Supabase: definí EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY en el proyecto de Vercel.');
  process.exit(1);
}
console.log('Compilación web verificada.');
