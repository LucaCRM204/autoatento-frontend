/**
 * Abrir la ficha desde cualquier lista de leads y los íconos de Acciones con su nombre:
 *  - Leads: el nombre es un link; la fila abre la ficha; el selector de estado y los botones no
 *  - Acciones: cada ícono tiene aria-label y muestra un tooltip al pasar el mouse
 *  - Dashboard, Mis Tareas, Agenda y Alertas: la fila / tarjeta abre la ficha
 *  - en un celular de 390 px: tocar la fila / tarjeta abre la ficha
 */
import type { Page } from '@playwright/test';
import { test, expect, datos, login, ROLES, irA } from './ayudas';

const RUN = Date.now().toString().slice(-6);
const NOMBRE = `Fila Clic ${RUN}`;
let leadId = 0;

/** Token por la API (sin pasar por la pantalla de login). */
async function token(page: Page, email: string) {
  const r = await page.request.post(`${datos().api}/auth/login`, { headers: { 'X-Tenant': datos().slug }, data: { email, password: datos().password } });
  expect(r.ok()).toBeTruthy();
  return (await r.json()).token as string;
}
async function api(page: Page, tok: string, metodo: 'post' | 'put', ruta: string, data: unknown) {
  const r = await page.request[metodo](`${datos().api}${ruta}`, {
    headers: { Authorization: `Bearer ${tok}`, 'X-Tenant': datos().slug }, data,
  });
  expect(r.ok(), `${ruta}: ${r.status()} ${await r.text()}`).toBeTruthy();
  return r.json();
}
const ficha = (page: Page) => page.getByRole('heading', { level: 2, name: NOMBRE });
async function volver(page: Page) {
  await page.getByRole('button', { name: 'Volver a la lista' }).click();
  await expect(ficha(page)).toHaveCount(0);
}

