import { expect, request, test, APIRequestContext, Page } from '@playwright/test';
import { iniciarSesion, requiere } from './ayuda';

// Pantallas del administrador en el navegador (estructuras, empresas, usuarios, umbrales, alertas,
// perfil, configuración) y vista móvil. Solo corre en "Chrome escritorio".
// Crea datos temporales con prefijo "E2E-" y los da de baja al final. NO modifica la configuración de APIs.
const API = process.env.E2E_API ?? 'http://localhost:3000';
const PROYECTO = 'Chrome escritorio';
const CLAVE = 'ClaveE2E-12345';
const SUFIJO = String(Date.now()).slice(-8);

let admin: APIRequestContext;
const empresasCreadas: number[] = [];
const estructurasCreadas: number[] = [];
const usuariosCreados: number[] = [];

const lista = (j: any): any[] => (Array.isArray(j) ? j : j?.datos ?? []);
const rutNuevo = () => `${Math.floor(10_000_000 + Math.random() * 89_999_999)}-K`;

// Acepta el confirm() que abre la pantalla (desactivar, dar de baja, quitar umbral).
function aceptarConfirm(page: Page) {
  page.once('dialog', d => d.accept());
}

test.beforeAll(async ({}, testInfo) => {
  if (testInfo.project.name !== PROYECTO) return;
  const email = process.env.E2E_ADMIN_EMAIL, pass = process.env.E2E_ADMIN_PASS;
  if (!email || !pass) return;
  admin = await request.newContext({ baseURL: API });
  const r = await admin.post('/auth/login', { data: { email, password: pass } });
  if (!r.ok()) throw new Error(`Login admin falló: HTTP ${r.status()}`);
});

test.afterAll(async () => {
  if (!admin) return;
  for (const id of usuariosCreados) await admin.delete(`/usuarios/${id}`).catch(() => {});
  for (const id of estructurasCreadas) await admin.delete(`/estructuras/${id}`).catch(() => {});
  for (const id of empresasCreadas) await admin.delete(`/empresas/${id}`).catch(() => {});
  await admin.dispose();
});

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== PROYECTO, 'Estas pruebas corren solo en un proyecto');
  requiere('ADMIN');
});

async function empresaTemporal(nombre = `E2E-Empresa-${SUFIJO}`) {
  const r = await admin.post('/empresas', { data: { nombre, rut: rutNuevo() } });
  expect(r.status(), await r.text()).toBe(201);
  const e = await r.json(); empresasCreadas.push(e.id); return e;
}
async function estructuraTemporal(empresa_id: number, nombre: string) {
  const r = await admin.post('/estructuras', { data: { nombre, latitud: -33.45, longitud: -70.66, empresa_id } });
  expect(r.status(), await r.text()).toBe(201);
  const e = await r.json(); estructurasCreadas.push(e.id); return e;
}

// ---------------------------------------------------------------- Empresas
test.describe('Pantalla Empresas', () => {
  test('CP-088 a CP-092: crear, editar y desactivar una empresa desde la pantalla', async ({ page }) => {
    const nombre = `E2E-Empresa-UI-${SUFIJO}`;
    await iniciarSesion(page, 'ADMIN');
    await page.goto('/empresas');
    await expect(page.getByRole('heading', { name: 'Gestión de Empresas' })).toBeVisible();

    await page.getByRole('button', { name: '➕ Nueva empresa' }).click();
    await page.locator('#e-nombre').fill(nombre);
    await page.locator('#e-rut').fill(rutNuevo());
    await page.getByRole('button', { name: 'Crear empresa' }).click();
    await expect(page.locator('p[role=status]')).toContainText(`Empresa ${nombre} creada correctamente.`);
    await expect(page.getByRole('button', { name: `Editar la empresa ${nombre}` })).toBeVisible();

    // Para limpiar al final (se busca por API).
    const e = lista(await (await admin.get('/empresas')).json()).find((x: any) => x.nombre === nombre);
    expect(e, 'la empresa creada aparece en la API').toBeTruthy();
    empresasCreadas.push(e.id);

    const nombre2 = `${nombre}-b`;
    await page.getByRole('button', { name: `Editar la empresa ${nombre}` }).click();
    await page.locator('#e-nombre').fill(nombre2);
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await expect(page.getByRole('button', { name: `Editar la empresa ${nombre2}` })).toBeVisible();

    aceptarConfirm(page);
    await page.getByRole('button', { name: `Desactivar la empresa ${nombre2}` }).click();
    await expect(page.locator('p[role=status]')).toContainText('desactivada');
    await page.getByRole('button', { name: `Reactivar la empresa ${nombre2}` }).click();
    await expect(page.locator('p[role=status]')).toContainText('reactivada');
  });

  test('CP-091: una empresa sin nombre no se puede guardar', async ({ page }) => {
    await iniciarSesion(page, 'ADMIN');
    await page.goto('/empresas');
    await page.getByRole('button', { name: '➕ Nueva empresa' }).click();
    await page.locator('#e-nombre').fill('');
    await page.locator('#e-rut').fill(rutNuevo());
    const boton = page.getByRole('button', { name: 'Crear empresa' });
    // O el botón queda bloqueado o el servidor rechaza; en ambos casos no se crea nada.
    if (await boton.isEnabled()) {
      await boton.click();
      await expect(page.locator('dialog[open] [role=alert], p[role=alert]').first()).toBeVisible();
    } else {
      await expect(boton).toBeDisabled();
    }
  });
});

