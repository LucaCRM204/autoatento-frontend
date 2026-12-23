import fs from 'node:fs';
import { expect, test as base, type Page } from '@playwright/test';

/** Lo que armó e2e/global-setup.ts (todo de prueba: base crm_test_*, contraseñas al azar). */
export type DatosE2E = {
  api: string;
  slug: string;
  marca: string;
  password: string;
  ids: Record<'owner' | 'sup' | 'v1' | 'v2' | 'lead' | 'ofertado' | 'director' | 'gerente', number>;
  botKey: string;
  tenantId: number;
  superadmin: { email: string; password: string };
  alta: { slug: string; dbUrl: string };
  mailArchivo: string;
  /** Graph API de Meta falsa (testing/graphFalsa.js del backend) y los datos de la app de prueba. */
  meta: { graph: string; pagina: string; token: string; secreto: string; verificar: string };
  /** Cuenta con el bot de Sando Call (sin bot propio) y el bot falso (testing/botFalso.js del backend). */
  wa: { slug: string; id: number; bot: string };
  /** Cuentas Atiendex: con la demo de barbería y recién creada (asistente de alta). */
  atx: { slug: string; id: number };
  atxAlta: { slug: string; id: number };
  /** CRM nuevo y vacío, destino del pase de equipos (el viejo de prueba hace de GoldPlan). */
  pase: { slug: string; nombre: string };
};

export const datos = (): DatosE2E => JSON.parse(process.env.E2E_DATOS || '{}');
export const URL_CRM = () => process.env.E2E_URL || '';

export const ROLES = {
  owner: 'owner@test.local',
  director: 'director@test.local',
  gerente: 'gerente@test.local',
  supervisor: 'super@test.local',
  vendedor: 'vend1@test.local',
} as const;
export type Rol = keyof typeof ROLES;

/** Errores de la consola del navegador que NO son del CRM (se ignoran). */
const AJENOS = [/Download the React DevTools/i, /\[vite\]/i];

/**
 * test con dos chequeos automáticos en cada prueba:
 *  - la consola del navegador queda sin errores ni warnings de React
 *  - no hay respuestas 5xx del backend
 */
export const test = base.extend<{ consola: string[] }>({
  consola: [async ({ page }, use) => {
    const problemas: string[] = [];
    page.on('console', (m) => {
      if (!['error', 'warning'].includes(m.type())) return;
      const t = m.text();
      if (AJENOS.some((r) => r.test(t))) return;
      // 4xx esperados (login con clave mala, permisos): el navegador los loguea como "Failed to load resource"
      if (/Failed to load resource: the server responded with a status of 4\d\d/.test(t)) return;
      problemas.push(`${m.type()}: ${t.slice(0, 300)}`);
    });
    page.on('pageerror', (e) => problemas.push(`pageerror: ${e.message}`));
    page.on('response', (r) => { if (r.status() >= 500) problemas.push(`HTTP ${r.status()} ${r.url()}`); });
    await use(problemas);
    expect(problemas, 'la consola del navegador quedó limpia').toEqual([]);
  }, { auto: true }],
});
export { expect };

export async function login(page: Page, email: string, password = datos().password) {
  await page.goto(URL_CRM());
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
  await expect(page.getByRole('button', { name: 'Cerrar Sesión' })).toBeAttached();
  await expect(page.getByText('Cargando tus datos…')).toHaveCount(0);
}

export const loginRol = (page: Page, rol: Rol) => login(page, ROLES[rol]);

/** Va a una sección del menú (en el celular abre el menú primero). */
export async function irA(page: Page, seccion: string) {
  const menu = page.getByRole('button', { name: 'Abrir menú' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('navigation').getByRole('button', { name: new RegExp(`^${seccion}`) }).click();
}

/** Elementos que se salen del ancho de la pantalla (sin contar los que están dentro de un contenedor con scroll). */
export async function desbordes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const conScroll = (el: Element) => {
      for (let p = el.parentElement; p; p = p.parentElement) {
        if (/(auto|scroll|hidden)/.test(getComputedStyle(p).overflowX)) return true;
      }
      return false;
    };
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll('body *'))) {
      const r = el.getBoundingClientRect();
      if (!r.width || r.right <= W + 1 || conScroll(el)) continue;
      const padre = el.parentElement;
      if (padre && padre.getBoundingClientRect().right > W + 1 && !conScroll(padre)) continue; // se reporta el de más arriba
      out.push(`<${el.tagName.toLowerCase()} class="${String(el.getAttribute('class') || '').slice(0, 60)}"> ${Math.round(r.right)}px: ${(el.textContent || '').trim().slice(0, 40)}`);
    }
    return out.slice(0, 10);
  });
}

/** Último email que el backend "mandó" a esa dirección (MAIL_TRANSPORT=archivo). */
export async function ultimoMail(para: string): Promise<{ asunto: string; link: string | null }> {
  let encontrado: { asunto: string; link: string | null } | undefined;
  await expect.poll(() => {
    const lineas = fs.readFileSync(datos().mailArchivo, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    encontrado = lineas.reverse().find((m: { para: string }) => m.para === para);
    return !!encontrado;
  }, { message: `llegó un email a ${para}` }).toBe(true);
  return encontrado!;
}

/** El link de los emails apunta al dominio del tenant: se abre el mismo camino en el CRM de prueba. */
export function linkLocal(link: string): string {
  const u = new URL(link);
  const token = u.searchParams.get('token');
  return `${URL_CRM()}/restablecer?token=${encodeURIComponent(token || '')}`;
}

/** Llamadas a la API como el bot de WhatsApp (con la clave del tenant). */
export function bot(page: Page) {
  const d = datos();
  const base = `${d.api}/t/${d.slug}/webhooks`;
  const h = { 'x-api-key': d.botKey };
  return {
    respuesta: () => page.request.post(`${base}/uso-ia`, { headers: h, data: { modelo: 'gpt-4o-mini', tokens_entrada: 1000, tokens_salida: 200 } }),
    derivar: (body: Record<string, unknown>) => page.request.post(`${base}/derivar`, { headers: h, data: body }),
    /** El bot carga un lead (puede traer externalAdReply o referral del anuncio). */
    alta: (body: Record<string, unknown>) => page.request.post(`${base}/whatsapp-bot`, { headers: h, data: body }),
    /** El bot avisa el anuncio del primer mensaje (aunque el lead todavía no exista). */
    anuncio: (body: Record<string, unknown>) => page.request.post(`${base}/whatsapp-anuncio`, { headers: h, data: body }),
  };
}

/** Token del superadmin para preparar datos por API. */
export async function tokenSuperadmin(page: Page): Promise<string> {
  const d = datos();
  const r = await page.request.post(`${d.api}/superadmin/login`, { data: d.superadmin });
  expect(r.ok()).toBeTruthy();
  return (await r.json()).token;
}
