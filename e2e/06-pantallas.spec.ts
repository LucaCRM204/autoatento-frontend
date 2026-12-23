import { test, expect, loginRol, desbordes, datos, URL_CRM, type Rol } from './ayudas';

/**
 * Todas las pantallas de cada rol, en un celular de 390 px: nada se sale de la
 * pantalla y la consola queda limpia (lo revisa el fixture "consola").
 */
const ROLES_A_REVISAR: Rol[] = ['owner', 'director', 'gerente', 'supervisor', 'vendedor'];

test.describe('pantallas en el celular (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  for (const rol of ROLES_A_REVISAR) {
    test(`${rol}: todas sus pantallas entran en 390 px`, async ({ page }) => {
      await loginRol(page, rol);
      await page.getByRole('button', { name: 'Abrir menú' }).click();
      const nombres = (await page.getByRole('navigation').getByRole('button').allInnerTexts()).map((t) => t.split('\n')[0].trim());
      await page.getByRole('button', { name: 'Cerrar menú' }).click();
      expect(nombres.length).toBeGreaterThan(3);
      const problemas: Record<string, string[]> = {};
      for (const nombre of nombres) {
        await page.getByRole('button', { name: 'Abrir menú' }).click();
        await page.getByRole('navigation').getByRole('button', { name: new RegExp(`^${nombre}`) }).click();
        await page.waitForLoadState('networkidle');
        const d = await desbordes(page);
        if (d.length) problemas[nombre] = d;
      }
      expect(problemas).toEqual({});
    });
  }

  test('panel superadmin: todas las pantallas entran en 390 px', async ({ page }) => {
    await page.goto(`${URL_CRM()}/superadmin`);
    await page.getByLabel('Email').fill(datos().superadmin.email);
    await page.getByLabel('Contraseña').fill(datos().superadmin.password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('button', { name: 'Salir' })).toBeVisible(); // adentro del panel: si no, se medía el login
    const problemas: Record<string, string[]> = {};
    for (const ruta of ['', '/pase', '/ia', '/avisos', '/uso', '/errores', '/auditoria', '/nuevo']) {
      await page.goto(`${URL_CRM()}/superadmin${ruta}`);
      await page.waitForLoadState('networkidle');
      if (!ruta) await expect(page.getByRole('button', { name: new RegExp(datos().slug) }).first()).toBeVisible(); // con la lista cargada
      const d = await desbordes(page);
      if (d.length) problemas[ruta || '/'] = d;
    }
    expect(problemas).toEqual({});
  });
});
