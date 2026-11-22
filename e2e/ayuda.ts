import { expect, Page, test } from '@playwright/test';

export type Cuenta = 'ADMIN' | 'SUPERVISOR' | 'INSPECTOR' | 'CLIENTE';

// Las credenciales se pasan por variables de entorno (nunca en el repositorio):
//   E2E_ADMIN_EMAIL / E2E_ADMIN_PASS, E2E_SUPERVISOR_EMAIL / ..., E2E_INSPECTOR_..., E2E_CLIENTE_...
export function credenciales(c: Cuenta) {
  return { email: process.env[`E2E_${c}_EMAIL`], pass: process.env[`E2E_${c}_PASS`] };
}

// Salta la prueba si no hay credenciales de esa cuenta.
export function requiere(c: Cuenta) {
  const { email, pass } = credenciales(c);
  test.skip(!email || !pass, `Faltan E2E_${c}_EMAIL y E2E_${c}_PASS`);
}

export async function iniciarSesion(page: Page, c: Cuenta) {
  const { email, pass } = credenciales(c);
  await page.goto('/login');
  await page.getByPlaceholder('Correo electrónico').fill(email!);
  await page.getByPlaceholder('Contraseña').fill(pass!);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio/);
}

// En celular el menú lateral está oculto: se abre con el botón ☰.
export async function abrirMenuSiHaceFalta(page: Page) {
  const boton = page.getByRole('button', { name: 'Abrir menú de navegación' });
  if (await boton.isVisible()) await boton.click();
}

// true si la página se puede desplazar hacia los lados (mala señal en celular).
export async function tieneScrollHorizontal(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
}

// Si hay scroll horizontal, devuelve qué elementos se pasan del ancho (para saber qué arreglar).
export async function elementosQueDesbordan(page: Page): Promise<string> {
  return page.evaluate(() => {
    const ancho = window.innerWidth;
    const malos: string[] = [];
    // Un elemento dentro de un contenedor con overflow/clip no mueve la página: se ignora.
    const recortado = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.overflowX !== 'visible' || cs.clip !== 'auto') return true;
      }
      return false;
    };
    for (const el of Array.from(document.querySelectorAll('body *'))) {
      if (recortado(el)) continue;
      const r = (el as HTMLElement).getBoundingClientRect();
      if (r.width > 0 && r.right > ancho + 1) {
        const e = el as HTMLElement;
        malos.push(`${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''} (derecha=${Math.round(r.right)}px, ancho=${Math.round(r.width)}px)`);
      }
    }
    return malos.slice(0, 6).join(' | ');
  });
}

// Imagen PNG válida de 1x1 píxel para probar la subida de fotos.
export const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