// ---------------------------------------------------------------- Usuarios
test.describe('Pantalla Usuarios', () => {
  test('CP-010, CP-013 y CP-014: crear, editar y desactivar un usuario interno desde la pantalla', async ({ page }) => {
    const nombre = `E2E-Usuario-UI-${SUFIJO}`;
    const email = `e2e.ui.${SUFIJO}@example.com`;
    await iniciarSesion(page, 'ADMIN');
    await page.goto('/usuarios');
    await expect(page.getByRole('heading', { name: 'Gestión de Usuarios y Roles' })).toBeVisible();

    await page.getByRole('button', { name: '➕ Nuevo usuario' }).click();
    await page.locator('#u-nombre').fill(nombre);
    await page.locator('#u-email').fill(email);
    await page.locator('#u-password').fill(CLAVE);
    await page.getByRole('button', { name: 'Crear usuario' }).click();
    await expect(page.getByRole('button', { name: `Editar a ${nombre}` })).toBeVisible();

    const u = lista(await (await admin.get('/usuarios')).json()).find((x: any) => x.email === email);
    expect(u, 'el usuario creado aparece en la API').toBeTruthy();
    usuariosCreados.push(u.id);

    const nombre2 = `${nombre}-b`;
    await page.getByRole('button', { name: `Editar a ${nombre}` }).click();
    await page.locator('#u-nombre').fill(nombre2);
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await expect(page.getByRole('button', { name: `Editar a ${nombre2}` })).toBeVisible();

    aceptarConfirm(page);
    await page.getByRole('button', { name: `Desactivar a ${nombre2}` }).click();
    await expect(page.locator('p[role=status]')).toContainText(`Cuenta de ${nombre2} desactivada.`);
    await expect(page.getByRole('button', { name: `Reactivar a ${nombre2}` })).toBeVisible();
  });

  test('CP-015: el administrador no tiene el botón de desactivarse a sí mismo', async ({ page }) => {
    await iniciarSesion(page, 'ADMIN');
    await page.goto('/usuarios');
    const email = process.env.E2E_ADMIN_EMAIL!;
    const yo = lista(await (await admin.get('/usuarios')).json()).find((x: any) => x.email === email);
    await expect(page.getByRole('button', { name: `Editar a ${yo.nombre}` }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: `Desactivar a ${yo.nombre}` })).toHaveCount(0);
  });
});

