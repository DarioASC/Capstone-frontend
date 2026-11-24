import { expect, request, test, APIRequestContext } from '@playwright/test';
import { PNG_1X1 } from './ayuda';

// Reglas de negocio de la API (usuarios, estructuras, empresas, umbrales, observaciones, reportes, errores).
// No usa el navegador; solo corre en el proyecto "Chrome escritorio".
// Crea datos temporales con prefijo "E2E-" (empresa, estructura, usuarios) y los da de baja al final.
// Lo que la API no permite borrar (inspecciones, tipo de estructura E2E, usuarios dados de baja) queda en la base.
//
// Variables: E2E_ADMIN_EMAIL / E2E_ADMIN_PASS. Opcional: E2E_API (por defecto http://localhost:3000),
// E2E_FRONTEND (por defecto http://localhost:4200).
const API = process.env.E2E_API ?? 'http://localhost:3000';
const FRONT = process.env.E2E_FRONTEND ?? 'http://localhost:4200';
const PROYECTO = 'Chrome escritorio';
const CLAVE = 'ClaveE2E-12345';
const SUFIJO = String(Date.now());

// Se ejecutan en el orden del archivo (1 trabajador); un fallo no omite las siguientes pruebas.

let admin: APIRequestContext;
let anonimo: APIRequestContext;
let adminId = 0;
let empresaId = 0;
let estructuraId = 0;
const usuariosCreados: number[] = [];
let inspector: APIRequestContext;          // INTERNO inspector temporal
let inspectorId = 0;
let inspeccionDelInspector = 0;
let obsAdmin = 0;

const lista = (j: any): any[] => (Array.isArray(j) ? j : j?.datos ?? []);
const PNG = { name: 'prueba.png', mimeType: 'image/png', buffer: PNG_1X1 };

async function entrar(email: string, password: string) {
  const c = await request.newContext({ baseURL: API });
  const r = await c.post('/auth/login', { data: { email, password } });
  if (!r.ok()) throw new Error(`Login de ${email} falló: HTTP ${r.status()}`);
  return c;
}

async function crearUsuario(extra: Record<string, unknown>) {
  const r = await admin.post('/usuarios/corporativo', {
    data: { nombre: `E2E-Usuario-${SUFIJO}`, password: CLAVE, tipo_usuario: 'INTERNO', rol: 'inspector', ...extra },
  });
  expect(r.status(), await r.text()).toBe(201);
  const u = await r.json();
  usuariosCreados.push(u.id);
  return u;
}

test.beforeAll(async ({}, testInfo) => {
  if (testInfo.project.name !== PROYECTO) return;
  const email = process.env.E2E_ADMIN_EMAIL, pass = process.env.E2E_ADMIN_PASS;
  if (!email || !pass) return;
  anonimo = await request.newContext({ baseURL: API });
  admin = await entrar(email, pass);
  adminId = (await (await admin.get('/usuarios/perfil')).json()).id;

  const rut = `${Math.floor(10_000_000 + Math.random() * 89_999_999)}-K`;
  const e = await admin.post('/empresas', { data: { nombre: `E2E-Empresa-${SUFIJO}`, rut } });
  expect(e.status(), await e.text()).toBe(201);
  empresaId = (await e.json()).id;

  const s = await admin.post('/estructuras', {
    data: { nombre: `E2E-Estructura-${SUFIJO}`, latitud: -33.45, longitud: -70.66, empresa_id: empresaId },
  });
  expect(s.status(), await s.text()).toBe(201);
  estructuraId = (await s.json()).id;
});

test.afterAll(async () => {
  if (!admin) return;
  for (const id of usuariosCreados) await admin.delete(`/usuarios/${id}`).catch(() => {});
  if (estructuraId) await admin.delete(`/estructuras/${estructuraId}`).catch(() => {});
  if (empresaId) await admin.delete(`/empresas/${empresaId}`).catch(() => {});
  await inspector?.dispose(); await admin.dispose(); await anonimo?.dispose();
});

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== PROYECTO, 'Las pruebas de API corren solo en un proyecto');
  test.skip(!admin, 'Faltan credenciales E2E_ADMIN_EMAIL y E2E_ADMIN_PASS');
});

