import { test, expect, datos, desbordes, URL_CRM } from './ayudas';
import type { Page } from '@playwright/test';

/** Panel → Pase de equipos: cargar un equipo, vista previa, pasar, comparar y deshacer; en computadora y celular. */
async function entrar(page: Page) {
  await page.goto(`${URL_CRM()}/superadmin/pase`);
  await page.getByLabel('Email').fill(datos().superadmin.email);
  await page.getByLabel('Contraseña').fill(datos().superadmin.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Pase de equipos' })).toBeVisible();
}

for (const [donde, uso] of [['computadora', {}], ['celular', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]] as const) {
  test.describe(`pase de equipos en ${donde}`, () => {
    test.use(uso);
    test('se carga, se previsualiza, pasa recién al confirmar y se deshace', async ({ page }) => {
      const { slug, nombre } = datos().pase;
      const titulo = `Vera ${donde}`;
      await entrar(page);
      await page.getByRole('button', { name: 'Agregar equipo' }).click();
      await page.getByLabel('CRM de origen').selectOption('goldplan');
      const equipo = page.getByLabel(/^Equipo/);
      await expect(equipo.locator('option', { hasText: 'SUP VIEJO' })).toHaveCount(1);
      await equipo.selectOption({ label: (await equipo.locator('option', { hasText: 'SUP VIEJO' }).textContent())! });
      await page.getByLabel('CRM de destino').selectOption(slug);
      await page.getByLabel('Nombre de Vera Viejo en el CRM nuevo').fill(titulo);
      // Por defecto pasan bloqueados; en computadora se prueba sin bloqueo
      const bloqueados = donde === 'celular';
      const casilla = page.getByLabel(/Los usuarios pasan bloqueados/);
      await expect(casilla).toBeChecked();
      if (!bloqueados) await casilla.uncheck();
      expect(await desbordes(page)).toEqual([]);
      await page.getByRole('button', { name: 'Guardar y ver la vista previa' }).click();

      const crm = page.locator('section').filter({ has: page.getByRole('heading', { name: nombre }) });
      const fila = crm.getByRole('listitem').filter({ hasText: 'SUP VIEJO' }).first();
      await expect(fila).toContainText('3 usuarios · 1 lead');
      await fila.getByRole('button', { name: /SUP VIEJO/ }).click();
      await expect(fila.getByRole('cell', { name: new RegExp(titulo) })).toBeVisible();
      await expect(fila).toContainText('Vito Viejo: 1 de Volkswagen');
      expect(await desbordes(page)).toEqual([]);

      await fila.getByRole('button', { name: 'Pasar', exact: true }).click();
      const dialogo = page.getByRole('dialog');
      const ok = dialogo.getByRole('button', { name: 'Pasar', exact: true });
      await expect(ok).toBeDisabled();
      await dialogo.getByRole('textbox').fill(slug);
      await ok.click();
      await expect(fila).toContainText('Todo coincide con el CRM viejo', { timeout: 20000 });
      expect(await desbordes(page)).toEqual([]);

      // Quien pasó entra al CRM nuevo con su usuario (un nombre, no un email) y su clave de siempre, y ve su lead
      const otra = await page.context().newPage();
      await otra.goto(`${URL_CRM()}/t/${slug}`);
      await otra.getByLabel('Email o usuario').fill('VERA VIEJO');
      await otra.getByLabel('Contraseña').fill(datos().password);
      await otra.getByRole('button', { name: 'Iniciar Sesión' }).click();
      if (bloqueados) await expect(otra.getByText(/Tu usuario está bloqueado/)).toBeVisible();
      else {
        await expect(otra.getByRole('button', { name: 'Cerrar Sesión' })).toBeAttached();
        await expect(otra.getByText(titulo).first()).toBeAttached();
      }
      await otra.close();

      await fila.getByRole('button', { name: 'Deshacer' }).click();
      await dialogo.getByRole('textbox').fill(slug);
      await dialogo.getByRole('button', { name: 'Deshacer' }).click();
      await expect(fila).toContainText('Deshecho');
      await fila.getByRole('button', { name: 'Sacar' }).click();
      await dialogo.getByRole('button', { name: 'Sacar' }).click();
      await expect(crm).toHaveCount(0);
    });
  });
}

test('el Excel se baja con los equipos y, completo, se vuelve a leer', async ({ page }) => {
  await entrar(page);
  const baja = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Bajar Excel' }).click();
  const archivo = await (await baja).path();
  await page.getByLabel('Excel de equipos').setInputFiles({ name: 'equipos.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: (await import('node:fs')).readFileSync(archivo) });
  await expect(page.getByText(/sin completar/)).toBeVisible();
  await page.getByLabel('Excel de equipos').setInputFiles({ name: 'otro.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('no') });
  await expect(page.getByText(/tiene que ser el Excel/)).toBeVisible();
});
