/**
 * Scoring de ventas (módulo "scoring"), en computadora y celular:
 *  - sin el módulo no aparece en el menú
 *  - el vendedor carga una venta desde la ficha del lead ("Cargar venta")
 *  - el supervisor la ve y la autoriza; el vendedor no tiene el botón ni puede por la API
 *  - en el celular la pantalla no se desborda
 * Al final se borra la venta y se apaga el módulo.
 */
import { test, expect, loginRol, irA, datos, desbordes, tokenSuperadmin, URL_CRM } from './ayudas';

const modulo = async (page: import('@playwright/test').Page, on: boolean) => {
  const d = datos();
  const tk = await tokenSuperadmin(page);
  const r = await page.request.patch(`${d.api}/superadmin/tenants/${d.tenantId}`, { headers: { Authorization: `Bearer ${tk}` }, data: { modulos: { scoring: on } } });
  expect(r.ok()).toBeTruthy();
  await page.waitForTimeout(700); // caché del registro de tenants en el backend de prueba
};

test.describe.serial('scoring de ventas', () => {
  test('sin el módulo no aparece; con el módulo el vendedor carga una venta desde la ficha', async ({ page }) => {
    await loginRol(page, 'vendedor');
    await expect(page.getByRole('navigation').getByRole('button', { name: /^Scoring/ })).toHaveCount(0);
    await modulo(page, true);
    await page.reload();
    await expect(page.getByRole('navigation').getByRole('button', { name: /^Scoring/ })).toBeAttached();
    const d = datos();
    // Desde la ficha del lead: "Cargar venta" lleva a Scoring con el lead elegido
    await page.goto(`${URL_CRM()}/leads/${d.ids.lead}`);
    await page.getByRole('button', { name: 'Cargar venta' }).click();
    const dlg = page.getByRole('dialog', { name: 'Cargar venta' });
    await dlg.getByLabel('Tipo de venta').selectOption('plan');
    await dlg.getByLabel(/Notas para el supervisor/).fill('Venta de prueba E2E');
    await dlg.getByLabel(/Documentación/).setInputFiles({ name: 'venta.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%e2e\n') });
    await dlg.getByRole('button', { name: 'Cargar venta' }).click();
    await expect(page.getByText('Venta cargada')).toBeVisible();
    await expect(page.getByText('Por autorizar').first()).toBeVisible();
  });

  test('el supervisor la autoriza; el vendedor no puede por la API', async ({ page, browser }) => {
    const d = datos();
    await loginRol(page, 'supervisor');
    await irA(page, 'Scoring');
    await page.getByRole('row').filter({ hasText: `Lead ${d.marca}` }).click();
    const dlg = page.getByRole('dialog');
    await dlg.getByRole('button', { name: 'Autorizar' }).click();
    await dlg.getByLabel('PV').fill('PV-E2E-1');
    await dlg.getByLabel('Medio de pago').selectOption('transferencia');
    await dlg.getByRole('button', { name: 'Confirmar autorización' }).click();
    await expect(page.getByText('Venta autorizada')).toBeVisible();
    await expect(dlg.getByText('Ingresada').first()).toBeVisible();

    // El vendedor no tiene "Autorizar" y la API le responde 403
    const v = await browser.newPage();
    await loginRol(v, 'vendedor');
    const token = await v.evaluate(() => localStorage.getItem('token'));
    const lista = await v.request.get(`${d.api}/t/${d.slug}/scoring`, { headers: { Authorization: `Bearer ${token}` } });
    expect(lista.ok()).toBeTruthy();
    const venta = (await lista.json()).ventas[0];
    expect(venta.estado).toBe('ingresada');
    const r = await v.request.post(`${d.api}/t/${d.slug}/scoring/${venta.id}/tomar`, { headers: { Authorization: `Bearer ${token}` } });
    expect(r.status()).toBe(403);
    await v.close();
  });

  test.describe('en el celular (390 px)', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    test('la pantalla de scoring entra en el ancho y abre el detalle', async ({ page }) => {
      const d = datos();
      await loginRol(page, 'owner');
      await irA(page, 'Scoring');
      await expect(page.getByRole('heading', { name: 'Scoring de ventas' })).toBeVisible();
      expect(await desbordes(page)).toEqual([]);
      await page.getByRole('button', { name: new RegExp(`Lead ${d.marca}`) }).first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
      expect(await desbordes(page)).toEqual([]);
    });
  });

  test('limpieza: se borra la venta de prueba y se apaga el módulo', async ({ page }) => {
    const d = datos();
    await loginRol(page, 'owner');
    const token = await page.evaluate(() => localStorage.getItem('token'));
    const h = { Authorization: `Bearer ${token}` };
    const lista = await (await page.request.get(`${d.api}/t/${d.slug}/scoring`, { headers: h })).json();
    for (const v of lista.ventas) expect((await page.request.delete(`${d.api}/t/${d.slug}/scoring/${v.id}`, { headers: h })).ok()).toBeTruthy();
    await modulo(page, false);
  });
});
