/**
 * Pausar leads de un vendedor (Mi Equipo) y Entradas de leads (Configuración), en computadora y celular:
 *  - el supervisor pausa a un vendedor y lo reanuda; el vendedor no puede por la API
 *  - el dueño crea una entrada a un vendedor fijo, ve la clave una sola vez, manda un lead con esa
 *    clave y el lead llega a ese vendedor; el log muestra el envío
 *  - en el celular las dos pantallas entran en el ancho
 * Al final se borra el lead de prueba, se quita la entrada y nadie queda pausado.
 */
import { test, expect, loginRol, irA, datos, desbordes } from './ayudas';

let leadPrueba: number | null = null;

test.describe.serial('reparto por vendedor y entradas de leads', () => {
  test('el supervisor pausa y reanuda a un vendedor; el vendedor no puede por la API', async ({ page, browser }) => {
    const d = datos();
    await loginRol(page, 'supervisor');
    await irA(page, 'Mi Equipo');
    await expect(page.getByRole('heading', { name: /Pausas.* por vendedor/ })).toBeVisible();
    const boton = page.getByRole('button', { name: /^Pausar leads de / }).first();
    const nombre = String(await boton.getAttribute('aria-label')).replace('Pausar leads de ', '');
    await boton.click();
    await expect(page.getByText(`${nombre} no recibe leads nuevos`)).toBeVisible();
    await expect(page.getByRole('button', { name: `Reanudar leads de ${nombre}` })).toBeVisible();

    const v = await browser.newPage();
    await loginRol(v, 'vendedor');
    const token = await v.evaluate(() => localStorage.getItem('token'));
    const r = await v.request.put(`${d.api}/t/${d.slug}/reparto/vendedores/${d.ids.v1}/pausa`, { headers: { Authorization: `Bearer ${token}` }, data: { pausado: false } });
    expect(r.status()).toBe(403);
    await v.close();

    await page.getByRole('button', { name: `Reanudar leads de ${nombre}` }).click();
    await expect(page.getByText(`${nombre} vuelve a recibir leads`)).toBeVisible();
  });

  test('el dueño crea una entrada, la clave se ve una vez y el lead llega al vendedor elegido', async ({ page }) => {
    const d = datos();
    await loginRol(page, 'owner');
    await irA(page, 'Configuración');
    await page.getByRole('button', { name: 'Entradas de leads' }).click();
    await page.getByRole('button', { name: 'Nueva entrada' }).click();
    const dlg = page.getByRole('dialog', { name: 'Nueva entrada' });
    await dlg.getByLabel('Nombre').fill('Planilla E2E');
    await dlg.getByLabel(/Identificador/).fill('sheets-e2e');
    await dlg.getByLabel('Fuente de los leads').fill('Emanuel');
    await dlg.getByLabel('Un vendedor').check();
    await dlg.getByRole('combobox', { name: /^Vendedor/ }).selectOption(String(d.ids.v1));
    await dlg.getByRole('button', { name: 'Guardar' }).click();
    const cl = page.getByRole('dialog', { name: 'Clave de la entrada' });
    await expect(cl).toBeVisible();
    const inputs = cl.getByRole('textbox', { name: 'Link' });
    const clave = await inputs.nth(0).inputValue();
    const url = await inputs.nth(1).inputValue();
    expect(clave.length).toBeGreaterThan(20);
    expect(url).toContain(`/api/t/${d.slug}/webhooks/sheets-e2e`);
    await cl.getByRole('button', { name: 'Listo' }).click();
    await expect(page.getByText('Planilla E2E')).toBeVisible();

    // Envío como lo haría el Apps Script
    const sin = await page.request.post(url, { data: { nombre: 'X', telefono: '5491100000999' } });
    expect(sin.status()).toBe(401);
    const r = await page.request.post(url, { headers: { 'x-api-key': clave }, data: { nombre: '[Prueba] Entrada E2E', telefono: '5491100000998', modelo: 'Cronos', localidad: 'Pergamino' } });
    expect(r.ok()).toBeTruthy();
    const body = await r.json();
    expect(body.assignedTo).toBe(d.ids.v1);
    leadPrueba = body.leadId;

    await page.getByRole('button', { name: 'Envíos' }).first().click();
    const log = page.getByRole('dialog', { name: 'Envíos de la entrada' });
    await expect(log.getByText('creado')).toBeVisible();
    await expect(log.getByText(/\[Prueba\] Entrada E2E/)).toBeVisible();
    await log.getByRole('button', { name: 'Cerrar' }).click();
  });

  test.describe('en el celular (390 px)', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    test('Mi Equipo y Entradas de leads entran en el ancho', async ({ page }) => {
      await loginRol(page, 'owner');
      await irA(page, 'Mi Equipo');
      await expect(page.getByRole('heading', { name: /Pausas.* por vendedor/ })).toBeVisible();
      expect(await desbordes(page)).toEqual([]);
      await irA(page, 'Configuración');
      await page.getByRole('button', { name: 'Entradas de leads' }).click();
      await expect(page.getByText('Planilla E2E')).toBeVisible();
      expect(await desbordes(page)).toEqual([]);
    });
  });

  test('limpieza: se borra el lead de prueba y se quita la entrada', async ({ page }) => {
    const d = datos();
    await loginRol(page, 'owner');
    const token = await page.evaluate(() => localStorage.getItem('token'));
    const h = { Authorization: `Bearer ${token}` };
    if (leadPrueba) expect((await page.request.delete(`${d.api}/t/${d.slug}/leads/${leadPrueba}`, { headers: h })).ok()).toBeTruthy();
    const l = await (await page.request.get(`${d.api}/t/${d.slug}/entradas`, { headers: h })).json();
    for (const e of l.entradas) await page.request.delete(`${d.api}/t/${d.slug}/entradas/${e.id}`, { headers: h });
    const v = await (await page.request.get(`${d.api}/t/${d.slug}/reparto/vendedores`, { headers: h })).json();
    expect(v.vendedores.every((x: { pausado: boolean }) => !x.pausado)).toBeTruthy();
  });
});
