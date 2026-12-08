import { test, expect, datos, URL_CRM, irA } from './ayudas';

/** WhatsApp de una cuenta con el bot de PymeAtenta: sin contraseña aparte, por rol, y link de vinculación. */
test.describe.serial('WhatsApp de la cuenta', () => {
  test('el dueño conecta el WhatsApp desde su CRM y el link de vinculación muestra el QR y sirve una vez', async ({ page, browser }) => {
    const { wa, password } = datos();
    await page.goto(`${URL_CRM()}/t/${wa.slug}`);
    await page.getByLabel('Email').fill('owner@test.local');
    await page.getByLabel('Contraseña').fill(password);
    await page.getByRole('button', { name: 'Iniciar Sesión' }).click();
    await expect(page.getByRole('button', { name: 'Cerrar Sesión' })).toBeAttached();
    await irA(page, 'WhatsApp');
    await expect(page.getByRole('heading', { name: 'WhatsApp', exact: true })).toBeVisible();
    await expect(page.getByText('Desconectado', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Conectar' }).click();
    await expect(page.getByRole('img', { name: 'Código QR para vincular WhatsApp' })).toBeVisible();

    // Link para que otra persona escanee el QR
    await page.getByRole('button', { name: 'Generar link para copiar' }).click();
    const campo = page.getByRole('textbox', { name: 'Link', exact: true });
    await expect(campo).toHaveValue(/\/vincular\?token=/);
    const token = new URL(await campo.inputValue()).searchParams.get('token');

    const otra = await browser.newPage();
    await otra.goto(`${URL_CRM()}/t/${wa.slug}/vincular?token=${token}`);
    await expect(otra.getByRole('heading', { name: 'Conectar WhatsApp' })).toBeVisible();
    await expect(otra.getByRole('img', { name: 'Código QR para vincular WhatsApp' })).toBeVisible();
    // Escanearon: la página lo detecta sola y el link queda usado
    await otra.request.post(`${wa.bot}/__e2e/escaneado/${wa.slug}`);
    await expect(otra.getByText(/quedó conectado/)).toBeVisible({ timeout: 15_000 });
    await otra.reload();
    await expect(otra.getByText(/ya se usó o venció/)).toBeVisible();
    await otra.close();

    await expect(page.getByText('Conectado', { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/\+5491100009999/)).toBeVisible();
  });
});