// ---------------------------------------------------------------- Sesión y cuentas
test.describe('Sesión y cuentas', () => {
  test('CP-004: la cookie vence a las 8 horas y el JWT también', async () => {
    const c = await entrar(process.env.E2E_ADMIN_EMAIL!, process.env.E2E_ADMIN_PASS!);
    const cookie = (await c.storageState()).cookies.find(k => k.name === 'srife_token')!;
    const horas = (cookie.expires - Date.now() / 1000) / 3600;
    expect(horas).toBeGreaterThan(7.9);
    expect(horas).toBeLessThan(8.1);
    const payload = JSON.parse(Buffer.from(cookie.value.split('.')[1], 'base64url').toString());
    expect(payload.exp - payload.iat).toBe(8 * 3600);
    expect(payload.password_hash ?? payload.password).toBeUndefined();
    await c.dispose();
  });

  test('CP-002: el registro público crea un cliente externo sin rol y con términos aceptados', async () => {
    const email = `e2e-cliente-${SUFIJO}@example.com`;
    const r = await anonimo.post('/usuarios/registro', {
      data: { nombre: `E2E-Cliente-${SUFIJO}`, email, password: CLAVE, acepta_terminos: true },
    });
    expect(r.status(), await r.text()).toBe(201);
    const u = await r.json();
    usuariosCreados.push(u.id);
    expect(u.tipo_usuario).toBe('EXTERNO_CLIENTE');
    expect(u.rol).toBeNull();
    expect(u.fecha_aceptacion_terminos).toBeTruthy();
    expect(JSON.stringify(u)).not.toMatch(/password_hash|google_id|\$2[aby]\$/);
    const c = await entrar(email, CLAVE);
    expect((await c.get('/auth/sesion')).status()).toBe(200);
    await c.dispose();
  });

  test('CP-010 y CP-011: crear usuario válido; contraseña corta, correo repetido y rol inválido se rechazan', async () => {
    const u = await crearUsuario({ nombre: `E2E-Inspector-${SUFIJO}`, email: `e2e-insp-${SUFIJO}@example.com` });
    inspectorId = u.id;
    expect(u.rol).toBe('inspector');
    expect(u.tipo_usuario).toBe('INTERNO');
    expect(u.con_password).toBe(true);

    const base = { nombre: 'E2E-X', tipo_usuario: 'INTERNO', rol: 'inspector' };
    const corta = await admin.post('/usuarios/corporativo', { data: { ...base, email: `e2e-corta-${SUFIJO}@example.com`, password: '1234567' } });
    expect(corta.status()).toBe(400);
    const repetido = await admin.post('/usuarios/corporativo', { data: { ...base, email: u.email, password: CLAVE } });
    expect(repetido.status()).toBe(409);
    const rolMalo = await admin.post('/usuarios/corporativo', { data: { ...base, email: `e2e-rol-${SUFIJO}@example.com`, password: CLAVE, rol: 'dueño' } });
    expect(rolMalo.status()).toBe(400);
    const cliente = await admin.post('/usuarios/corporativo', { data: { ...base, email: `e2e-cli2-${SUFIJO}@example.com`, password: CLAVE, tipo_usuario: 'EXTERNO_CLIENTE', rol: null } });
    expect(cliente.status()).toBe(400);
  });

  test('CP-013: se edita nombre y rol; el correo no cambia aunque se envíe', async () => {
    const lista0 = await (await admin.get('/usuarios')).json();
    const u = lista0.find((x: any) => x.id === inspectorId);
    const r = await admin.put(`/usuarios/${inspectorId}`, { data: { nombre: `E2E-Editado-${SUFIJO}`, rol: 'supervisor', email: 'otro@example.com' } });
    expect(r.status(), await r.text()).toBe(200);
    const v = await r.json();
    expect(v.nombre).toBe(`E2E-Editado-${SUFIJO}`);
    expect(v.rol).toBe('supervisor');
    expect(v.email).toBe(u.email);
    // vuelve a inspector para las pruebas siguientes
    expect((await admin.put(`/usuarios/${inspectorId}`, { data: { rol: 'inspector' } })).status()).toBe(200);
  });

  test('CP-015: el administrador no puede desactivarse ni cambiar su propio rol', async () => {
    expect((await admin.put(`/usuarios/${adminId}`, { data: { activo: false } })).status()).toBe(400);
    expect((await admin.put(`/usuarios/${adminId}`, { data: { rol: 'supervisor' } })).status()).toBe(400);
    expect((await admin.delete(`/usuarios/${adminId}`)).status()).toBe(400);
    expect((await admin.get('/auth/sesion')).status()).toBe(200);
  });

  test('CP-007: el cambio de rol se aplica de inmediato, sin volver a iniciar sesión', async () => {
    const email = `e2e-rol-inmediato-${SUFIJO}@example.com`;
    const u = await crearUsuario({ nombre: `E2E-Rol-${SUFIJO}`, email, rol: 'supervisor' });
    const c = await entrar(email, CLAVE);
    // un supervisor no puede subir inspecciones
    expect((await c.post('/inspecciones', { multipart: { estructura_id: String(estructuraId) } })).status()).toBe(403);
    expect((await admin.put(`/usuarios/${u.id}`, { data: { rol: 'inspector' } })).status()).toBe(200);
    // la misma sesión ya tiene el rol nuevo: ahora la petición pasa el control de rol y falla por falta de foto (400)
    expect((await c.post('/inspecciones', { multipart: { estructura_id: String(estructuraId) } })).status()).toBe(400);
    await c.dispose();
  });

  test('CP-014: desactivar una cuenta con la sesión abierta bloquea su acceso al instante', async () => {
    const email = `e2e-desactivar-${SUFIJO}@example.com`;
    const u = await crearUsuario({ nombre: `E2E-Baja-${SUFIJO}`, email });
    const c = await entrar(email, CLAVE);
    expect((await c.get('/auth/sesion')).status()).toBe(200);
    expect((await admin.delete(`/usuarios/${u.id}`)).status()).toBe(200);
    expect((await c.get('/auth/sesion')).status()).toBe(401);
    expect((await c.get('/estructuras')).status()).toBe(401);
    const intento = await anonimo.post('/auth/login', { data: { email, password: CLAVE } });
    expect(intento.status()).toBe(401);
    await c.dispose();
  });

  test('CP-132: comillas SQL en el login no dan acceso ni errores 500', async () => {
    for (const cuerpo of [
      { email: "' OR '1'='1", password: "' OR '1'='1" },
      { email: "admin@example.com'--", password: 'x' },
      { email: process.env.E2E_ADMIN_EMAIL!, password: "' OR 1=1 --" },
    ]) {
      const r = await anonimo.post('/auth/login', { data: cuerpo });
      expect([400, 401], JSON.stringify(cuerpo)).toContain(r.status());
    }
  });

  test('CP-134: CORS solo autoriza al frontend; un origen ajeno no queda autorizado', async () => {
    // Con un origen fijo, el servidor responde siempre con el origen del frontend; el navegador bloquea
    // la petición porque ese valor no coincide con el de la página ajena. Lo que no debe pasar es que
    // devuelva el origen ajeno o un comodín (*).
    const ajeno = 'http://sitio-malo.example';
    const malo = await anonimo.get('/tipos-estructura', { headers: { Origin: ajeno } });
    const permitido = malo.headers()['access-control-allow-origin'];
    expect(permitido).not.toBe(ajeno);
    expect(permitido).not.toBe('*');
    const pre = await anonimo.fetch('/estructuras', {
      method: 'OPTIONS',
      headers: { Origin: ajeno, 'Access-Control-Request-Method': 'GET' },
    });
    expect(pre.headers()['access-control-allow-origin']).not.toBe(ajeno);
    expect(pre.headers()['access-control-allow-origin']).not.toBe('*');
    const bueno = await anonimo.get('/tipos-estructura', { headers: { Origin: FRONT } });
    expect(bueno.headers()['access-control-allow-origin']).toBe(FRONT);
    expect(bueno.headers()['access-control-allow-credentials']).toBe('true');
  });
});

