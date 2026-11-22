import { expect, test } from '@playwright/test';
import { tieneScrollHorizontal } from './ayuda';

// HU1 y HU2: pantallas públicas, validaciones del formulario y protección de rutas.
test.describe('Pantallas públicas', () => {
  test('CP: la raíz y una ruta desconocida llevan a /home', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/home/);
    await page.goto('/ruta-que-no-existe');
    await expect(page).toHaveURL(/\/home/);
  });

  test('CP: el formulario de login muestra sus campos', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Iniciar Sesión' })).toBeVisible();
    await expect(page.getByPlaceholder('Correo electrónico')).toBeVisible();
    await expect(page.getByPlaceholder('Contraseña')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
    await expect(page.getByText('¿Olvidaste tu contraseña?')).toBeVisible();
  });

  test('CP: credenciales incorrectas muestran un mensaje genérico y no entran', async ({ page }) => {
    await page.goto('/login');
    await page.getByPlaceholder('Correo electrónico').fill('nadie@srife.cl');
    await page.getByPlaceholder('Contraseña').fill('ClaveIncorrecta123');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('Correo o contraseña incorrectos.')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('CP: el registro exige aceptar los términos', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Iniciar Sesión' })).toBeVisible();
    // Pestaña "REGISTRARSE" (en mayúsculas); el botón de enviar dice "Registrarse".
    await page.getByRole('button', { name: 'REGISTRARSE', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Crear Cuenta' })).toBeVisible();
    const registrarse = page.getByRole('button', { name: 'Registrarse', exact: true });
    await expect(registrarse).toBeDisabled();
    await page.getByLabel(/Acepto los Términos de Uso/).check();
    await expect(registrarse).toBeEnabled();
  });

  test('CP: recuperar contraseña responde igual exista o no el correo', async ({ page }) => {
    await page.goto('/login');
    await page.getByText('¿Olvidaste tu contraseña?').click();
    await expect(page.getByRole('heading', { name: 'Recuperar contraseña' })).toBeVisible();
    const enviar = page.getByRole('button', { name: 'Enviar enlace' });
    await expect(enviar).toBeDisabled();
    await page.getByPlaceholder('Correo electrónico').fill('no-existe@srife.cl');
    await enviar.click();
    await expect(page.getByRole('status')).toContainText('Si el correo está registrado');
  });

  test('CP: sin sesión, las rutas protegidas redirigen al login', async ({ page }) => {
    for (const ruta of ['/inicio', '/estructuras', '/inspecciones', '/usuarios', '/empresas', '/umbrales', '/configuracion', '/alertas', '/perfil']) {
      await page.goto(ruta);
      await expect(page, `ruta ${ruta}`).toHaveURL(/\/login/);
    }
  });

  test('CP: un enlace de restablecimiento con token falso no cambia nada', async ({ page }) => {
    await page.goto('/restablecer-password?token=falso123');
    await expect(page).toHaveURL(/restablecer-password/);
    // (el menú lateral siempre dice "Dashboard"; lo que no debe aparecer es el panel con sesión)
    await expect(page.getByText('Estado de riesgo de las estructuras')).toHaveCount(0);
  });

  test('CP: home y login no tienen scroll horizontal en este dispositivo', async ({ page }) => {
    for (const ruta of ['/home', '/login']) {
      await page.goto(ruta);
      expect(await tieneScrollHorizontal(page), `scroll horizontal en ${ruta}`).toBe(false);
    }
  });
});
