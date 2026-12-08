import type { Page } from '@playwright/test';
import { test, expect, datos, desbordes, tokenSuperadmin, URL_CRM } from './ayudas';

/**
 * Atiendex (cuentas con producto "atiendex"): la app propia con el tema oscuro.
 *  - atx:     cuenta con la demo de barbería cargada (agenda, clientes, métricas)
 *  - atxAlta: cuenta recién creada (el asistente de alta aparece solo)
 * El dueño es owner@test.local con la contraseña de prueba.
 */
async function entrar(page: Page, slug: string) {
  await page.goto(`${URL_CRM()}/t/${slug}`);
  await expect(page.getByText('Tu recepcionista 24/7')).toBeVisible();
  await page.getByLabel('Email').fill('owner@test.local');
  await page.getByLabel('Contraseña').fill(datos().password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page.getByRole('button', { name: 'Salir' }).first()).toBeAttached();
}

/** Va a una sección del menú lateral (en el celular abre el menú primero). */
async function ir(page: Page, seccion: string) {
  const menu = page.getByRole('button', { name: 'Abrir menú' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('navigation', { name: 'Menú' }).filter({ visible: true }).getByRole('button', { name: seccion, exact: true }).click();
}

/** Próximos martes a viernes (la barbería demo atiende de martes a sábado). */
function proximosDias(n: number): string[] {
  const out: string[] = [];
  const d = new Date();
  for (let i = 2; out.length < n && i < 40; i++) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
    if (x.getDay() >= 2 && x.getDay() <= 5) out.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`);
  }
  return out;
}

test.describe.serial('Atiendex', () => {
  test('asistente de alta: rubro, servicios, equipo, WhatsApp, prueba y listo', async ({ page }) => {
    await entrar(page, datos().atxAlta.slug);
    await expect(page.getByRole('heading', { name: 'Armemos tu recepcionista' })).toBeVisible();
    await page.getByRole('button', { name: 'Barbería' }).click();

    await expect(page.getByRole('heading', { name: 'Servicios y precios' })).toBeVisible();
    await expect(page.getByLabel('Servicio').first()).toHaveValue('Corte');
    await page.getByLabel('Precio $').first().fill('12000');
    await page.getByRole('button', { name: 'Guardar y seguir' }).click();

    await expect(page.getByRole('heading', { name: '¿Quiénes atienden y cuándo?' })).toBeVisible();
    await page.getByLabel('Nombre de quien atiende').first().fill('Nico');
    await page.getByRole('button', { name: 'Guardar y seguir' }).click();

    await expect(page.getByRole('heading', { name: 'Conectá el WhatsApp del negocio' })).toBeVisible();
    await page.getByRole('button', { name: 'Seguir', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Probá a tu recepcionista' })).toBeVisible();
    await page.getByRole('button', { name: 'Seguir', exact: true }).click();
    await expect(page.getByRole('heading', { name: '¡Listo!' })).toBeVisible();
    await page.getByRole('button', { name: 'Ir a la agenda' }).click();

    await expect(page.getByTestId('grilla-agenda')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Terminar el alta →' })).toHaveCount(0);
    // Entrar de nuevo no vuelve a mostrar el asistente
    await page.reload();
    await expect(page.getByTestId('grilla-agenda')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Armemos tu recepcionista' })).toHaveCount(0);
  });

  test('agenda: dar un turno a mano, verlo en la grilla y moverlo', async ({ page }) => {
    await entrar(page, datos().atx.slug);
    await expect(page.getByTestId('grilla-agenda')).toBeVisible();
    // La demo trae turnos: la grilla de hoy o de los próximos días no está vacía
    await page.getByRole('button', { name: 'Nuevo turno', exact: true }).click();
    const dialogo = page.getByRole('dialog', { name: 'Nuevo turno' });
    await dialogo.getByLabel('Nombre del cliente').fill('Cliente E2E Atiendex');
    await dialogo.getByLabel('Teléfono del cliente').fill('11 5555 0101');
    await dialogo.getByLabel('Quién atiende').selectOption({ label: 'Nico' });
    // Primer día con lugar
    let fecha = '';
    for (const f of proximosDias(8)) {
      await dialogo.getByLabel('Día').fill(f);
      const libres = dialogo.getByLabel('Horarios libres').getByRole('button');
      const sinLugar = dialogo.getByText(/No hay horarios libres/);
      await expect(libres.first().or(sinLugar)).toBeVisible();
      if (await libres.count()) { await libres.first().click(); fecha = f; break; }
    }
    expect(fecha, 'algún día con lugar').not.toBe('');
    await dialogo.getByRole('checkbox', { name: /confirmación por WhatsApp/ }).uncheck();
    await dialogo.getByRole('button', { name: 'Guardar turno' }).click();
    await expect(dialogo).toHaveCount(0);

    // Se ve en la grilla de ese día
    await page.getByLabel('Elegir fecha').fill(fecha);
    const turno = page.getByTestId('turno').filter({ hasText: 'Cliente E2E Atiendex' });
    await expect(turno).toBeVisible();
    await turno.click();
    const detalle = page.getByRole('dialog', { name: 'Turno' });
    await expect(detalle.getByText('Cliente E2E Atiendex')).toBeVisible();
    await detalle.getByRole('button', { name: 'Mover', exact: true }).click();
    const otros = detalle.getByLabel('Horarios libres').getByRole('button');
    await expect(otros.first()).toBeVisible();
    await otros.last().click();
    await detalle.getByRole('button', { name: /^Mover a / }).click();
    await expect(page.getByText('Turno movido')).toBeVisible();
  });

  test('clientes, mensajes, recepcionista, métricas, configuración y accesos abren sin errores', async ({ page }) => {
    await entrar(page, datos().atx.slug);
    await ir(page, 'Clientes');
    await page.getByPlaceholder(/Buscar/).first().fill('Cliente E2E');
    await expect(page.getByText('Cliente E2E Atiendex').first()).toBeVisible();
    await ir(page, 'Mensajes');
    await ir(page, 'Recepcionista');
    await expect(page.getByText(/Nico/).first()).toBeVisible();
    await ir(page, 'Métricas');
    await expect(page.getByText(/Ocupación/i).first()).toBeVisible();
    await ir(page, 'Configuración');
    await expect(page.getByText('Corte y barba').first()).toBeVisible();
    await ir(page, 'Accesos');
    await expect(page.getByText('owner@test.local').first()).toBeVisible();
    await ir(page, 'Mi cuenta');
    await ir(page, 'Agenda');
    await expect(page.getByTestId('grilla-agenda')).toBeVisible();
  });

  test('las rutas del embudo de ventas están cerradas para una cuenta Atiendex', async ({ page }) => {
    const d = datos();
    const login = await page.request.post(`${d.api}/t/${d.atx.slug}/auth/login`, { data: { email: 'owner@test.local', password: d.password } });
    expect(login.ok()).toBeTruthy();
    const { token } = await login.json();
    const h = { Authorization: `Bearer ${token}` };
    expect((await page.request.get(`${d.api}/t/${d.atx.slug}/leads`, { headers: h })).status()).toBe(403);
    expect((await page.request.get(`${d.api}/t/${d.atx.slug}/agenda/resumen`, { headers: h })).ok()).toBeTruthy();
  });

  test('una cuenta del CRM con el módulo de agenda ve "Turnos (Atiendex)" con el tema claro', async ({ page }) => {
    const d = datos();
    const tk = await tokenSuperadmin(page);
    const r = await page.request.patch(`${d.api}/superadmin/tenants/${d.wa.id}`, { headers: { Authorization: `Bearer ${tk}` }, data: { modulos: { agenda: true } } });
    expect(r.ok()).toBeTruthy();
    await page.goto(`${URL_CRM()}/t/${d.wa.slug}`);
    await page.getByLabel('Email').fill('owner@test.local');
    await page.getByLabel('Contraseña').fill(d.password);
    await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
    await expect(page.getByRole('button', { name: 'Cerrar Sesión' })).toBeAttached();
    await page.getByRole('navigation').getByRole('button', { name: /^Turnos \(Atiendex\)/ }).click();
    await expect(page.locator('.atx.atx-claro')).toBeVisible();
    await expect(page.getByTestId('grilla-agenda').or(page.getByText(/Armemos tu recepcionista|Todavía no hay profesionales/).first())).toBeVisible();
    await page.request.patch(`${d.api}/superadmin/tenants/${d.wa.id}`, { headers: { Authorization: `Bearer ${tk}` }, data: { modulos: { agenda: false } } });
  });

  test.describe('en el celular (390 px)', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    test('todas las secciones entran en 390 px', async ({ page }) => {
      await entrar(page, datos().atx.slug);
      for (const s of ['Agenda', 'Clientes', 'Mensajes', 'Recepcionista', 'Métricas', 'Configuración', 'Accesos', 'Mi cuenta']) {
        await ir(page, s);
        await page.waitForLoadState('networkidle');
        const d = await desbordes(page);
        expect(d, `${s}: nada se sale de la pantalla`).toEqual([]);
      }
    });
  });
});