// ---------------------------------------------------------------- Estructuras, tipos y empresas
test.describe('Estructuras, tipos y empresas', () => {
  test('CP-017 y CP-019: la estructura temporal existe; nombre vacío y coordenadas fuera de rango se rechazan', async () => {
    const r = await admin.get(`/estructuras/${estructuraId}`);
    expect(r.status()).toBe(200);
    expect((await r.json()).nombre).toBe(`E2E-Estructura-${SUFIJO}`);
    const ok = { nombre: 'E2E-X', latitud: -33.4, longitud: -70.6 };
    for (const malo of [{ ...ok, latitud: 95 }, { ...ok, latitud: -91 }, { ...ok, longitud: 181 }, { ...ok, longitud: '' }, { ...ok, nombre: '   ' }, { ...ok, nombre: 'x'.repeat(151) }]) {
      expect((await admin.post('/estructuras', { data: malo })).status(), JSON.stringify(malo).slice(0, 80)).toBe(400);
    }
  });

  test('CP-018: el catálogo de tipos admite uno nuevo; vacío, repetido y demasiado largo se rechazan', async () => {
    const nombre = 'E2E-Tipo-prueba';
    const existentes = lista(await (await admin.get('/tipos-estructura')).json());
    if (!existentes.some((t: any) => t.nombre === nombre)) {
      const r = await admin.post('/tipos-estructura', { data: { nombre } });
      expect(r.status(), await r.text()).toBe(201);
    }
    expect((await admin.post('/tipos-estructura', { data: { nombre } })).status()).toBe(409);
    expect((await admin.post('/tipos-estructura', { data: { nombre: '  ' } })).status()).toBe(400);
    expect((await admin.post('/tipos-estructura', { data: { nombre: 'x'.repeat(101) } })).status()).toBe(400);
    const otra = lista(await (await admin.get('/tipos-estructura')).json());
    expect(otra.some((t: any) => t.nombre === nombre)).toBe(true);
  });

  test('CP-020: editar la estructura cambia sus datos y conserva la empresa', async () => {
    const r = await admin.put(`/estructuras/${estructuraId}`, { data: { nombre: `E2E-Estructura-${SUFIJO}-editada` } });
    expect(r.status(), await r.text()).toBe(200);
    const v = await r.json();
    expect(v.nombre).toBe(`E2E-Estructura-${SUFIJO}-editada`);
    expect(v.empresa?.id ?? v.empresa_id).toBe(empresaId);
  });

  test('CP-090: la lista de empresas informa cantidad de usuarios y de estructuras', async () => {
    const e = lista(await (await admin.get('/empresas')).json()).find((x: any) => x.id === empresaId);
    expect(e).toBeTruthy();
    expect(e.cantidad_estructuras).toBe(1);
    expect(e.cantidad_usuarios).toBe(0);
  });
});

