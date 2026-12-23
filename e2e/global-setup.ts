/**
 * Levanta el entorno de los E2E y devuelve la función que lo baja:
 *   1. ../autoatento-backend/testing/e2e-servidor.js: tenant de prueba en la MySQL
 *      de desarrollo + superadmin + backend en un puerto libre. Queda vivo mientras
 *      su stdin esté abierto; al cerrarlo borra todo lo de la corrida.
 *   2. Vite en un puerto libre, con VITE_API_URL apuntando a ese backend.
 * Los datos (URLs, slug, contraseñas de prueba) pasan a los tests por process.env.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const FRONT = path.resolve(AQUI, '..');
const BACK = path.resolve(process.env.E2E_BACKEND_DIR || path.join(FRONT, '..', 'autoatento-backend'));

function puertoLibre(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, () => {
      const dir = s.address();
      s.close(() => (dir && typeof dir === 'object' ? resolve(dir.port) : reject(new Error('sin puerto'))));
    });
    s.on('error', reject);
  });
}

async function esperarHttp(url: string, ms: number) {
  const hasta = Date.now() + ms;
  while (Date.now() < hasta) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch { /* todavía no levantó */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`No respondió ${url}`);
}

function terminar(hijo: ChildProcess, ms = 30_000): Promise<void> {
  return new Promise((resolve) => {
    if (hijo.exitCode !== null) return resolve();
    const t = setTimeout(() => { hijo.kill(); resolve(); }, ms);
    hijo.once('exit', () => { clearTimeout(t); resolve(); });
  });
}

export default async function globalSetup() {
  // 1. Backend + datos de prueba
  const back = spawn(process.execPath, ['testing/e2e-servidor.js'], { cwd: BACK, stdio: ['pipe', 'pipe', 'pipe'] });
  const salida: string[] = [];
  const datos = await new Promise<Record<string, unknown>>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`El entorno E2E no arrancó a tiempo:\n${salida.join('')}`)), 180_000);
    back.stdout!.on('data', (d: Buffer) => {
      const txt = d.toString();
      salida.push(txt);
      const linea = salida.join('').split('\n').find((l) => l.startsWith('E2E_LISTO '));
      if (linea) { clearTimeout(t); resolve(JSON.parse(linea.slice('E2E_LISTO '.length))); }
    });
    back.stderr!.on('data', (d: Buffer) => { salida.push(d.toString()); if (process.env.E2E_LOG_SERVER === '1') process.stderr.write(d); });
    back.once('exit', (code) => { clearTimeout(t); reject(new Error(`El entorno E2E terminó (código ${code}):\n${salida.join('')}`)); });
  });

  // 2. Frontend apuntado a ese backend
  const puerto = await puertoLibre();
  const front = spawn(process.execPath, [path.join(FRONT, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(puerto), '--strictPort', '--host', 'localhost'], {
    cwd: FRONT,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, VITE_API_URL: String(datos.api), VITE_DEV_TENANT: String(datos.slug) },
  });
  const url = `http://localhost:${puerto}`;
  await esperarHttp(url, 60_000);

  process.env.E2E_DATOS = JSON.stringify(datos);
  process.env.E2E_URL = url;

  return async () => {
    await terminar(front.exitCode === null ? (front.kill(), front) : front, 10_000);
    back.stdin!.end(); // el entorno borra sus bases y tenants y termina solo
    await terminar(back);
  };
}
