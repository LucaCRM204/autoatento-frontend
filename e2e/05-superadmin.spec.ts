import type { Page } from '@playwright/test';
import { test, expect, datos, URL_CRM } from './ayudas';

async function entrarPanel(page: Page) {
  await page.goto(`${URL_CRM()}/superadmin`);
  await page.getByLabel('Email').fill(datos().superadmin.email);
  await page.getByLabel('Contraseña').fill(datos().superadmin.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('button', { name: '+ Nuevo tenant' })).toBeVisible();
}

test.describe.serial('panel superadmin', () => {
  test('crear un tenant, suspenderlo y reactivarlo', async ({ page }) => {
    const { alta } = datos();
    await entrarPanel(page);
    await page.getByRole('button', { name: '+ Nuevo tenant' }).click();
    await page.getByLabel('Nombre visible').fill('Cliente Alta E2E');
    await page.getByLabel('Slug').fill(alta.slug);
    await page.getByRole('group', { name: 'Rubro' }).getByRole('button').first().click();
    await page.getByRole('button', { name: /Base existente/ }).click();
    await page.getByLabel('Connection string').fill(alta.dbUrl);
    // Owner invitado por email (opción por defecto): no se le pone contraseña
    await page.getByLabel('Email', { exact: true }).fill('duenio@alta.test');
    await page.getByLabel('Nombre', { exact: true }).fill('Dueño Alta');
    await expect(page.getByLabel('Invitar al dueño por email')).toBeChecked();
    await page.getByRole('button', { name: 'Crear tenant' }).click();
    await expect(page.getByRole('button', { name: 'Suspender' })).toBeVisible({ timeout: 60_000 });

    // Suspender: el CRM del cliente muestra "Cuenta suspendida"
    await page.getByRole('button', { name: 'Suspender' }).click();
    await page.getByLabel('Motivo (queda en la auditoría)').fill('Prueba E2E');
    await page.getByRole('dialog').getByRole('button', { name: 'Suspender' }).click();
    await expect(page.getByRole('button', { name: 'Reactivar' })).toBeVisible();
    const crm = await page.context().newPage();
    await crm.goto(`${URL_CRM()}/t/${alta.slug}`);
    await expect(crm.getByText(/Cuenta suspendida/i)).toBeVisible();

    // Reactivar: el CRM vuelve a mostrar el ingreso
    await page.getByRole('button', { name: 'Reactivar' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Reactivar' }).click();
    await expect(page.getByRole('button', { name: 'Suspender' })).toBeVisible();
    await expect.poll(async () => {
      await crm.reload();
      return crm.getByRole('button', { name: 'Iniciar Sesión' }).isVisible();
    }, { timeout: 20_000 }).toBe(true);
    await crm.close();
  });

  test('los errores del navegador quedan en el panel', async ({ page, consola }) => {
    await page.goto(URL_CRM());
    await page.evaluate(() => { setTimeout(() => { throw new Error('Error de prueba E2E en el navegador'); }); });
    await expect.poll(() => consola.some((c) => c.includes('Error de prueba E2E'))).toBe(true);
    consola.length = 0; // era a propósito

    await entrarPanel(page);
    await page.getByRole('link', { name: 'Errores' }).or(page.getByRole('button', { name: 'Errores' })).first().click();
    await expect(page.getByText('Error de prueba E2E en el navegador').first()).toBeVisible();
  });

  test('Usuarios de una cuenta: estado, último ingreso y link de contraseña; Mi cuenta', async ({ page }) => {
    const { tenantId } = datos();
    await entrarPanel(page);
    await page.goto(`${URL_CRM()}/superadmin/t/${tenantId}/usuarios`);
    await expect(page.getByRole('heading', { name: /Usuarios \(\d+\)/ })).toBeVisible();
    const owner = page.getByRole('listitem').filter({ hasText: 'owner@test.local' });
    await expect(owner.getByText(/Último ingreso:/)).toBeVisible();
    await owner.getByRole('button', { name: 'Link de contraseña' }).click();
    await page.getByRole('button', { name: 'Generar link para copiar' }).click();
    await expect(page.getByRole('textbox', { name: 'Link', exact: true })).toHaveValue(/\/restablecer\?token=/);
    await page.getByRole('button', { name: 'Listo' }).click();

    // Mi cuenta: el formulario para cambiar la contraseña del panel
    await page.getByRole('button', { name: /Mi cuenta/ }).first().click();
    await expect(page.getByRole('heading', { name: 'Cambiar mi contraseña' })).toBeVisible();
    await page.getByLabel('Contraseña actual').fill('mala-mala-mala');
    await page.getByLabel('Contraseña nueva').fill('una-clave-larga-1');
    await page.getByLabel('Repetila').fill('una-clave-larga-1');
    await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
    await expect(page.getByText('La contraseña actual no es correcta')).toBeVisible();
  });
});
