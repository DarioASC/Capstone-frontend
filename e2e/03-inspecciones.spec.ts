import { expect, Locator, test } from '@playwright/test';
import { iniciarSesion, PNG_1X1, requiere } from './ayuda';

// La lista de estructuras llega del servidor: se espera un momento a que aparezca alguna.
async function esperarEstructuras(select: Locator) {
  await expect.poll(async () => select.locator('option').count(), { timeout: 8000 }).toBeGreaterThan(1).catch(() => {});
}

// HU9 a HU12: subir una foto, ver el historial y rechazos de archivos inválidos.
test.describe('Inspecciones (punta a punta, con backend y base de datos reales)', () => {
  test.beforeEach(async ({ page }) => {
    requiere('ADMIN');
    await iniciarSesion(page, 'ADMIN');
    await page.goto('/inspecciones');
    await expect(page.getByRole('heading', { name: 'Inspecciones de Terreno' })).toBeVisible();
  });

  test('CP: el botón de registrar está deshabilitado hasta elegir estructura y foto', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Registrar inspección' })).toBeDisabled();
  });

  test('CP: subir una foto válida registra la inspección como pendiente de análisis', async ({ page }) => {
    const select = page.getByLabel('Estructura inspeccionada');
    await esperarEstructuras(select);
    test.skip((await select.locator('option').count()) < 2, 'No hay estructuras cargadas para inspeccionar');
    await select.selectOption({ index: 1 });
    await page.locator('#i-foto').setInputFiles({ name: 'prueba.png', mimeType: 'image/png', buffer: PNG_1X1 });
    await expect(page.getByAltText('Vista previa de prueba.png')).toBeVisible();
    await page.getByRole('button', { name: 'Registrar inspección' }).click();
    await expect(page.getByRole('status').first()).toContainText(/registrada/);
  });

  test('CP: un archivo que no es imagen se rechaza', async ({ page }) => {
    const select = page.getByLabel('Estructura inspeccionada');
    await esperarEstructuras(select);
    test.skip((await select.locator('option').count()) < 2, 'No hay estructuras cargadas');
    await select.selectOption({ index: 1 });
    await page.locator('#i-foto').setInputFiles({ name: 'falsa.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('%PDF-1.4 esto no es una imagen') });
    await page.getByRole('button', { name: 'Registrar inspección' }).click();
    // El navegador la acepta por su nombre, pero el servidor mira el contenido y la rechaza.
    await expect(page.getByRole('alert').first()).toContainText(/No se pudieron subir|no es una imagen/);
  });

  test('CP: el historial permite filtrar y limpiar los filtros', async ({ page }) => {
    await page.getByLabel('Estado').first().selectOption({ index: 1 }).catch(() => {});
    await page.getByRole('button', { name: 'Buscar' }).click();
    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await expect(page.getByRole('table')).toBeVisible();
  });

  test('CP: la tabla muestra las columnas del historial', async ({ page }) => {
    for (const col of ['N°', 'Fecha', 'Estructura', 'Inspector', 'Estado', 'Nivel de daño']) {
      await expect(page.getByRole('columnheader', { name: col })).toBeAttached();
    }
  });
});

test.describe('Aislamiento entre empresas (HU22)', () => {
  test('CP: el cliente no ve el formulario de subida de fotos', async ({ page }) => {
    requiere('CLIENTE');
    await iniciarSesion(page, 'CLIENTE');
    await page.goto('/inspecciones');
    await expect(page.getByRole('heading', { name: 'Inspecciones de Terreno' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Registrar inspección' })).toHaveCount(0);
  });

  test('CP: la foto de una inspección no se descarga sin sesión', async ({ request }) => {
    const r = await request.get('http://localhost:3000/inspecciones/1/imagen');
    expect([401, 403]).toContain(r.status());
  });
});