// ---------------------------------------------------------------- Estructuras
test.describe('Pantalla Estructuras', () => {
  test('CP-017, CP-020, CP-021 y CP-022: crear, buscar, editar y dar de baja una estructura', async ({ page }) => {
    const empresa = await empresaTemporal(`E2E-Empresa-Est-${SUFIJO}`);
    const nombre = `E2E-Torre-UI-${SUFIJO}`;
    await iniciarSesion(page, 'ADMIN');
    await page.goto('/estructuras');
    await expect(page.getByRole('heading', { name: 'Gestión de Estructuras Físicas' })).toBeVisible();

    await page.getByRole('button', { name: '➕ Nueva estructura' }).click();
    const dlg = page.locator('dialog[open]');
    const guardar = dlg.getByRole('button', { name: 'Guardar' });
    await expect(guardar, 'sin datos el botón queda bloqueado').toBeDisabled();
    await dlg.getByLabel('Nombre de la estructura').fill(nombre);
    await dlg.locator('input[name=latitud]').fill('-33.4489');
    await dlg.locator('input[name=longitud]').fill('-70.6693');
    await dlg.getByLabel('Empresa dueña').selectOption({ label: empresa.nombre });
    // El tipo de estructura es obligatorio: sin él el botón sigue bloqueado.
    await expect(guardar, 'sin tipo de estructura el botón sigue bloqueado').toBeDisabled();
    await dlg.getByLabel('Tipo de estructura').selectOption({ index: 1 });
    await guardar.click();
    await expect(page.locator('p[role=status]')).toContainText(`Estructura "${nombre}" creada.`);

    const s = lista(await (await admin.get('/estructuras')).json()).find((x: any) => x.nombre === nombre);
    expect(s, 'la estructura creada aparece en la API').toBeTruthy();
    estructurasCreadas.push(s.id);

    // Buscador: solo queda la estructura buscada
    await page.locator('#buscar-estructura').fill(nombre);
    await expect(page.getByRole('button', { name: `Editar estructura ${nombre}` })).toBeVisible();
    await page.locator('#buscar-estructura').fill(`NO-EXISTE-${SUFIJO}`);
    await expect(page.getByRole('button', { name: `Editar estructura ${nombre}` })).toHaveCount(0);
    await page.locator('#buscar-estructura').fill(nombre);

    // Editar el estado de riesgo y las coordenadas
    await page.getByRole('button', { name: `Editar estructura ${nombre}` }).click();
    await dlg.locator('input[name=latitud]').fill('-33.5');
    await dlg.getByRole('button', { name: 'Actualizar' }).click();
    // El botón "Editar" ya estaba en pantalla: se espera a que cierre la ventana y a que el servidor guarde.
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect.poll(async () => Number((await (await admin.get(`/estructuras/${s.id}`)).json()).latitud),
      { timeout: 10_000, message: 'la latitud editada llega al servidor' }).toBeCloseTo(-33.5, 3);

    // Dar de baja
    aceptarConfirm(page);
    await page.getByRole('button', { name: `Dar de baja estructura ${nombre}` }).click();
    await expect(page.locator('p[role=status]')).toContainText('dada de baja');
    await expect(page.getByRole('button', { name: `Editar estructura ${nombre}` })).toHaveCount(0);
  });

  test('CP-019: nombre vacío o coordenadas fuera de rango no dejan guardar o muestran el error', async ({ page }) => {
    await iniciarSesion(page, 'ADMIN');
    await page.goto('/estructuras');
    await page.getByRole('button', { name: '➕ Nueva estructura' }).click();
    const dlg = page.locator('dialog[open]');
    await dlg.getByLabel('Nombre de la estructura').fill(`E2E-Invalida-${SUFIJO}`);
    await dlg.locator('input[name=latitud]').fill('999');
    await dlg.locator('input[name=longitud]').fill('-70.6');
    const guardar = dlg.getByRole('button', { name: 'Guardar' });
    if (await guardar.isEnabled()) {
      await guardar.click();
      await expect(dlg.locator('[role=alert]')).toBeVisible();
    } else {
      await expect(guardar).toBeDisabled();
    }
    const existe = lista(await (await admin.get('/estructuras')).json()).some((x: any) => x.nombre === `E2E-Invalida-${SUFIJO}`);
    expect(existe, 'no se creó la estructura inválida').toBe(false);
  });

  test('CP-133: un nombre con código HTML se muestra como texto y no se ejecuta', async ({ page }) => {
    const empresa = await empresaTemporal(`E2E-Empresa-Xss-${SUFIJO}`);
    const nombre = `E2E-<img src=x onerror=window.__xss=1>-${SUFIJO}`;
    await estructuraTemporal(empresa.id, nombre);
    await iniciarSesion(page, 'ADMIN');
    await page.goto('/estructuras');
    await page.locator('#buscar-estructura').fill(`E2E-<img`);
    await expect(page.getByText(nombre, { exact: false }).first()).toBeVisible();
    expect(await page.evaluate(() => (window as any).__xss), 'el script no se ejecutó').toBeUndefined();
    expect(await page.locator('table img[src="x"]').count(), 'no se creó una etiqueta img').toBe(0);
  });

  test('CP-056: el mapa de una fila se abre y se cierra', async ({ page }) => {
    const empresa = await empresaTemporal(`E2E-Empresa-Mapa-${SUFIJO}`);
    const nombre = `E2E-Mapa-${SUFIJO}`;
    await estructuraTemporal(empresa.id, nombre);
    await iniciarSesion(page, 'ADMIN');
    await page.goto('/estructuras');
    await page.locator('#buscar-estructura').fill(nombre);
    await page.getByRole('button', { name: `Ver mapa de ${nombre}` }).click();
    await expect(page.locator('tr.fila-mapa')).toBeVisible();
    await page.getByRole('button', { name: `Ocultar mapa de ${nombre}` }).click();
    await expect(page.locator('tr.fila-mapa')).toHaveCount(0);
  });
});

