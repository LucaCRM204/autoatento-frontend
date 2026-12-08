import fs from 'node:fs';
import { test, expect, loginRol, irA, login, ROLES } from './ayudas';

const NOMBRE = 'Cliente E2E Pulse';

test.describe.serial('leads', () => {
  test('crear, editar, asignar y mover un lead', async ({ page }) => {
    await loginRol(page, 'owner');
    await irA(page, 'Leads');

    // Crear (validación: sin nombre no deja)
    await page.getByRole('button', { name: 'Nuevo Lead' }).click();
    await page.getByRole('button', { name: 'Crear Lead' }).click();
    await expect(page.getByText(/complet|obligatori/i).first()).toBeVisible();
    await page.locator('#new-nombre').fill(NOMBRE);
    await page.locator('#new-telefono').fill('1155512345');
    await page.locator('#new-modelo').fill('Pulse');
    await page.getByRole('button', { name: 'Crear Lead' }).click();
    const fila = page.getByRole('row').filter({ hasText: NOMBRE });
    await expect(fila).toBeVisible();

    // Editar las observaciones y que queden guardadas
    await fila.getByRole('button', { name: 'Ver o editar observaciones' }).click();
    await page.locator('#observaciones-textarea').fill('Quiere financiar en 12 cuotas');
    await page.getByRole('button', { name: 'Guardar Observaciones' }).click();
    await expect(page.locator('#observaciones-textarea')).toHaveCount(0);

    // El reparto automático ya se lo dio a un vendedor activo
    await expect(fila).toContainText(/Valeria Vendedora|Víctor Vendedor/);

    // Reasignar a mano: primero sin asignar, después a Valeria
    for (const destino of ['Sin asignar', 'Valeria Vendedora']) {
      await fila.getByRole('button', { name: 'Reasignar lead' }).click();
      await page.getByText(destino, { exact: true }).last().click();
      await page.getByRole('button', { name: 'Reasignar Lead', exact: true }).click();
      await expect(fila).toContainText(destino);
    }

    // Mover de etapa
    await fila.getByRole('combobox').first().selectOption('interesado');
    await expect(fila.getByRole('combobox').first()).toHaveValue('interesado');

    // Después de recargar sigue todo igual (quedó en el servidor)
    await page.reload();
    await irA(page, 'Leads');
    const otra = page.getByRole('row').filter({ hasText: NOMBRE });
    await expect(otra).toContainText('Valeria Vendedora');
    await expect(otra.getByRole('combobox').first()).toHaveValue('interesado');
    await otra.getByRole('button', { name: 'Ver o editar observaciones' }).click();
    await expect(page.locator('#observaciones-textarea')).toHaveValue(/12 cuotas/);
  });

  test('la vendedora asignada lo ve; las etapas del sistema no se ofrecen a mano', async ({ page }) => {
    await loginRol(page, 'vendedor');
    await irA(page, 'Leads');
    const fila = page.getByRole('row').filter({ hasText: NOMBRE });
    await expect(fila).toBeVisible();
    await expect(fila.getByRole('combobox').first().locator('option[value="rechazado_supervisor"]')).toHaveCount(0);
  });

  test('exportar a Excel descarga un xlsx con los leads filtrados', async ({ page }) => {
    await login(page, ROLES.owner);
    await irA(page, 'Leads');
    await page.getByPlaceholder(/Buscar por cliente/).fill('Pulse');
    const [descarga] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Exportar Excel' }).click(),
    ]);
    expect(descarga.suggestedFilename()).toMatch(/^leads-\d{4}-\d{2}-\d{2}\.xlsx$/);
    const archivo = await descarga.path();
    const bytes = fs.readFileSync(archivo!);
    expect(bytes.subarray(0, 2).toString()).toBe('PK'); // un xlsx es un zip
    await expect(page.getByText(/exportad|descarg/i).first()).toBeVisible();
  });
});
