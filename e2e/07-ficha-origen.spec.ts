/**
 * Ficha del lead (/leads/<id>) y "De dónde vino":
 *  - anuncio de Meta que abre WhatsApp (externalAdReply de Baileys), con la imagen copiada
 *  - formulario de Meta por el webhook leadgen firmado (Graph API falsa del backend)
 *  - formulario web con UTM
 *  - formulario de la página con canal: ficha, filtro de la lista y tablero por canal
 *  - la ficha en un celular de 390 px (pestañas, sin desbordes)
 */
import crypto from 'node:crypto';
import type { Page } from '@playwright/test';
import { test, expect, datos, loginRol, irA, desbordes, bot, URL_CRM } from './ayudas';

const RUN = Date.now().toString().slice(-6);
const TEL_ANUNCIO = `54911666${RUN.slice(-5)}`;
const NOMBRE_ANUNCIO = `Marta Anuncio ${RUN}`;
const NOMBRE_WEB = `Walter Web ${RUN}`;
let idAnuncio = 0;

/** Abre la ficha desde la lista de leads (click en el nombre). */
async function abrirDesdeLista(page: Page, nombre: string) {
  await irA(page, 'Leads');
  await page.getByRole('row').filter({ hasText: nombre }).getByRole('button', { name: nombre, exact: true }).click();
  await expect(page.getByRole('heading', { level: 2, name: nombre })).toBeVisible();
  return page.getByRole('region', { name: 'De dónde vino' });
}