// ---------------------------------------------------------------- Umbrales
test.describe('Pantalla Umbrales', () => {
  test('CP-031, CP-033 y CP-038: definir, editar y quitar el umbral desde la pantalla (valores altos)', async ({ page }) => {
    const empresa = await empresaTemporal(`E2E-Empresa-Umb-${SUFIJO}`);
    const nombre = `E2E-Umbral-${SUFIJO}`;
    await estructuraTemporal(empresa.id, nombre);
    await iniciarSesion(page, 'ADMIN');
    await page.goto('/umbrales');
    await expect(page.getByRole('heading', { name: 'Umbrales Climáticos de Riesgo' })).toBeVisible();

    await page.getByRole('button', { name: `Definir umbral de ${nombre}` }).click();
    await page.locator('#ue-viento').fill('390');
    await page.locator('#ue-lluvia').fill('990');
    await page.getByRole('button', { name: 'Guardar umbral' }).click();
    await expect(page.locator('p[role=status]')).toContainText(`Umbral de "${nombre}" guardado.`);

    await page.getByRole('button', { name: `Editar umbral de ${nombre}` }).click();
    await page.locator('#ue-viento').fill('380');
    await page.getByRole('button', { name: 'Guardar umbral' }).click();
    await expect(page.locator('p[role=status]')).toContainText('guardado');

    aceptarConfirm(page);
    await page.getByRole('button', { name: `Quitar umbral de ${nombre}` }).click();
    await expect(page.locator('p[role=status]')).toContainText(`Se quitó el umbral de "${nombre}"`);
    await expect(page.getByRole('button', { name: `Definir umbral de ${nombre}` })).toBeVisible();
  });

  test('CP-034: un umbral en cero o vacío no se puede guardar', async ({ page }) => {
    const empresa = await empresaTemporal(`E2E-Empresa-Umb2-${SUFIJO}`);
    const nombre = `E2E-Umbral2-${SUFIJO}`;
    await estructuraTemporal(empresa.id, nombre);
    await iniciarSesion(page, 'ADMIN');
    await page.goto('/umbrales');
    await page.getByRole('button', { name: `Definir umbral de ${nombre}` }).click();
    await page.locator('#ue-viento').fill('0');
    await page.locator('#ue-lluvia').fill('');
    const guardar = page.getByRole('button', { name: 'Guardar umbral' });
    if (await guardar.isEnabled()) await guardar.click();
    await expect(page.locator('p[role=status]')).not.toContainText('guardado');
    await expect(page.getByRole('button', { name: `Definir umbral de ${nombre}` })).toHaveCount(1);
  });
});

