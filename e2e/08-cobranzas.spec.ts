import type { Page } from '@playwright/test';
import { test, expect, datos, URL_CRM, loginRol, irA, desbordes, tokenSuperadmin } from './ayudas';

async function entrarPanel(page: Page) {
  await page.goto(`${URL_CRM()}/superadmin`);
  await page.getByLabel('Email').fill(datos().superadmin.email);
  await page.getByLabel('Contraseña').fill(datos().superadmin.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('button', { name: '+ Nuevo tenant' })).toBeVisible();
}

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test.describe.serial('cobranzas', () => {
  test('panel: datos de facturación, precio acordado, setup 50 % + 50 % y Cobranzas', async ({ page }) => {
    const d = datos();
    await entrarPanel(page);
    await page.goto(`${URL_CRM()}/superadmin/t/${d.tenantId}/facturacion`);
    await expect(page.getByRole('heading', { name: 'Datos de facturación' })).toBeVisible();
    await page.getByLabel('Razón social').fill('Concesionaria E2E SRL');
    await page.getByLabel('Número').fill('30712345671');
    await page.getByLabel('Email de facturación').fill('facturas@e2e.test');
    await page.getByLabel(/Fecha de alta/).fill('2026-11-05');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByText('Datos de facturación guardados')).toBeVisible();

    // Precio acordado: abono propio, distinto del plan
    await page.getByLabel(/^Abono mensual/).fill('99000');
    await page.getByLabel(/Motivo/).fill('Acuerdo E2E');
    await page.getByRole('button', { name: 'Guardar precios' }).click();
    await expect(page.getByText(/Precios guardados: rigen desde/)).toBeVisible();
    await expect(page.getByText(/abono \$\s?99\.000,00/).first()).toBeVisible();

    // Setup 50 % y 50 %
    await page.getByLabel('Precio del setup').fill('300000');
    await page.getByRole('button', { name: 'Cobrar setup' }).click();
    await expect(page.getByText('Setup: 50 % al inicio').first()).toBeVisible();
    // El 50 % a la entrega se genera recién al marcar "Entregado"
    await expect(page.getByText(/Falta el 50 % a la entrega/)).toBeVisible();
    await expect(page.getByText(/#\d+ · Setup: 50 % a la entrega/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Entregado', exact: true }).click();
    await expect(page.getByText(/#\d+ · Setup: 50 % a la entrega/)).toBeVisible();
    await expect(page.getByText(/Setup entregado el/)).toBeVisible();

    await page.goto(`${URL_CRM()}/superadmin/cobranzas`);
    await expect(page.getByRole('heading', { name: 'Cobranzas', exact: true })).toBeVisible();
    await expect(page.getByText('Monotributo: ingresos de 12 meses')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ajuste por IPC' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Simulacro de cobranzas automáticas' })).toBeVisible();

    // Estado del sistema: semáforo por área (sin secretos)
    await page.goto(`${URL_CRM()}/superadmin/sistema`);
    await expect(page.getByRole('heading', { name: 'Estado del sistema' })).toBeVisible();
    for (const area of ['Mercado Pago', 'Cobranzas automáticas', 'Factura electrónica (ARCA)', 'Mails', 'Backups', 'Errores', 'WhatsApp de cada cuenta']) {
      await expect(page.getByRole('heading', { name: area })).toBeVisible();
    }
  });

  test('cliente: Mi cuenta → Facturación, transferencia con monto único y comprobante; el panel lo confirma', async ({ page }) => {
    await loginRol(page, 'owner');
    await irA(page, 'Mi cuenta');
    await expect(page.getByRole('heading', { name: 'Facturación', exact: true })).toBeVisible();
    await expect(page.getByText('Para pagar')).toBeVisible();
    const cobro = page.locator('div.rounded-lg.border', { hasText: 'Setup: 50 % al inicio' }).first();
    await cobro.getByRole('button', { name: 'Pagar por transferencia' }).click();
    await expect(cobro.getByText(/Transferí exactamente \$\s?150\.000,\d\d/)).toBeVisible();
    await cobro.locator('input[type=file]').setInputFiles({ name: 'comprobante.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByText('Recibimos el comprobante. Te avisamos cuando lo confirmemos.')).toBeVisible();
    await expect(cobro.getByText('Ya recibimos tu comprobante')).toBeVisible();

    await entrarPanel(page);
    await page.goto(`${URL_CRM()}/superadmin/cobranzas`);
    const fila = page.locator('li', { hasText: 'Setup: 50 % al inicio' }).first();
    await fila.getByRole('button', { name: 'Confirmar pago' }).click();
    await expect(page.getByText('Transferencia confirmada')).toBeVisible({ timeout: 30_000 });
  });

  test('mora: banner en el CRM con el bot sin IA, y vuelve a la normalidad al pagar', async ({ page }) => {
    const d = datos();
    const sa = await tokenSuperadmin(page);
    const h = { Authorization: `Bearer ${sa}` };
    // Lo pendiente del setup (la segunda mitad) se anula para que el atraso sea solo el del abono
    const antes = await (await page.request.get(`${d.api}/superadmin/tenants/${d.tenantId}/facturacion`, { headers: h })).json();
    for (const c of antes.cobros.filter((x: { estado: string }) => x.estado === 'pendiente' || x.estado === 'vencido')) {
      expect((await page.request.post(`${d.api}/superadmin/cobros/${c.id}/anular`, { headers: h, data: { motivo: 'E2E: se cobra a la entrega' } })).ok()).toBeTruthy();
    }
    // Abono de febrero y 12 días de atraso (fechas simuladas: solo fuera de producción)
    expect((await page.request.post(`${d.api}/superadmin/cobranzas/correr`, { headers: h, data: { hoy: '2027-02-05' } })).ok()).toBeTruthy();
    expect((await page.request.post(`${d.api}/superadmin/cobranzas/correr`, { headers: h, data: { hoy: '2027-02-22' } })).ok()).toBeTruthy();
    await loginRol(page, 'vendedor');
    await expect(page.getByRole('alert').filter({ hasText: 'el bot dejó de responder con IA' })).toBeVisible();
    await expect(page.getByText('Avisale al dueño de la cuenta.')).toBeVisible();

    // Se paga todo lo pendiente: al día
    const f = await (await page.request.get(`${d.api}/superadmin/tenants/${d.tenantId}/facturacion`, { headers: h })).json();
    for (const c of f.cobros.filter((x: { estado: string }) => x.estado === 'pendiente' || x.estado === 'vencido')) {
      expect((await page.request.post(`${d.api}/superadmin/cobros/${c.id}/confirmar`, { headers: h, data: {} })).ok()).toBeTruthy();
    }
    await page.reload();
    await expect(page.getByRole('button', { name: 'Cerrar Sesión' })).toBeAttached();
    await expect(page.getByRole('alert').filter({ hasText: 'pago vencido' })).toHaveCount(0);
  });

  test('en un celular de 390 px: Mi cuenta → Facturación entra sin desbordes', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginRol(page, 'owner');
    await irA(page, 'Mi cuenta');
    await expect(page.getByText('Historial de cobros y facturas')).toBeVisible();
    await expect(page.getByText('Datos de facturación')).toBeVisible();
    expect(await desbordes(page)).toEqual([]);
  });

  test('Bot de WhatsApp de PymeAtenta: ajustes, entrenamiento y chats se ven y se guardan', async ({ page }) => {
    await entrarPanel(page);
    await page.getByRole('button', { name: 'Bot de WhatsApp' }).click();
    await expect(page.getByRole('heading', { name: 'Bot de WhatsApp de PymeAtenta' })).toBeVisible();
    for (const t of ['Conexión', 'Avisos para vos', 'Ajustes', 'Entrenamiento', 'De dónde viene el prospecto', 'Probar el bot', 'Chats']) {
      await expect(page.getByRole('heading', { name: t, exact: true })).toBeVisible();
    }
    await expect(page.getByText('Mensajes para mí (el chat con el propio número)')).toBeVisible();
    await expect(page.getByLabel('Precios desde')).toHaveValue(/Bot de WhatsApp con IA: desde \$290\.000/);
    const horas = page.getByLabel(/vuelve solo a un chat pausado/);
    await expect(horas).toHaveValue('12');
    await horas.fill('6');
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(page.getByText('Guardado: el bot lo usa desde el próximo mensaje')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel(/vuelve solo a un chat pausado/)).toHaveValue('6');
    await expect(page.getByText('Todavía no escribió nadie.')).toBeVisible();
  });

  test('en un celular de 390 px: Bot de WhatsApp entra sin desbordes', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await entrarPanel(page);
    await page.goto(`${URL_CRM()}/superadmin/bot`);
    await expect(page.getByRole('heading', { name: 'Bot de WhatsApp de PymeAtenta' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Entrenamiento' })).toBeVisible();
    expect(await desbordes(page)).toEqual([]);
  });

  test('en un celular de 390 px: Estado del sistema entra sin desbordes', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await entrarPanel(page);
    await page.goto(`${URL_CRM()}/superadmin/sistema`);
    await expect(page.getByRole('heading', { name: 'Estado del sistema' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Mercado Pago' })).toBeVisible();
    expect(await desbordes(page)).toEqual([]);
  });
});
