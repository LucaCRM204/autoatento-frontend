/**
 * Marca: la plataforma es Alluma CRM. Falla si un nombre anterior (PymeAtenta o Sando Call) aparece en algún texto del frontend
 * (pantallas, login, menú, títulos, avisos) o en el bundle ya armado (dist/, si existe).
 * Los identificadores técnicos en minúscula (slug pymeatenta, pymeatenta-app.vercel.app) quedan permitidos.
 *   npm run test:marca
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const VIEJA = /Pyme\s?Atenta|PYME\s?ATENTA(?!_)/;

function archivos(dir, ext, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) archivos(p, ext, out);
    else if (ext.test(e.name)) out.push(p);
  }
  return out;
}

function buscar(lista) {
  const hallados = [];
  for (const f of lista) {
    fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
      if (VIEJA.test(l)) hallados.push(`${path.relative(RAIZ, f)}:${i + 1}: ${l.trim().slice(0, 140)}`);
    });
  }
  return hallados;
}

test('ningún texto del frontend dice el nombre anterior', () => {
  const lista = [
    ...archivos(path.join(RAIZ, 'src'), /\.(tsx?|css|html)$/),
    ...archivos(path.join(RAIZ, 'e2e'), /\.ts$/),
    path.join(RAIZ, 'index.html'),
  ];
  const h = buscar(lista);
  assert.deepEqual(h, [], `Quedó el nombre anterior en:\n${h.join('\n')}`);
});

test('el bundle armado (dist/) tampoco lo tiene', () => {
  const lista = archivos(path.join(RAIZ, 'dist'), /\.(js|html|css)$/);
  const h = buscar(lista);
  assert.deepEqual(h, [], `Quedó el nombre anterior en el build:\n${h.join('\n')}`);
});

test('"Sando Call" no aparece en lo que ve una concesionaria (solo en la pantalla del bot de ventas del panel)', () => {
  const permitidos = new Set(['src/superadmin/BotCasa.tsx', 'src/tenant/rutas.ts']);
  const lista = [...archivos(path.join(RAIZ, 'src'), /\.(tsx?|css|html)$/), path.join(RAIZ, 'index.html')]
    .filter((f) => !permitidos.has(path.relative(RAIZ, f).replace(/\\/g, '/')));
  const h = [];
  for (const f of lista) fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (/Sando Call|Sando <span/.test(l)) h.push(`${path.relative(RAIZ, f)}:${i + 1}`); });
  assert.deepEqual(h, []);
});

test('los archivos de marca están publicados', () => {
  for (const f of ['alluma-mark.svg', 'alluma-mark.png', 'alluma-favicon.png', 'alluma-apple-touch-icon.png', 'fonts/syne-latin-800-normal.woff2', 'fonts/dm-sans-latin-400-normal.woff2']) {
    assert.ok(fs.existsSync(path.join(RAIZ, 'public', f)), `falta public/${f}`);
  }
  const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
  assert.match(html, /<title>Alluma CRM<\/title>/);
  assert.match(html, /href="\/alluma-mark\.svg"/);
});
