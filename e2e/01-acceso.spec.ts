import { test, expect, login, loginRol, datos, ultimoMail, linkLocal, URL_CRM, ROLES, type Rol } from './ayudas';

test.describe('ingreso', () => {
  test('con la contraseña mal muestra un error claro y no entra', async ({ page }) => {
    await page.goto(URL_CRM());
    await page.getByLabel('Email').fill(ROLES.owner);
    await page.getByLabel('Contraseña').fill('no-es-esta');
    await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
    await expect(page.getByText(/incorrect/i)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cerrar Sesión' })).toHaveCount(0);
  });

  // Cada rol ve solo lo que puede usar (lo que no, no aparece)
  const MENU: Record<Rol, { ve: string[]; noVe: string[] }> = {
    owner: { ve: ['Dashboard', 'Leads', 'Usuarios', 'Configuración', 'Ranking'], noVe: [] },
    director: { ve: ['Usuarios', 'Configuración'], noVe: [] },
    gerente: { ve: ['Usuarios', 'Gestión de Metas'], noVe: ['Configuración'] },
    supervisor: { ve: ['Leads', 'Gestión de Metas'], noVe: ['Usuarios', 'Configuración'] },
    vendedor: { ve: ['Leads', 'Mis Tareas', 'Agenda'], noVe: ['Usuarios', 'Configuración', 'Gestión de Metas', 'Agente IA', 'WhatsApp Admin'] },
  };
  for (const rol of Object.keys(MENU) as Rol[]) {
    test(`${rol}: entra y ve solo su menú`, async ({ page }) => {
      await loginRol(page, rol);
      const nav = page.getByRole('navigation');
      for (const s of MENU[rol].ve) await expect(nav.getByRole('button', { name: new RegExp(`^${s}`) })).toBeVisible();
      for (const s of MENU[rol].noVe) await expect(nav.getByRole('button', { name: new RegExp(`^${s}`) })).toHaveCount(0);
      // Exportar a Excel: solo jefes
      await nav.getByRole('button', { name: /^Leads/ }).click();
      await expect(page.getByRole('button', { name: 'Exportar Excel' })).toHaveCount(rol === 'vendedor' ? 0 : 1);
    });
  }

  test('recuperar la contraseña por email y entrar con la nueva', async ({ page }) => {
    const email = ROLES.director;
    await page.goto(URL_CRM());
    await page.getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click();
    await expect(page.getByRole('heading', { name: 'Recuperar contraseña' })).toBeVisible();
    await page.getByPlaceholder('tu@email.com').fill(email);
    await page.getByRole('button', { name: 'Enviar link' }).click();
    await expect(page.getByText(/revisá spam/i)).toBeVisible();

    const mail = await ultimoMail(email);
    expect(mail.asunto).toMatch(/contraseña/i);
    await page.goto(linkLocal(mail.link!));
    // La nueva es la misma de prueba: así el resto de los tests sigue entrando igual
    await page.getByPlaceholder(/Contraseña \(mínimo/).fill(datos().password);
    await page.getByPlaceholder('Repetila').fill(datos().password);
    await page.getByRole('button', { name: 'Guardar contraseña' }).click();
    await expect(page.getByRole('heading', { name: '¡Listo!' })).toBeVisible();
    await page.getByRole('button', { name: 'Ir a iniciar sesión' }).click();
    await login(page, email);

    // El link sirve una sola vez
    await page.goto(linkLocal(mail.link!));
    await expect(page.getByRole('heading', { name: 'Link vencido' })).toBeVisible();
  });
});