test.describe.serial('ficha del lead y de dónde vino', () => {
  test('anuncio a WhatsApp: la ficha muestra el anuncio con su imagen; etapa, nota e historial', async ({ page }) => {
    const d = datos();
    const b = bot(page);
    // El primer mensaje llega antes de que exista el lead: queda pendiente por teléfono
    const r1 = await b.anuncio({
      telefono: TEL_ANUNCIO,
      externalAdReply: {
        title: 'Pulse 0 km en cuotas fijas', body: 'Anticipo del 30 % y el resto en 36 cuotas',
        mediaType: 1, thumbnailUrl: `${d.meta.graph}/img/anuncio.png`,
        sourceUrl: 'https://fb.me/anuncio-e2e', sourceId: '120200001', sourceType: 'ad', ctwaClid: `clid-${RUN}`,
      },
    });
    expect(r1.ok()).toBeTruthy();
    expect((await r1.json()).pendiente).toBe(true);
    // El bot crea el lead: se le aplica el anuncio pendiente
    const r2 = await b.alta({ nombre: NOMBRE_ANUNCIO, telefono: TEL_ANUNCIO, modelo: 'Pulse' });
    expect(r2.ok()).toBeTruthy();
    idAnuncio = (await r2.json()).leadId;

    await loginRol(page, 'owner');
    const origen = await abrirDesdeLista(page, NOMBRE_ANUNCIO);
    await expect(page).toHaveURL(new RegExp(`/leads/${idAnuncio}$`));

    // De dónde vino: canal, imagen (copia propia, se ve de verdad), título, texto y link
    await expect(origen).toContainText('Anuncio de Meta → WhatsApp');
    await expect(origen).toContainText('Pulse 0 km en cuotas fijas');
    await expect(origen).toContainText('Anticipo del 30 %');
    const img = origen.getByRole('img', { name: 'Imagen del anuncio' });
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect(origen.getByRole('link', { name: 'Ver la publicación' })).toHaveAttribute('href', 'https://fb.me/anuncio-e2e');

    // Encabezado: WhatsApp, etapa y vendedor ahí mismo
    await expect(page.getByRole('link', { name: 'Abrir WhatsApp' })).toHaveAttribute('href', /wa\.me|whatsapp/);
    await page.getByLabel('Etapa', { exact: true }).selectOption('interesado');
    await expect(page.getByText('Etapa: Interesado').first()).toBeVisible();
    // Se reasigna al vendedor que no lo tiene (el reparto automático ya le dio uno)
    const vendedor = page.getByLabel('Vendedor', { exact: true });
    const actual = await vendedor.locator('option:checked').textContent();
    // Cualquier otro vendedor activo (las pruebas anteriores dan de alta y de baja usuarios)
    const destino = (await vendedor.locator('option').allTextContents()).find((o) => o !== actual && o !== 'Sin asignar')!;
    await vendedor.selectOption({ label: destino });
    await expect(page.getByText(`Reasignado a ${destino}`).first()).toBeVisible();

    // Nota y recordatorio
    await page.getByLabel('Nueva nota').fill('Pidió la cotización con el usado');
    await page.getByRole('button', { name: 'Guardar nota' }).click();
    const seguimiento = page.getByRole('region', { name: 'Notas y recordatorios' });
    await expect(seguimiento).toContainText('Pidió la cotización con el usado');
    await seguimiento.getByLabel('Qué hay que hacer').fill('Mandarle la cotización');
    await seguimiento.getByRole('button', { name: 'Agregar recordatorio' }).click();
    await expect(seguimiento.getByText('Mandarle la cotización')).toBeVisible();

    // Historial con quién y cuándo
    const historial = page.getByRole('region', { name: 'Historial' });
    await expect(historial).toContainText('Interesado');
    await expect(historial).toContainText(destino);
    await expect(historial).toContainText('Pidió la cotización');

    // Link directo: recargar deja la misma ficha; Volver vuelve al CRM
    await page.reload();
    await expect(page.getByRole('heading', { level: 2, name: NOMBRE_ANUNCIO })).toBeVisible();
    await expect(page.getByLabel('Etapa', { exact: true })).toHaveValue('interesado');
    await page.getByRole('button', { name: 'Volver a la lista' }).click();
    await expect(page).not.toHaveURL(/\/leads\/\d+$/);
    await expect(page.getByRole('heading', { level: 2, name: NOMBRE_ANUNCIO })).toHaveCount(0);
  });

  test('en un celular de 390 px: pestañas, la conversación ocupa la pantalla y nada se desborda', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginRol(page, 'owner');
    await page.goto(`${URL_CRM()}/leads/${idAnuncio}`);
    await expect(page.getByRole('heading', { level: 2, name: NOMBRE_ANUNCIO })).toBeVisible();
    const pestanas = page.getByRole('tablist', { name: 'Secciones de la ficha' });
    await expect(pestanas).toBeVisible();
    await expect(pestanas.getByRole('tab', { name: 'Conversación' })).toHaveAttribute('aria-selected', 'true');
    const chat = page.getByRole('region', { name: 'Conversación de WhatsApp' });
    await expect(chat).toBeVisible();
    expect((await chat.boundingBox())!.height).toBeGreaterThan(400);
    expect(await desbordes(page)).toEqual([]);

    await pestanas.getByRole('tab', { name: 'Origen' }).click();
    await expect(page.getByRole('region', { name: 'De dónde vino' })).toBeVisible();
    await expect(chat).toBeHidden();
    await expect(page.getByRole('img', { name: 'Imagen del anuncio' })).toBeVisible();
    for (const tab of ['Historial', 'Seguimiento', 'Datos']) {
      await pestanas.getByRole('tab', { name: tab }).click();
      await expect(pestanas.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
      expect(await desbordes(page), `pestaña ${tab}`).toEqual([]);
    }
  });

  test('formulario de Meta: se conecta la página en el panel y el leadgen firmado crea el lead con el anuncio', async ({ page, browser }) => {
    const d = datos();
    // Panel superadmin -> tenant -> Meta
    await page.goto(`${URL_CRM()}/superadmin`);
    await page.getByLabel('Email').fill(d.superadmin.email);
    await page.getByLabel('Contraseña').fill(d.superadmin.password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('button', { name: '+ Nuevo tenant' })).toBeVisible();
    await page.goto(`${URL_CRM()}/superadmin/t/${d.tenantId}/meta`);
    await page.getByLabel('Page ID').fill(d.meta.pagina);
    await page.getByLabel('Token de la página').fill(d.meta.token);
    await page.getByRole('button', { name: 'Probar conexión' }).click();
    await expect(page.getByText(/Conexión OK con la página/)).toBeVisible();
    await page.getByRole('button', { name: 'Guardar y activar' }).click();
    await expect(page.getByRole('button', { name: 'Apagar formularios' })).toBeVisible();

    // Meta avisa un lead nuevo (firmado con el App secret)
    const leadgenId = `9${RUN}`;
    const cuerpo = JSON.stringify({
      object: 'page',
      entry: [{ id: d.meta.pagina, time: Math.floor(Date.now() / 1000), changes: [{ field: 'leadgen', value: { leadgen_id: leadgenId, page_id: d.meta.pagina, form_id: '777', ad_id: '2385', created_time: Math.floor(Date.now() / 1000) } }] }],
    });
    const firma = `sha256=${crypto.createHmac('sha256', d.meta.secreto).update(cuerpo).digest('hex')}`;
    const sinFirma = await page.request.post(`${d.api}/meta/leadgen`, { headers: { 'Content-Type': 'application/json' }, data: cuerpo });
    expect(sinFirma.status()).toBe(401);
    const r = await page.request.post(`${d.api}/meta/leadgen`, { headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': firma }, data: cuerpo });
    expect(r.status()).toBe(200);

    // En el CRM del cliente: el lead con el formulario, la campaña y el anuncio
    const crm = await (await browser.newContext()).newPage();
    await loginRol(crm, 'owner');
    // Meta procesa el aviso después de responder 200: se recarga hasta que aparece
    await expect(async () => {
      await crm.reload();
      await expect(crm.getByText('Cargando tus datos…')).toHaveCount(0);
      await irA(crm, 'Leads');
      await expect(crm.getByRole('row').filter({ hasText: 'Ana Meta' })).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 45_000 });
    const origen = await abrirDesdeLista(crm, 'Ana Meta');
    await expect(origen).toContainText('Formulario de Meta');
    await expect(origen).toContainText('Campaña otoño');
    await expect(origen).toContainText('Conjunto CABA');
    await expect(origen).toContainText('Anuncio otoño');
    await expect(origen).toContainText('Tu depto en cuotas');
    await expect(origen.getByRole('img', { name: 'Imagen del anuncio' })).toBeVisible();
    await expect(crm.getByText('Lo que completó en el formulario')).toBeVisible();
    await expect(crm.getByText('Departamento 2 ambientes', { exact: true })).toBeVisible();

    // Tablero: leads y ventas por campaña y por anuncio
    await crm.getByRole('button', { name: 'Volver a la lista' }).click();
    await irA(crm, 'Dashboard');
    const publicidad = crm.getByRole('region', { name: 'Publicidad' });
    await expect(publicidad).toContainText('Campaña otoño');
    await expect(publicidad).toContainText('Anuncio otoño');

    // Apagar: deja de recibir
    await page.getByRole('button', { name: 'Apagar formularios' }).click();
    await expect(page.getByRole('button', { name: 'Guardar y activar' })).toBeVisible();
    await crm.context().close();
  });

  test('formulario web con UTM: la ficha muestra el seguimiento de la visita', async ({ page }) => {
    const d = datos();
    const r = await page.request.post(`${d.api}/public/leads/${d.slug}`, {
      headers: { 'X-Forwarded-For': `10.77.${Number(RUN.slice(-3)) % 250}.9` },
      data: {
        nombre: NOMBRE_WEB, telefono: '1155598765', mensaje: 'Quiero info',
        utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'busqueda-marca', utm_term: 'pulse cuotas',
        gclid: `gclid-${RUN}`, landing_url: 'https://cliente.test/pulse?utm_content=banner-a',
      },
    });
    expect(r.status()).toBe(201);

    await loginRol(page, 'owner');
    const origen = await abrirDesdeLista(page, NOMBRE_WEB);
    await expect(origen).toContainText('Formulario web');
    await expect(origen).toContainText('Sin datos de anuncio.');
    await expect(origen).toContainText('Seguimiento de la visita');
    for (const v of ['google', 'cpc', 'busqueda-marca', 'banner-a', 'pulse cuotas', `gclid-${RUN}`]) {
      await expect(origen).toContainText(v);
    }
    await expect(origen).toContainText('Canal: Google Ads'); // deducido del gclid, como lo haría la página
  });

  test('formulario de la página con canal: la ficha lo muestra, la lista filtra por canal y el tablero cuenta por canal', async ({ page }) => {
    const d = datos();
    const nombre = `Irene Insta ${RUN}`;
    const r = await page.request.post(`${d.api}/public/leads/${d.slug}`, {
      headers: { 'X-Forwarded-For': `10.78.${Number(RUN.slice(-3)) % 250}.9`, Origin: URL_CRM() },
      data: {
        nombre, negocio: 'Estética Irene', telefono: '1155591234', necesidad: 'Turnos por WhatsApp', origen: 'landing',
        canal: 'instagram', utm_source: 'instagram', utm_medium: 'social', utm_campaign: `reels-${RUN}`, referrer: 'l.instagram.com', pagina_entrada: '/precios',
      },
    });
    expect(r.status()).toBe(201);

    await loginRol(page, 'owner');
    const origen = await abrirDesdeLista(page, nombre);
    await expect(origen).toContainText('Canal: Instagram');
    await expect(origen).toContainText('Formulario web');
    await expect(origen).toContainText(`reels-${RUN}`);
    await expect(origen).toContainText('l.instagram.com');
    await expect(origen).toContainText('/precios');

    // Lista: filtro Canal
    await page.getByRole('button', { name: 'Volver a la lista' }).click();
    await irA(page, 'Leads');
    await page.getByRole('button', { name: 'Filtros' }).click();
    await page.getByLabel('Canal').selectOption('instagram');
    await expect(page.getByRole('row').filter({ hasText: nombre })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: NOMBRE_WEB })).toHaveCount(0);
    await page.getByLabel('Canal').selectOption('google-ads');
    await expect(page.getByRole('row').filter({ hasText: NOMBRE_WEB })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: nombre })).toHaveCount(0);

    // Tablero: por canal, y el canal filtra las campañas
    await irA(page, 'Dashboard');
    const publicidad = page.getByRole('region', { name: 'Publicidad' });
    const porCanal = publicidad.locator('div', { has: page.getByRole('heading', { name: 'Por canal' }) }).last();
    await expect(porCanal.getByRole('row').filter({ hasText: 'Instagram' })).toBeVisible();
    await expect(porCanal.getByRole('row').filter({ hasText: 'Google Ads' })).toBeVisible();
    await publicidad.getByLabel('Campañas y anuncios del canal').selectOption('instagram');
    await expect(publicidad).toContainText(`reels-${RUN}`);
    await expect(publicidad).not.toContainText('busqueda-marca');
  });
});