// ---------------------------------------------------------------- Umbrales
test.describe('Umbrales (valores altos: no disparan alertas reales)', () => {
  test('CP-031, CP-033 y CP-038: fijar, modificar y quitar el umbral', async () => {
    const f = await admin.put(`/estructuras/${estructuraId}/umbral`, { data: { viento_max_kmh: 200, lluvia_max_mm: 300 } });
    expect(f.status(), await f.text()).toBe(200);
    expect(await f.json()).toMatchObject({ umbral_viento_kmh: 200, umbral_lluvia_mm: 300 });
    let e = await (await admin.get(`/estructuras/${estructuraId}`)).json();
    expect([e.umbral_viento_kmh, e.umbral_lluvia_mm]).toEqual([200, 300]);

    const m = await admin.put(`/estructuras/${estructuraId}/umbral`, { data: { viento_max_kmh: 250, lluvia_max_mm: 350 } });
    expect(await m.json()).toMatchObject({ umbral_viento_kmh: 250, umbral_lluvia_mm: 350 });

    expect((await admin.delete(`/estructuras/${estructuraId}/umbral`)).status()).toBe(200);
    e = await (await admin.get(`/estructuras/${estructuraId}`)).json();
    expect([e.umbral_viento_kmh, e.umbral_lluvia_mm]).toEqual([null, null]);
  });

  test('CP-034: valores no válidos se rechazan y no se guardan', async () => {
    for (const malo of [
      { viento_max_kmh: 0, lluvia_max_mm: 10 }, { viento_max_kmh: -5, lluvia_max_mm: 10 },
      { viento_max_kmh: 12.5, lluvia_max_mm: 10 }, { viento_max_kmh: 'abc', lluvia_max_mm: 10 },
      { viento_max_kmh: 100, lluvia_max_mm: null }, { viento_max_kmh: 401, lluvia_max_mm: 10 },
      { viento_max_kmh: 100, lluvia_max_mm: 1001 }, {},
    ]) {
      expect((await admin.put(`/estructuras/${estructuraId}/umbral`, { data: malo })).status(), JSON.stringify(malo)).toBe(400);
    }
    const e = await (await admin.get(`/estructuras/${estructuraId}`)).json();
    expect(e.umbral_viento_kmh).toBeNull();
  });

  test('CP-036: supervisor e inspector reciben 403 al fijar o quitar un umbral', async () => {
    const mails = [`e2e-umb-sup-${SUFIJO}@example.com`, `e2e-umb-ins-${SUFIJO}@example.com`];
    await crearUsuario({ nombre: `E2E-UmbSup-${SUFIJO}`, email: mails[0], rol: 'supervisor' });
    await crearUsuario({ nombre: `E2E-UmbIns-${SUFIJO}`, email: mails[1], rol: 'inspector' });
    for (const mail of mails) {
      const c = await entrar(mail, CLAVE);
      expect((await c.put(`/estructuras/${estructuraId}/umbral`, { data: { viento_max_kmh: 100, lluvia_max_mm: 100 } })).status()).toBe(403);
      expect((await c.delete(`/estructuras/${estructuraId}/umbral`)).status()).toBe(403);
      await c.dispose();
    }
    const e = await (await admin.get(`/estructuras/${estructuraId}`)).json();
    expect(e.umbral_viento_kmh).toBeNull();
  });
});

