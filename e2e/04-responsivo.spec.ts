import { expect, test } from '@playwright/test';
import { abrirMenuSiHaceFalta, elementosQueDesbordan, iniciarSesion, requiere, tieneScrollHorizontal } from './ayuda';

// RNF de usabilidad: uso en celular, tablet y escritorio sin scroll horizontal.
const ANCHOS = [{ w: 360, h: 740, n: 'celular chico' }, { w: 768, h: 1024, n: 'tablet' }, { w: 1280, h: 800, n: 'escritorio' }];
const PANTALLAS = ['/inicio', '/estructuras', '/inspecciones', '/perfil', '/usuarios', '/empresas', '/umbrales', '/configuracion', '/alertas'];

test.describe('Responsivo con sesión de administrador', () => {
  test.beforeEach(async () => requiere('ADMIN'));

  for (const a of ANCHOS) {
    test(`CP: sin scroll horizontal en ${a.n} (${a.w}px)`, async ({ page }) => {
      await page.setViewportSize({ width: a.w, height: a.h });
      await iniciarSesion(page, 'ADMIN');
      for (const ruta of PANTALLAS) {
        await page.goto(ruta);
        await page.waitForLoadState('networkidle');
        const desborda = await tieneScrollHorizontal(page);
        expect(desborda, `${ruta} a ${a.w}px desborda por: ${desborda ? await elementosQueDesbordan(page) : ''}`).toBe(false);
      }
    });
  }

  test('CP: en celular el menú se abre y se cierra con el botón', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await iniciarSesion(page, 'ADMIN');
    const abrir = page.getByRole('button', { name: 'Abrir menú de navegación' });
    await expect(abrir).toBeVisible();
    await abrir.click();
    await expect(page.getByRole('button', { name: 'Cerrar menú de navegación' })).toBeVisible();
    // Solo el enlace del menú lateral (el dashboard tiene otro botón "Ir a Inspecciones").
    await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: /Inspecciones/ }).click();
    await expect(page).toHaveURL(/\/inspecciones/);
  });

  test('CP: el enlace "Saltar al contenido" existe y apunta al contenido principal', async ({ page }) => {
    await iniciarSesion(page, 'ADMIN');
    await abrirMenuSiHaceFalta(page);
    await expect(page.getByRole('link', { name: 'Saltar al contenido principal' })).toHaveAttribute('href', '#contenido');
  });
});
