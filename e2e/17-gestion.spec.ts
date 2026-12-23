/**
 * Gestión del equipo, de punta a punta:
 *  - el dueño asigna una tarea sobre un lead; la vendedora la ve en "Mis Tareas" y la completa
 *  - el dueño asigna una meta del mes a la vendedora y aparece en Gestión de Metas
 *  - presupuesto personalizado: se completa y se descarga el PDF
 *  - reportes: performance por fuente (Dashboard), leads por equipo y proveedor (Análisis Diario), ranking por vendedor
 *  - leads sin atender: el nuevo aparece en el filtro y sale al dejarle una nota
 * Al final se borran la tarea y la meta de prueba.
 */
import { test, expect, loginRol, irA, datos } from './ayudas';

const RUN = Date.now().toString().slice(-6);
const TAREA = `[Prueba] Llamar por la cotización ${RUN}`;
const TEL_LEAD = '1155550001'; // lead base de la vendedora 1

test.describe.serial('gestión del equipo', () => {
  test('el dueño asigna una tarea y la vendedora la completa', async ({ page, browser }) => {
    await loginRol(page, 'owner');
    await irA(page, 'Asignar Tareas');
    await page.getByRole('button', { name: 'Asignar Nueva Tarea' }).click();
    const elegir = page.getByRole('dialog', { name: 'Elegir lead' });
    await elegir.getByLabel('Buscar lead').fill(TEL_LEAD);
    await elegir.getByRole('button', { name: /^Elegir / }).first().click();
    const dlg = page.getByRole('dialog', { name: 'Asignar tarea' });
    await dlg.getByLabel('Prioridad *').selectOption('alta');
    await dlg.getByLabel('Instrucciones para el Vendedor *').fill(TAREA);
    await dlg.getByRole('button', { name: /^✅ Asignar Tarea a / }).click();
    await expect(dlg).toBeHidden();
    await expect(page.getByText(TAREA)).toBeVisible();

    const v = await browser.newPage();
    await loginRol(v, 'vendedor');
    await irA(v, 'Mis Tareas');
    const fila = v.getByRole('listitem').filter({ hasText: TAREA });
    await expect(fila).toBeVisible();
    await expect(fila).toContainText('Alta');
    await fila.getByRole('button', { name: 'Completar' }).click();
    await expect(v.getByRole('listitem').filter({ hasText: TAREA })).toHaveCount(0);
    await v.close();
  });

  test('el dueño asigna una meta del mes', async ({ page }) => {
    await loginRol(page, 'owner');
    await irA(page, 'Gestión de Metas');
    await page.getByRole('button', { name: 'Asignar Meta' }).click();
    const dlg = page.getByRole('dialog', { name: 'Meta del vendedor' });
    const sel = dlg.getByLabel('Vendedor *');
    const valeria = (await sel.locator('option').allTextContents()).find((o) => o.startsWith('Valeria Vendedora'))!;
    await sel.selectOption({ label: valeria });
    await dlg.getByLabel('Meta de Ventas *').fill('7');
    await dlg.getByLabel('Meta de Leads Gestionados *').fill('40');
    await dlg.getByRole('button', { name: 'Asignar Meta' }).click();
    await expect(page.getByText('Meta guardada exitosamente')).toBeVisible();
    await expect(page.getByText('Valeria Vendedora').first()).toBeVisible();
  });

  test('presupuesto personalizado: se descarga el PDF', async ({ page }) => {
    await loginRol(page, 'owner');
    await irA(page, 'Leads');
    await page.getByPlaceholder(/Buscar por cliente/).fill(TEL_LEAD);
    const fila = page.getByRole('row').filter({ hasText: TEL_LEAD }).first();
    await fila.getByRole('button', { name: 'Generar presupuesto personalizado' }).click();
    const dlg = page.getByRole('dialog', { name: 'Presupuesto' });
    await dlg.locator('#plan-pensado').fill('Cronos Drive 1.3');
    await dlg.locator('#valor-plan').fill('$ 28.500.000');
    await dlg.locator('#anticipo').fill('$ 8.000.000');
    const descarga = page.waitForEvent('download');
    await dlg.getByRole('button', { name: /Generar este PDF/ }).click();
    const d = await descarga;
    expect(d.suggestedFilename()).toMatch(/\.pdf$/i);
    await expect(page.getByText('PDF descargado')).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar' }).click();
  });

  test('leads sin atender: aparece el nuevo y al dejarle una nota sale de la lista', async ({ page }) => {
    await loginRol(page, 'owner');
    const tel = `11${Date.now().toString().slice(-8)}`;
    const token = await page.evaluate(() => localStorage.getItem('token'));
    const d = datos();
    const h = { Authorization: `Bearer ${token}` };
    const alta = await page.request.post(`${d.api}/t/${d.slug}/leads`, { headers: h, data: { nombre: 'Sin Atender', telefono: tel, modelo: 'Cronos', assigned_to: d.ids.v1 } });
    expect(alta.ok()).toBeTruthy();
    const { lead } = await alta.json();
    await page.reload();
    await irA(page, 'Leads');
    await page.getByPlaceholder(/Buscar por cliente/).fill(tel);
    await page.getByRole('button', { name: /^Filtros/ }).click();
    const filtro = page.getByLabel('Filtrar por estado');
    const fila = page.getByRole('row').filter({ hasText: tel });
    await filtro.selectOption({ label: 'Sin atender (nadie los contactó)' });
    await expect(fila).toHaveCount(1);
    expect((await page.request.post(`${d.api}/t/${d.slug}/notas/leads/${lead.id}/notas`, { headers: h, data: { texto: 'Ya lo llamé' } })).ok()).toBeTruthy();
    await filtro.selectOption('');
    await filtro.selectOption({ label: 'Sin atender (nadie los contactó)' });
    await expect(fila).toHaveCount(0);
    expect((await page.request.delete(`${d.api}/t/${d.slug}/leads/${lead.id}`, { headers: h })).ok()).toBeTruthy();
  });

  test('reportes por fuente, por equipo y por vendedor', async ({ page }) => {
    await loginRol(page, 'owner');
    await irA(page, 'Dashboard');
    await expect(page.getByRole('heading', { name: 'Performance por Fuente' })).toBeVisible();
    await irA(page, 'Análisis Diario');
    await expect(page.getByRole('heading', { name: /Leads por (equipo|subequipo) y Proveedor/ })).toBeVisible();
    await irA(page, 'Ranking');
    await expect(page.getByText('Valeria Vendedora').first()).toBeVisible();
  });

  test('limpieza: se borran la tarea y la meta de prueba', async ({ page }) => {
    const d = datos();
    await loginRol(page, 'owner');
    const token = await page.evaluate(() => localStorage.getItem('token'));
    const h = { Authorization: `Bearer ${token}` };
    const tareas = await (await page.request.get(`${d.api}/t/${d.slug}/tareas`, { headers: h })).json();
    for (const t of (tareas.tareas || tareas || []) as { id: number; descripcion: string }[]) {
      if (String(t.descripcion).startsWith('[Prueba] Llamar por la cotización')) {
        expect((await page.request.delete(`${d.api}/t/${d.slug}/tareas/${t.id}`, { headers: h })).ok()).toBeTruthy();
      }
    }
    const metas = await (await page.request.get(`${d.api}/t/${d.slug}/metas`, { headers: h })).json();
    for (const m of (metas.metas || metas || []) as { id: number; vendedor_id: number }[]) {
      if (m.vendedor_id === d.ids.v1) expect((await page.request.delete(`${d.api}/t/${d.slug}/metas/${m.id}`, { headers: h })).ok()).toBeTruthy();
    }
  });
});