// ---------------------------------------------------------------- Alertas, perfil, configuración, inicio
test.describe('Otras pantallas del administrador', () => {
  test('CP-049: el panel de alertas muestra filtros y el historial sin errores', async ({ page }) => {
    await iniciarSesion(page, 'ADMIN');
    await page.goto('/alertas');
    await expect(page.getByRole('heading', { name: 'Alertas' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Evaluar riesgos ahora' })).toBeVisible();
    await page.locator('#a-tipo').selectOption('SISMO');
    await page.locator('#a-tipo').selectOption('CLIMA');
    await page.locator('#a-tipo').selectOption({ index: 0 });
    await expect(page.locator('p[role=alert]')).toHaveCount(0);
    await expect(page.locator('table.tabla-cards')).toBeVisible();
  });

  test('CP-084: el perfil muestra los datos propios y ningún dato secreto', async ({ page }) => {
    await iniciarSesion(page, 'ADMIN');
    await page.goto('/perfil');
    await expect(page.getByRole('heading', { name: 'Mi perfil' })).toBeVisible();
    await expect(page.getByText(process.env.E2E_ADMIN_EMAIL!, { exact: true })).toBeVisible();
    await expect(page.locator('dt', { hasText: 'Rol' })).toBeVisible();
    await expect(page.locator('dd', { hasText: 'admin' }).first()).toBeVisible();
    const html = await page.content();
    expect(html).not.toMatch(/\$2[aby]\$\d\d\$/);   // ningún hash de bcrypt
    // Se muestra la casilla de consentimiento, pero NO se toca (retirarlo borraría la cuenta de prueba).
    await expect(page.locator('#consentimiento')).toBeChecked();
  });

  test('CP-113 y CP-116: la configuración muestra las APIs, oculta las claves y no guarda sin cambios', async ({ page }) => {
    await iniciarSesion(page, 'ADMIN');
    await page.goto('/configuracion');
    await expect(page.getByRole('heading', { name: 'Configuración de APIs' })).toBeVisible();
    await expect(page.locator('fieldset.panel')).toHaveCount(3);
    await expect(page.locator('p.cargando')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
    // Los campos secretos son de tipo contraseña: la clave nunca se ve completa.
    const secretos = page.locator('fieldset.panel input[type=password]');
    await expect(secretos.first(), 'al menos un campo secreto (clave de API) de tipo contraseña').toBeVisible();
    await expect(page.getByRole('button', { name: /Probar conexión con Gemini/ })).toBeVisible();
  });

  test('CP-067 a CP-071: el dashboard muestra el estado de riesgo y los accesos del administrador', async ({ page }) => {
    await iniciarSesion(page, 'ADMIN');
    await expect(page.getByText('Estado de riesgo de las estructuras')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver Estructuras' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Configurar Umbrales' })).toBeVisible();
    await expect(page.locator('[role=alert]')).toHaveCount(0);
  });
});

// ---------------------------------------------------------------- Vista móvil (390 px)
test.describe('Vista móvil del administrador (390 × 844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  for (const ruta of ['/estructuras', '/usuarios', '/empresas', '/umbrales', '/alertas']) {
    test(`CP-148: la tabla de ${ruta} se muestra como tarjetas y sin scroll horizontal`, async ({ page }) => {
      await iniciarSesion(page, 'ADMIN');
      await page.goto(ruta);
      await expect(page.locator('table.tabla-cards')).toBeVisible();
      // La fila de encabezados se oculta y cada celda lleva su etiqueta (data-label).
      const cab = await page.locator('table.tabla-cards thead').first().boundingBox();
      expect(cab === null || (cab.width <= 2 && cab.height <= 2), 'encabezado oculto a la vista (1 px)').toBe(true);
      // Con datos: cada celda lleva su etiqueta. Sin datos (p. ej. alertas vacías): queda la fila de "sin registros".
      await expect(page.locator('table.tabla-cards td[data-label], table.tabla-cards td.vacio').first()).toBeVisible();
      const desborda = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      expect(desborda, 'sin scroll horizontal').toBe(false);
    });
  }

  test('CP-147: campos y botones del formulario miden al menos 44 px; los de las filas, al menos 40 px', async ({ page }) => {
    await iniciarSesion(page, 'ADMIN');
    await page.goto('/usuarios');
    await page.getByRole('button', { name: '➕ Nuevo usuario' }).click();
    const dlg = page.locator('dialog[open]');
    for (const id of ['#u-nombre', '#u-email', '#u-password']) {
      const caja = await dlg.locator(id).boundingBox();
      expect(caja!.height, `campo ${id}`).toBeGreaterThanOrEqual(44);
    }
    const guardar = await dlg.getByRole('button', { name: 'Crear usuario' }).boundingBox();
    expect(guardar!.height).toBeGreaterThanOrEqual(44);
    await dlg.getByRole('button', { name: 'Cancelar' }).click();

    const botonesFila = page.locator('table.tabla-cards td[data-label="Acciones"] button');
    const n = Math.min(await botonesFila.count(), 6);
    for (let i = 0; i < n; i++) {
      const caja = await botonesFila.nth(i).boundingBox();
      expect(caja!.height, `botón de fila ${i}`).toBeGreaterThanOrEqual(40);
    }
  });
});