// ---------------------------------------------------------------- Inspecciones
test.describe('Inspecciones', () => {
  test('CP-024, CP-027 y CP-064: se aceptan WebP y PNG; la foto queda asociada a la estructura y a quien la subió', async () => {
    const email = `e2e-insp-sube-${SUFIJO}@example.com`;
    const u = await crearUsuario({ nombre: `E2E-Sube-${SUFIJO}`, email });
    inspector = await entrar(email, CLAVE);
    inspectorId = u.id;

    const t0 = Date.now();
    const png = await inspector.post('/inspecciones', { multipart: { estructura_id: String(estructuraId), foto: PNG } });
    const ms = Date.now() - t0;
    expect(png.status(), await png.text()).toBeLessThan(300);
    inspeccionDelInspector = (await png.json()).id;
    console.log(`Tiempo de confirmación de la subida (local): ${ms} ms`);
    expect(ms, 'la confirmación tarda 3 s o menos').toBeLessThanOrEqual(3000);

    const webp = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');
    const w = await inspector.post('/inspecciones', { multipart: { estructura_id: String(estructuraId), foto: { name: 'prueba.webp', mimeType: 'image/webp', buffer: webp } } });
    expect(w.status(), await w.text()).toBeLessThan(300);

    const d = await (await admin.get(`/inspecciones/${inspeccionDelInspector}`)).json();
    expect(d.estructura.id).toBe(estructuraId);
    expect(d.usuario.id).toBe(inspectorId);
    expect(d.tiene_imagen).toBe(true);
    expect(['PENDIENTE', 'PROCESANDO', 'COMPLETADO', 'ERROR']).toContain(d.estado_procesamiento);
  });

  test('CP-065: un filtro sin coincidencias devuelve una lista vacía', async () => {
    const r = await admin.get(`/inspecciones?estructura_id=${estructuraId}&nivel_dano=DANO_CRITICO&limite=10`);
    expect(r.status()).toBe(200);
    const j = await r.json();
    expect(lista(j)).toEqual([]);
  });
});

