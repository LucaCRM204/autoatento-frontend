/**
 * Importar leads desde un CSV y aviso de duplicado en el alta, en computadora y celular:
 *  - el dueño sube un CSV, revisa el resumen y los importa a un vendedor
 *  - al cargar a mano un teléfono que ya está, avisa y "Ver el que ya está" abre su ficha
 *  - en el celular la ventana de importar entra en el ancho
 * Al final se borran los leads de prueba.
 */
import { test, expect, loginRol, irA, datos, desbordes } from './ayudas';

// Teléfonos de simulación únicos por corrida (5491100000xxx)
const SUF = String(Date.now() % 1000).padStart(3, '0');
const SUF2 = String((Date.now() + 1) % 1000).padStart(3, '0');
const CSV = `Nombre,Telefono,Modelo\n[Prueba] Importado Uno,5491100000${SUF},Cronos\n[Prueba] Importado Dos,5491100001${SUF2},Pulse\n`;

test.describe.serial('importar leads y duplicados', () => {
  test('el dueño importa un CSV a un vendedor', async ({ page }) => {
    const d = datos();
    await loginRol(page, 'owner');
    await irA(page, 'Leads');
    await page.getByRole('button', { name: 'Importar', exact: true }).click();
    const dlg = page.getByRole('dialog', { name: 'Importar leads' });
    await dlg.getByLabel('Archivo para importar').setInputFiles({ name: 'base.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
    await expect(dlg.getByLabel('Columna de Teléfono *')).toHaveValue('1');
    await dlg.getByRole('button', { name: 'Revisar' }).click();
    await expect(dlg.getByText('se van a cargar')).toBeVisible();
    await dlg.getByRole('combobox', { name: /^¿A quién se asignan\?/ }).selectOption('vendedor');
    await dlg.getByRole('combobox', { name: /^Vendedor/ }).selectOption(String(d.ids.v2));
    await dlg.getByRole('button', { name: 'Importar 2 leads' }).click();
    await expect(page.getByText('Listo: se importaron 2 leads')).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: '[Prueba] Importado Uno' })).toBeVisible();
  });

  test('cargar a mano un teléfono que ya está: avisa y lleva al existente', async ({ page }) => {
    await loginRol(page, 'owner');
    await irA(page, 'Leads');
    await page.getByRole('button', { name: 'Nuevo Lead' }).click();
    await page.locator('#new-nombre').fill('[Prueba] Repetido');
    await page.locator('#new-telefono').fill(`+54 9 11 0000-0${SUF}`);
    await page.locator('#new-modelo').fill('Cronos');
    await page.getByRole('button', { name: 'Crear Lead' }).click();
    await expect(page.getByText('Ese teléfono ya está cargado')).toBeVisible();
    await expect(page.getByRole('dialog').getByText(/\[Prueba\] Importado Uno/)).toBeVisible();
    await page.getByRole('button', { name: 'Ver el que ya está' }).click();
    await expect(page).toHaveURL(/\/leads\/\d+$/);
    await expect(page.getByText('[Prueba] Importado Uno').first()).toBeVisible();
  });

  test.describe('en el celular (390 px)', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    test('la ventana de importar entra en el ancho', async ({ page }) => {
      await loginRol(page, 'owner');
      await irA(page, 'Leads');
      await page.getByRole('button', { name: 'Importar', exact: true }).click();
      const dlg = page.getByRole('dialog', { name: 'Importar leads' });
      await dlg.getByLabel('Archivo para importar').setInputFiles({ name: 'base.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
      await dlg.getByRole('button', { name: 'Revisar' }).click();
      await expect(dlg.getByText('ya estaban en el CRM')).toBeVisible();
      expect(await desbordes(page)).toEqual([]);
    });
  });

  test('limpieza: se borran los leads de prueba', async ({ page }) => {
    const d = datos();
    await loginRol(page, 'owner');
    const token = await page.evaluate(() => localStorage.getItem('token'));
    const h = { Authorization: `Bearer ${token}` };
    const r = await (await page.request.get(`${d.api}/t/${d.slug}/leads`, { headers: h, timeout: 60000 })).json();
    const leads = (r.leads || r) as { id: number; nombre: string }[];
    for (const l of leads.filter((x) => x.nombre.startsWith('[Prueba] Importado') || x.nombre === '[Prueba] Repetido')) {
      expect((await page.request.delete(`${d.api}/t/${d.slug}/leads/${l.id}`, { headers: h })).ok()).toBeTruthy();
    }
  });
});
