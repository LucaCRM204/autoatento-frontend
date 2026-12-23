/**
 * Registrar una llamada desde la ficha del lead (lo que en los CRMs viejos era el panel de llamadas),
 * en computadora y celular. La llamada queda en la lista de llamadas y en el historial.
 */
import { test, expect, loginRol, datos, desbordes, URL_CRM } from './ayudas';

const RUN = Date.now().toString().slice(-6);

test.describe.serial('llamadas en la ficha', () => {
  test('el vendedor registra una llamada a su lead', async ({ page }) => {
    const d = datos();
    await loginRol(page, 'vendedor');
    await page.goto(`${URL_CRM()}/leads/${d.ids.lead}`);
    const seguimiento = page.getByRole('region', { name: 'Notas y recordatorios' });
    await expect(seguimiento.getByRole('button', { name: 'Registrar llamada' })).toBeDisabled();
    await seguimiento.getByRole('radio', { name: 'No atiende' }).click();
    await seguimiento.getByLabel('Minutos').fill('1.5');
    await seguimiento.getByLabel('Qué se habló').fill(`Probar a la tarde ${RUN}`);
    await seguimiento.getByRole('button', { name: 'Registrar llamada' }).click();
    await expect(page.getByText('Llamada registrada')).toBeVisible();
    await expect(seguimiento.getByText(`Probar a la tarde ${RUN}`)).toBeVisible();
    await expect(seguimiento.getByText('1:30 min')).toBeVisible();
    await expect(page.getByText(`Llamada: No atiende (1:30) — Probar a la tarde ${RUN}`).first()).toBeAttached();
  });

  test.describe('en el celular (390 px)', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    test('se registra desde la pestaña Seguimiento sin desbordes', async ({ page }) => {
      const d = datos();
      await loginRol(page, 'vendedor');
      await page.goto(`${URL_CRM()}/leads/${d.ids.lead}`);
      await page.getByRole('tab', { name: 'Seguimiento' }).click();
      const seguimiento = page.getByRole('region', { name: 'Notas y recordatorios' });
      await seguimiento.getByRole('radio', { name: 'Contactado' }).click();
      await seguimiento.getByRole('button', { name: 'Registrar llamada' }).click();
      await expect(page.getByText('Llamada registrada')).toBeVisible();
      expect(await desbordes(page)).toEqual([]);
    });
  });
});
