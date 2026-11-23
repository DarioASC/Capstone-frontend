import { expect, test } from '@playwright/test';
import { abrirMenuSiHaceFalta, iniciarSesion, requiere } from './ayuda';

// HU3: sesión y permisos por rol. El guard avisa con un alert() y devuelve al /inicio.
const SOLO_ADMIN = ['/usuarios', '/empresas', '/umbrales', '/configuracion', '/alertas'];

test.describe('Administrador', () => {
  test.beforeEach(async () => requiere('ADMIN'));

  test('CP: entra al dashboard y ve su rol', async ({ page }) => {
    await iniciarSesion(page, 'ADMIN');
    await expect(page.getByText('Estado de riesgo de las estructuras')).toBeVisible();
    await expect(page.getByText('Tu rol:')).toContainText('admin');
  });

  test('CP: puede abrir todas las pantallas de administración', async ({ page }) => {
    await iniciarSesion(page, 'ADMIN');
    for (const ruta of [...SOLO_ADMIN, '/estructuras', '/inspecciones', '/perfil']) {
      await page.goto(ruta);
      await expect(page, `ruta ${ruta}`).toHaveURL(new RegExp(ruta));
      await page.waitForLoadState('networkidle');
    }
  });

  test('CP: la sesión sobrevive a recargar la página', async ({ page }) => {
    await iniciarSesion(page, 'ADMIN');
    await page.reload();
    await expect(page).toHaveURL(/\/inicio/);
  });

  test('CP: cerrar sesión devuelve al login y bloquea el dashboard', async ({ page }) => {
    await iniciarSesion(page, 'ADMIN');
    await abrirMenuSiHaceFalta(page);
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/inicio');
    await expect(page).toHaveURL(/\/login/);
  });
});

for (const cuenta of ['SUPERVISOR', 'INSPECTOR', 'CLIENTE'] as const) {
  test.describe(`Rol ${cuenta}`, () => {
    test.beforeEach(async () => requiere(cuenta));

    test('CP: no puede entrar a las pantallas solo para administrador', async ({ page }) => {
      await iniciarSesion(page, cuenta);
      for (const ruta of SOLO_ADMIN) {
        let aviso = '';
        page.once('dialog', async d => { aviso = d.message(); await d.accept(); });
        await page.goto(ruta);
        await expect(page, `ruta ${ruta}`).toHaveURL(/\/inicio/);
        expect(aviso, `aviso en ${ruta}`).toContain('Acceso Denegado');
      }
    });

    test('CP: el menú no muestra opciones de administración', async ({ page }) => {
      await iniciarSesion(page, cuenta);
      await abrirMenuSiHaceFalta(page);
      const menu = page.getByRole('navigation', { name: 'Navegación principal' });
      for (const texto of ['Usuarios y Roles', 'Empresas']) {
        await expect(menu.getByText(texto)).toHaveCount(0);
      }
      await expect(menu.getByText('Dashboard')).toBeVisible();
    });
  });
}
