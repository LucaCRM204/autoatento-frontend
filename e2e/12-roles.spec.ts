/**
 * Roles y permisos editables (pantalla "Roles y permisos"), en computadora y celular:
 *  - el dueño renombra un rol y el nombre nuevo se ve en Usuarios, sin volver a entrar
 *  - crea un rol con permisos limitados, le asigna un usuario y ese usuario no ve lo que no tiene
 *  - elimina un rol con usuarios: pide a qué rol pasarlos
 *  - un vendedor no ve la pantalla ni puede entrar por la API
 */
import { test, expect, loginRol, irA, datos, desbordes, URL_CRM } from './ayudas';

const TELE = { nombre: 'Tina Telemarketer', email: 'tina.roles@test.local' };

test.describe.serial('roles y permisos', () => {
  test('renombrar un rol: el nombre nuevo se ve en todo el CRM', async ({ page }) => {
    await loginRol(page, 'owner');
    await irA(page, 'Roles y permisos');
    await expect(page.getByRole('heading', { name: /Roles y permisos/ })).toBeVisible();
    const fila = page.getByRole('listitem').filter({ hasText: /^Vendedor/ });
    await fila.getByRole('button', { name: 'Editar' }).click();
    const dialogo = page.getByRole('dialog');
    await dialogo.getByLabel('Nombre').fill('Asesor Comercial');
    await dialogo.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Rol guardado')).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'Asesor Comercial' })).toBeVisible();

    await irA(page, 'Usuarios');
    await expect(page.getByRole('row').filter({ hasText: 'Asesor Comercial' }).first()).toBeVisible();
    // Lo vuelvo a su nombre para no tocar los otros E2E
    await irA(page, 'Roles y permisos');
    await page.getByRole('listitem').filter({ hasText: 'Asesor Comercial' }).getByRole('button', { name: 'Editar' }).click();
    await page.getByRole('dialog').getByLabel('Nombre').fill('Vendedor');
    await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Rol guardado')).toBeVisible();
  });

  test('rol nuevo con permisos limitados: su usuario solo ve lo que se tildó', async ({ page, browser }) => {
    await loginRol(page, 'owner');
    await irA(page, 'Roles y permisos');
    await page.getByRole('button', { name: 'Nuevo rol' }).click();
    const d = page.getByRole('dialog');
    await d.getByLabel('Nombre').fill('Telemarketer');
    await d.getByRole('radio', { name: 'Solo los suyos' }).check();
    await d.getByRole('checkbox', { name: 'Ver · Leads' }).check();
    await d.getByRole('checkbox', { name: 'Crear · Leads' }).check();
    await d.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Rol creado')).toBeVisible();

    await irA(page, 'Usuarios');
    await page.getByRole('button', { name: 'Nuevo Usuario' }).click();
    await page.getByLabel('Nombre').fill(TELE.nombre);
    await page.getByLabel('Email').fill(TELE.email);
    await page.getByLabel(/^Contraseña/).fill(datos().password);
    await page.locator('#u-role').selectOption({ label: 'Telemarketer' });
    await page.getByRole('button', { name: 'Crear usuario' }).click();
    await expect(page.getByRole('row').filter({ hasText: TELE.nombre })).toContainText('Telemarketer');

    const otra = await browser.newPage();
    // La contraseña la puso el dueño: primero tiene que elegir una propia
    await otra.goto(URL_CRM());
    await otra.getByLabel('Email').fill(TELE.email);
    await otra.getByLabel('Contraseña').fill(datos().password);
    await otra.getByRole('button', { name: 'Iniciar Sesión' }).click();
    await expect(otra.getByRole('heading', { name: 'Elegí una contraseña nueva' })).toBeVisible();
    await otra.getByRole('textbox', { name: 'Contraseña actual' }).fill(datos().password);
    await otra.getByRole('textbox', { name: /Contraseña nueva/ }).fill(`${datos().password}x`);
    await otra.getByRole('textbox', { name: 'Repetila' }).fill(`${datos().password}x`);
    await otra.getByRole('button', { name: 'Guardar contraseña' }).click();
    await expect(otra.getByRole('button', { name: 'Cerrar Sesión' })).toBeAttached();
    const nav = otra.getByRole('navigation');
    await expect(nav.getByRole('button', { name: /^Leads/ })).toBeVisible();
    for (const no of ['Usuarios', 'Roles y permisos', 'Auditoría', 'Configuración', 'Mi Equipo']) {
      await expect(nav.getByRole('button', { name: new RegExp(`^${no}`) })).toHaveCount(0);
    }
    await otra.close();
  });

  test('eliminar un rol con usuarios pide a qué rol pasarlos', async ({ page }) => {
    await loginRol(page, 'owner');
    await irA(page, 'Roles y permisos');
    await page.getByRole('button', { name: 'Eliminar Telemarketer' }).click();
    const d = page.getByRole('dialog');
    await expect(d).toContainText('Nadie puede quedar sin rol');
    await d.getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByText('Elegí a qué rol pasan sus usuarios')).toBeVisible();
    await d.getByLabel('Rol al que pasan los usuarios').selectOption({ label: 'Vendedor' });
    await d.getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByText(/Rol eliminado: 1 usuario pasó a Vendedor/)).toBeVisible();
    await irA(page, 'Auditoría');
    await expect(page.getByText(/eliminó un rol/i).first()).toBeVisible();
  });

  test('un vendedor no ve Roles ni entra por la API', async ({ page }) => {
    await loginRol(page, 'vendedor');
    await expect(page.getByRole('navigation').getByRole('button', { name: /^Roles y permisos/ })).toHaveCount(0);
    const r = await page.evaluate(async ({ api, slug }) => {
      const tok = localStorage.getItem('token');
      const res = await fetch(`${api}/roles`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}`, 'X-Tenant': slug }, body: JSON.stringify({ nombre: 'Hack', permisos: { leads: ['ver'] } }) });
      return res.status;
    }, { api: datos().api, slug: datos().slug });
    expect([401, 403]).toContain(r);
  });

  test('celular: la pantalla de roles entra en el ancho y el editor se puede usar', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await loginRol(page, 'owner');
    await irA(page, 'Roles y permisos');
    await expect(page.getByRole('heading', { name: /Roles y permisos/ })).toBeVisible();
    expect(await desbordes(page)).toEqual([]);
    await page.getByRole('listitem').filter({ hasText: /^Supervisor/ }).getByRole('button', { name: 'Editar' }).click();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Guardar' })).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  });
});