// ---------------------------------------------------------------- Observaciones y XSS
test.describe('Observaciones', () => {
  test('CP-103, CP-104 y CP-133: el texto se guarda tal cual (sin ejecutarse) y la lista va de la más reciente a la más antigua', async () => {
    const xss = '<script>alert(1)</script> <img src=x onerror=alert(2)>';
    const a = await admin.post(`/estructuras/${estructuraId}/observaciones`, { data: { texto: `E2E primera ${SUFIJO}` } });
    expect(a.status(), await a.text()).toBe(201);
    const b = await admin.post(`/estructuras/${estructuraId}/observaciones`, { data: { texto: xss } });
    expect(b.status(), await b.text()).toBe(201);
    obsAdmin = (await b.json()).id;
    const l = lista(await (await admin.get(`/estructuras/${estructuraId}/observaciones`)).json());
    expect(l[0].texto).toBe(xss);
    expect(l[1].texto).toBe(`E2E primera ${SUFIJO}`);
    expect(JSON.stringify(l[0])).not.toMatch(/password|email/i);
    expect((await admin.post(`/estructuras/${estructuraId}/observaciones`, { data: { texto: '   ' } })).status()).toBe(400);
    expect((await admin.post(`/estructuras/${estructuraId}/observaciones`, { data: { texto: 'x'.repeat(1001) } })).status()).toBe(400);
  });

  test('CP-106: solo el administrador elimina observaciones', async () => {
    const r = await inspector.delete(`/estructuras/${estructuraId}/observaciones/${obsAdmin}`);
    expect(r.status()).toBe(403);
    const ok = await admin.delete(`/estructuras/${estructuraId}/observaciones/${obsAdmin}`);
    expect(ok.status(), await ok.text()).toBeLessThan(300);
    expect((await admin.delete(`/estructuras/${estructuraId}/observaciones/${obsAdmin}`)).status()).toBe(404);
  });
});

// ---------------------------------------------------------------- Reportes
test.describe('Reportes', () => {
  test('CP-073 y CP-075: el reporte sale en PDF o JSON, como archivo descargable', async () => {
    const pdf = await admin.get(`/reportes/estructuras/${estructuraId}?formato=pdf`);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()['content-type']).toContain('application/pdf');
    expect(pdf.headers()['content-disposition']).toMatch(/attachment; filename=".*\.pdf"/);
    expect((await pdf.body()).subarray(0, 4).toString()).toBe('%PDF');

    const json = await admin.get(`/reportes/estructuras/${estructuraId}?formato=json`);
    expect(json.status()).toBe(200);
    expect(json.headers()['content-type']).toContain('application/json');
    expect(json.headers()['content-disposition']).toMatch(/attachment; filename=".*\.json"/);
    expect(JSON.parse((await json.body()).toString())).toBeTruthy();

    const general = await admin.get('/reportes/general?formato=pdf');
    expect((await general.body()).subarray(0, 4).toString()).toBe('%PDF');
  });

  test('CP-076: una empresa sin estructuras da un reporte que lo indica (total 0) en vez de un error', async () => {
    const vacia = await admin.post('/empresas', { data: { nombre: `E2E-Vacia-${SUFIJO}`, rut: `${Math.floor(10_000_000 + Math.random() * 89_999_999)}-K` } });
    const id = (await vacia.json()).id;
    const j = await admin.get(`/reportes/general?formato=json&empresa_id=${id}`);
    expect(j.status()).toBe(200);
    const datos = JSON.parse((await j.body()).toString());
    expect(datos.resumen.total_estructuras).toBe(0);
    expect(datos.estructuras).toEqual([]);
    const p = await admin.get(`/reportes/general?formato=pdf&empresa_id=${id}`);
    expect(p.status()).toBe(200);
    expect((await p.body()).subarray(0, 4).toString()).toBe('%PDF');
    await admin.delete(`/empresas/${id}`);
  });
});