test.describe.serial('abrir la ficha desde las listas', () => {
  test('preparar: lead asignado a la vendedora, con recordatorio', async ({ page }) => {
    const r = await api(page, await token(page, ROLES.owner), 'post', '/leads', { nombre: NOMBRE, telefono: `11555${RUN}`, modelo: 'Pulse', vendedor: datos().ids.v1 });
    leadId = r.lead?.id || r.id || r.leadId;
    expect(leadId).toBeTruthy();
    // Tarea asignada por el dueño (sale en Mis Tareas y le llega una alerta a la vendedora)
    await api(page, await token(page, ROLES.owner), 'post', '/tareas', {
      leadId, asignadoA: datos().ids.v1, tipo: 'llamar', prioridad: 'alta', fechaLimite: new Date(Date.now() + 86400000).toISOString(), descripcion: `Llamar hoy a ${NOMBRE}`,
    });
    const manana = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    await api(page, await token(page, ROLES.vendedor), 'post', '/recordatorios/recordatorios', { leadId, fecha: manana, hora: '10:30', descripcion: `Llamar a ${NOMBRE}` });
  });

  test('Leads: el nombre es un link y la fila abre la ficha; el estado y los botones no', async ({ page }) => {
    await login(page, ROLES.vendedor);
    await irA(page, 'Leads');
    const fila = page.getByRole('row').filter({ hasText: NOMBRE });
    const nombre = fila.getByRole('button', { name: NOMBRE, exact: true });
    await expect(nombre).toHaveCSS('cursor', 'pointer');
    // Color de link (el de la marca de la cuenta), no el gris del texto; subrayado al pasar el mouse
    expect(await nombre.evaluate((el) => getComputedStyle(el).color)).not.toBe('rgb(17, 24, 39)');
    await nombre.hover();
    await expect(nombre).toHaveCSS('text-decoration-line', 'underline');
    await expect(fila).toHaveCSS('cursor', 'pointer');

    // El nombre
    await nombre.click();
    await expect(ficha(page)).toBeVisible();
    await volver(page);

    // Cualquier otra parte de la fila (el teléfono, la fecha)
    await fila.getByText(/5{3}/).first().click();
    await expect(ficha(page)).toBeVisible();
    await volver(page);

    // El selector de estado no abre la ficha
    await fila.getByRole('combobox').first().click();
    await page.keyboard.press('Escape');
    await expect(ficha(page)).toHaveCount(0);

    // Un botón de Acciones hace lo suyo (abre su ventana), no la ficha
    await fila.getByRole('button', { name: 'Ver o editar observaciones' }).click();
    await expect(page.locator('#observaciones-textarea')).toBeVisible();
    await expect(ficha(page)).toHaveCount(0);
  });

  test('Acciones: cada ícono dice qué hace (tooltip y aria-label)', async ({ page }) => {
    await login(page, ROLES.owner);
    await irA(page, 'Leads');
    const fila = page.getByRole('row').filter({ hasText: NOMBRE });
    const botones = fila.getByRole('cell').last().getByRole('button');
    const n = await botones.count();
    expect(n).toBeGreaterThanOrEqual(5);
    for (let i = 0; i < n; i++) {
      const b = botones.nth(i);
      const etiqueta = await b.getAttribute('aria-label');
      expect(etiqueta, `el botón ${i + 1} tiene aria-label`).toBeTruthy();
      const tip = await b.getAttribute('data-tip');
      expect(tip, `el botón ${i + 1} tiene tooltip`).toBeTruthy();
      await b.hover();
      await expect(page.getByRole('tooltip')).toHaveText(tip!);
    }
    for (const nombre of ['Enviar WhatsApp con plantilla', 'Notas internas del equipo', 'Ver o editar observaciones', 'Reasignar lead', 'Eliminar lead permanentemente', 'Ver historial']) {
      await expect(fila.getByRole('button', { name: nombre })).toHaveCount(1);
    }
    // Con el teclado también aparece
    await fila.getByRole('button', { name: 'Ver historial' }).focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('tooltip')).toHaveText('Ver historial');
    // Al salir, se va
    await page.mouse.move(5, 5);
    await page.getByRole('heading').first().click();
    await expect(page.getByRole('tooltip')).toHaveCount(0);
  });

  test('Dashboard: la fila del estado abre la ficha', async ({ page }) => {
    await login(page, ROLES.vendedor);
    await irA(page, 'Dashboard');
    await page.getByTitle(/Ver todos los leads en estado: Nuevo/).click();
    const fila = page.getByRole('row').filter({ hasText: NOMBRE });
    await fila.getByText('Pulse').first().click();
    await expect(ficha(page)).toBeVisible();
  });

  test('Mis Tareas, Agenda y Alertas: la tarjeta abre la ficha', async ({ page }) => {
    await login(page, ROLES.vendedor);
    await irA(page, 'Mis Tareas');
    const tarea = page.getByRole('listitem').filter({ hasText: NOMBRE }).first();
    await expect(tarea.getByRole('button', { name: NOMBRE, exact: true })).toHaveCSS('cursor', 'pointer');
    await tarea.locator('p').first().click();
    await expect(ficha(page)).toBeVisible();
    await volver(page);

    await irA(page, 'Agenda');
    const rec = page.getByRole('listitem').filter({ hasText: `Llamar a ${NOMBRE}` });
    await rec.getByText(`Llamar a ${NOMBRE}`).click();
    await expect(ficha(page)).toBeVisible();
    await volver(page);
    await irA(page, 'Agenda');
    await rec.getByRole('button', { name: 'Recordatorios' }).click();
    await expect(ficha(page)).toHaveCount(0);
    await page.keyboard.press('Escape');

    await irA(page, 'Alertas');
    const alerta = page.locator('div.border-l-4').filter({ hasText: NOMBRE }).first();
    await expect(alerta).toHaveCSS('cursor', 'pointer');
    await alerta.locator('p').last().click();
    await expect(ficha(page)).toBeVisible();
  });

  test.describe('en el celular (390 px)', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test('tocar la fila o la tarjeta del lead abre la ficha', async ({ page }) => {
      await login(page, ROLES.vendedor);
      await irA(page, 'Leads');
      const fila = page.getByRole('row').filter({ hasText: NOMBRE });
      await fila.getByRole('cell').nth(1).tap();
      await expect(ficha(page)).toBeVisible();
      await volver(page);

      await irA(page, 'Mis Tareas');
      await page.getByRole('listitem').filter({ hasText: NOMBRE }).first().locator('p').first().tap();
      await expect(ficha(page)).toBeVisible();
      await volver(page);

      await irA(page, 'Agenda');
      await page.getByRole('listitem').filter({ hasText: `Llamar a ${NOMBRE}` }).getByText(`Llamar a ${NOMBRE}`).tap();
      await expect(ficha(page)).toBeVisible();
    });
  });
});
