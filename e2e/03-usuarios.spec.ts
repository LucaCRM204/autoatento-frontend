import { test, expect, loginRol, irA, login, datos, ultimoMail, linkLocal } from './ayudas';

const NUEVO = { nombre: 'Nora Nueva', email: 'nora@test.local' };
const PROV = { nombre: 'Pablo Provisorio', email: 'pablo@test.local' };

test.describe.serial('usuarios', () => {
  test('invitar: el usuario nuevo elige su contraseña desde el email y entra', async ({ page, browser }) => {
    await loginRol(page, 'owner');
    await irA(page, 'Usuarios');
    await page.getByRole('button', { name: 'Nuevo Usuario' }).click();
    await page.getByLabel('Nombre').fill(NUEVO.nombre);
    await page.getByLabel('Email').fill(NUEVO.email);
    await page.locator('#u-role').selectOption({ label: 'Vendedor' });
    await page.getByRole('button', { name: 'Crear usuario' }).click();
    await expect(page.getByText(`Le mandamos a ${NUEVO.email}`)).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: NUEVO.nombre })).toBeVisible();

    const mail = await ultimoMail(NUEVO.email);
    const otra = await browser.newPage();
    await otra.goto(linkLocal(mail.link!));
    await otra.getByPlaceholder(/Contraseña \(mínimo/).fill(datos().password);
    await otra.getByPlaceholder('Repetila').fill(datos().password);
    await otra.getByRole('button', { name: 'Guardar contraseña' }).click();
    await expect(otra.getByRole('heading', { name: '¡Listo!' })).toBeVisible();
    await login(otra, NUEVO.email);
    await otra.close();
  });

  test('dar de baja: muestra qué pasa, reparte sus leads y no puede entrar más', async ({ page }) => {
    await loginRol(page, 'owner');
    await irA(page, 'Usuarios');
    await page.getByRole('button', { name: 'Dar de baja a Víctor Vendedor' }).click();
    const dialogo = page.getByRole('dialog');
    await expect(dialogo).toContainText('Sus 3 leads abiertos se reparten');
    await dialogo.getByRole('button', { name: 'Dar de baja' }).click();
    await expect(page.getByText('Víctor Vendedor quedó dado de baja. 3 leads pasaron a otros vendedores.')).toBeVisible();

    // Sus leads quedaron con otra persona
    await irA(page, 'Leads');
    await page.getByPlaceholder(/Buscar por cliente/).fill('Cliente de Víctor');
    const filas = page.getByRole('row').filter({ hasText: 'Cliente de Víctor' });
    await expect(filas).toHaveCount(3);
    await expect(filas.filter({ hasText: 'Víctor Vendedor' })).toHaveCount(0);

    // Y él ya no entra
    // Cerrar sesión recarga la página y vuelve al ingreso
    await page.getByRole('button', { name: 'Cerrar Sesión' }).click();
    await expect(page.getByRole('button', { name: 'Iniciar Sesión' })).toBeVisible();
    await page.getByLabel('Email').fill('vend2@test.local');
    await page.getByLabel('Contraseña').fill(datos().password);
    await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
    await expect(page.getByText(/baja|desactivad|inactiv/i)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cerrar Sesión' })).toHaveCount(0);
  });

  test('contraseña provisoria: al entrar tiene que elegir una propia', async ({ page, browser }) => {
    await loginRol(page, 'owner');
    await irA(page, 'Usuarios');
    await page.getByRole('button', { name: 'Nuevo Usuario' }).click();
    await page.getByLabel('Nombre').fill(PROV.nombre);
    await page.getByLabel('Email').fill(PROV.email);
    await page.locator('#u-pass').fill('provisoria-123');
    await page.locator('#u-role').selectOption({ label: 'Vendedor' });
    await page.getByRole('button', { name: 'Crear usuario' }).click();
    const fila = page.getByRole('row').filter({ hasText: PROV.nombre });
    await expect(fila).toBeVisible();
    await expect(fila.getByText('Cambia la clave al entrar')).toBeVisible();

    const otra = await browser.newPage();
    await otra.goto(page.url());
    await otra.getByLabel('Email').fill(PROV.email);
    await otra.getByLabel('Contraseña').fill('provisoria-123');
    await otra.getByRole('button', { name: 'Iniciar Sesión' }).click();
    await expect(otra.getByRole('heading', { name: 'Elegí una contraseña nueva' })).toBeVisible();
    await otra.getByPlaceholder('Contraseña actual').fill('provisoria-123');
    await otra.getByPlaceholder(/Contraseña nueva/).fill(datos().password);
    await otra.getByPlaceholder('Repetila').fill(datos().password);
    await otra.getByRole('button', { name: 'Guardar contraseña' }).click();
    await expect(otra.getByRole('button', { name: 'Cerrar Sesión' })).toBeAttached();
    await otra.close();
  });

  test('bloquear y desbloquear desde Usuarios → Editar (Accesos)', async ({ page, browser }) => {
    await loginRol(page, 'owner');
    await irA(page, 'Usuarios');
    await page.getByRole('row').filter({ hasText: PROV.nombre }).getByTitle('Editar usuario').click();
    await expect(page.getByText('Accesos', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Bloquear', exact: true }).click();
    await page.getByRole('dialog', { name: `Bloquear a ${PROV.nombre}` }).getByRole('button', { name: 'Bloquear' }).click();
    await expect(page.getByText(`${PROV.nombre} quedó bloqueado`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Desbloquear' })).toBeVisible();

    const otra = await browser.newPage();
    await otra.goto(page.url());
    await otra.getByLabel('Email').fill(PROV.email);
    await otra.getByLabel('Contraseña').fill(datos().password);
    await otra.getByRole('button', { name: 'Iniciar Sesión' }).click();
    await expect(otra.getByText(/bloqueado/i)).toBeVisible();

    await page.getByRole('button', { name: 'Desbloquear' }).click();
    await expect(page.getByText(`${PROV.nombre} puede volver a entrar`)).toBeVisible();
    await login(otra, PROV.email);
    await otra.close();

    // Link de contraseña para copiar (no se muestra la contraseña: se manda un link)
    await page.getByRole('button', { name: 'Link de contraseña' }).click();
    await page.getByRole('button', { name: 'Generar link para copiar' }).click();
    await expect(page.getByRole('textbox', { name: 'Link', exact: true })).toHaveValue(/\/restablecer\?token=/);
    await page.getByRole('button', { name: 'Listo' }).click();
  });
});