// ---------------------------------------------------------------- Configuración y errores
test.describe('Configuración y manejo de errores', () => {
  test('CP-116: un ajuste inexistente o fuera de rango se rechaza y no se guarda', async () => {
    expect((await admin.put('/configuracion', { data: { AJUSTE_QUE_NO_EXISTE: 'x' } })).status()).toBe(400);
    const antes = JSON.stringify(await (await admin.get('/configuracion')).json());
    for (const valor of [0, 99, -3, 'abc']) {
      expect((await admin.put('/configuracion', { data: { SISMOS_MAGNITUD_MIN: valor } })).status(), String(valor)).toBe(400);
    }
    expect((await admin.put('/configuracion', { data: { SISMOS_RADIO_KM: 99999 } })).status()).toBe(400);
    const despues = JSON.stringify(await (await admin.get('/configuracion')).json());
    expect(despues).toBe(antes);
  });

  test('CP-152: los errores salen como JSON ordenado, sin pistas internas', async () => {
    const casos = [
      await admin.get('/estructuras/99999999'),
      await admin.get('/estructuras/abc'),
      await admin.post('/usuarios/corporativo', { data: { tipo_usuario: 'INTERNO' } }),
      await admin.post('/empresas', { data: { nombre: 'E2E', rut: 'no-es-un-rut' } }),
      await anonimo.get('/ruta/que/no/existe'),
    ];
    for (const r of casos) {
      expect([400, 401, 404]).toContain(r.status());
      expect(r.headers()['content-type']).toContain('application/json');
      const t = await r.text();
      expect(t).not.toMatch(/node_modules|\.ts:\d+|at \w+\.\w+ \(|SELECT |typeorm|QueryFailed/i);
      expect(JSON.parse(t).message).toBeTruthy();
    }
  });
});

// ---------------------------------------------------------------- Perfil, anonimización y baja (al final)
test.describe('Perfil, retiro de consentimiento y baja lógica', () => {
  test('CP-084: el perfil muestra los datos propios, sin contraseña ni id de Google', async () => {
    const p = await (await inspector.get('/usuarios/perfil')).json();
    expect(p.id).toBe(inspectorId);
    expect(p.email).toContain('e2e-insp-sube-');
    expect(JSON.stringify(p)).not.toMatch(/password_hash|google_id|\$2[aby]\$/);
  });

  test('CP-085, CP-086 y CP-087: retirar el consentimiento anonimiza, cierra la sesión y conserva la inspección', async () => {
    const r = await inspector.post('/usuarios/perfil/revocar-terminos');
    expect(r.status(), await r.text()).toBeLessThan(300);
    expect((await inspector.get('/auth/sesion')).status()).toBe(401);
    expect((await anonimo.post('/auth/login', { data: { email: `e2e-insp-sube-${SUFIJO}@example.com`, password: CLAVE } })).status()).toBe(401);

    const usuarios = await (await admin.get('/usuarios')).json();
    expect(usuarios.some((u: any) => u.id === inspectorId)).toBe(false);
    const d = await admin.get(`/inspecciones/${inspeccionDelInspector}`);
    expect(d.status()).toBe(200);
    expect((await d.json()).usuario?.nombre).toBe('Usuario eliminado');
  });

  test('CP-021: dar de baja la estructura la oculta, pero conserva su historial', async () => {
    expect((await admin.delete(`/estructuras/${estructuraId}`)).status()).toBeLessThan(300);
    expect((await admin.get(`/estructuras/${estructuraId}`)).status()).toBe(404);
    const e = lista(await (await admin.get('/estructuras')).json());
    expect(e.some((x: any) => x.id === estructuraId)).toBe(false);
    const d = await admin.get(`/inspecciones/${inspeccionDelInspector}`);
    expect(d.status()).toBe(200);
  });
});

// ---------------------------------------------------------------- Rendimiento (al final: si falla, no afecta a las demás)
test.describe('Rendimiento', () => {
  test('CP-138: cinco subidas simultáneas se confirman dentro de 3 segundos', async () => {
    const s = await admin.post('/estructuras', {
      data: { nombre: `E2E-Concurrencia-${SUFIJO}`, latitud: -33.45, longitud: -70.66, empresa_id: empresaId },
    });
    expect(s.status(), await s.text()).toBe(201);
    const id = (await s.json()).id;
    try {
      const t0 = Date.now();
      const rs = await Promise.all(Array.from({ length: 5 }, async () => {
        const t = Date.now();
        const r = await admin.post('/inspecciones', { multipart: { estructura_id: String(id), foto: PNG } });
        return { r, ms: Date.now() - t };
      }));
      const total = Date.now() - t0;
      for (const { r } of rs) expect(r.status(), await r.text()).toBeLessThan(300);
      console.log(`Cinco subidas simultáneas: total ${total} ms; cada una: ${rs.map(x => x.ms).join(', ')} ms`);
      const t1 = Date.now(); await admin.get('/tipos-estructura');
      console.log(`Consulta simple: ${Date.now() - t1} ms`);
      expect(Math.max(...rs.map(x => x.ms)), 'la subida más lenta se confirma en 3 s o menos').toBeLessThanOrEqual(3000);
    } finally {
      await admin.delete(`/estructuras/${id}`).catch(() => {});
    }
  });
});
