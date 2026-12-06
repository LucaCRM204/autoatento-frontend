import { test, expect, loginRol, irA, bot, datos, tokenSuperadmin } from './ayudas';

test.describe.serial('WhatsApp y respuestas de IA', () => {
  test('el estado de WhatsApp avisa que el bot no responde y lleva a administrarlo', async ({ page }) => {
    await loginRol(page, 'owner');
    // El tenant de prueba apunta a un bot que no existe (127.0.0.1:9)
    const estado = page.getByTitle('Estado de WhatsApp');
    await expect(estado).toContainText(/sin respuesta/i);
    await estado.click();
    await expect(page.getByText(/El bot de WhatsApp no responde/)).toBeVisible();
    await page.getByRole('button', { name: 'Administrar' }).click();
    await expect(page.getByRole('heading', { name: /WhatsApp/ }).first()).toBeVisible();
  });

  test('las respuestas del bot se cuentan, y con el cupo agotado el lead queda para atender', async ({ page }) => {
    // Una respuesta de IA del bot
    expect((await bot(page).respuesta()).ok()).toBeTruthy();
    await loginRol(page, 'owner');
    await irA(page, 'Configuración');
    await page.getByRole('button', { name: 'IA', exact: true }).click();
    await expect(page.getByText(/Respuestas de IA de/)).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Respuestas usadas' })).toBeVisible();

    // PymeAtenta le baja el cupo a 2 y el bot usa la segunda: se agota
    const sa = await tokenSuperadmin(page);
    const p = await page.request.patch(`${datos().api}/superadmin/tenants/${datos().tenantId}/ia`, {
      headers: { Authorization: `Bearer ${sa}` }, data: { cupo_mensual: 2 },
    });
    expect(p.ok()).toBeTruthy();
    await expect.poll(async () => (await (await bot(page).respuesta()).json()).permitido).toBe(false);

    await page.reload();
    await irA(page, 'Configuración');
    await page.getByRole('button', { name: 'IA', exact: true }).click();
    await expect(page.getByText(/Se agotaron las respuestas de IA/).first()).toBeVisible();

    // El bot deriva al cliente: el lead aparece asignado y marcado "Para atender"
    const r = await bot(page).derivar({ telefono: '+54 9 11 5555-7788', nombre: 'Cliente Derivado', motivo: 'cupo', contexto: 'Preguntó por el plan 70/30' });
    expect(r.ok()).toBeTruthy();
    await irA(page, 'Leads');
    const fila = page.getByRole('row').filter({ hasText: 'Cliente Derivado' });
    await expect(fila).toBeVisible();
    await expect(fila.getByRole('button', { name: /Para atender/ })).toBeVisible();

    // Y le llegó el aviso al dueño
    await irA(page, 'Alertas');
    await expect(page.getByText(/Se agotaron/).first()).toBeVisible();
  });
});
