import { expect, request, test, APIRequestContext } from '@playwright/test';

// Pruebas de seguridad contra la API (HU14: 401 sin token, 403 por rol, aislamiento entre empresas).
// No usan el navegador: llaman directo al backend. Como el resultado no depende del navegador,
// solo corren en el proyecto "Chrome escritorio" (en los otros se omiten).
//
// Variables (además de las que ya usas): E2E_CLIENTE2_EMAIL y E2E_CLIENTE2_PASS (cliente de OTRA empresa).
// Opcional: E2E_API (por defecto http://localhost:3000).
const API = process.env.E2E_API ?? 'http://localhost:3000';
const PROYECTO = 'Chrome escritorio';

type Quien = 'ADMIN' | 'SUPERVISOR' | 'INSPECTOR' | 'CLIENTE' | 'CLIENTE2';
const cred = (q: Quien) => ({ email: process.env[`E2E_${q}_EMAIL`], pass: process.env[`E2E_${q}_PASS`] });

const sesion: Partial<Record<Quien, APIRequestContext>> = {};
let anonimo: APIRequestContext;
let idsA: number[] = [];            // estructuras visibles para CLIENTE
let idsB: number[] = [];            // estructuras visibles para CLIENTE2
let nombresA: string[] = [];
let nombresB: string[] = [];
let inspeccionesB: number[] = [];   // inspecciones de la empresa de CLIENTE2

async function entrar(q: Quien): Promise<APIRequestContext | undefined> {
  const { email, pass } = cred(q);
  if (!email || !pass) return undefined;
  const c = await request.newContext({ baseURL: API });
  const r = await c.post('/auth/login', { data: { email, password: pass } });
  if (!r.ok()) throw new Error(`No se pudo iniciar sesión como ${q}: HTTP ${r.status()}`);
  return c;
}

const lista = (j: any): any[] => (Array.isArray(j) ? j : j?.datos ?? []);

function necesita(...quienes: Quien[]) {
  const faltan = quienes.filter(q => !sesion[q]);
  test.skip(faltan.length > 0, `Faltan credenciales E2E_${faltan.join(', ')}`);
}

test.beforeAll(async ({}, testInfo) => {
  if (testInfo.project.name !== PROYECTO) return;
  anonimo = await request.newContext({ baseURL: API });
  for (const q of ['ADMIN', 'SUPERVISOR', 'INSPECTOR', 'CLIENTE', 'CLIENTE2'] as Quien[]) {
    sesion[q] = await entrar(q);
  }
  if (sesion.CLIENTE) {
    const e = lista(await (await sesion.CLIENTE.get('/estructuras')).json());
    idsA = e.map(x => x.id); nombresA = e.map(x => String(x.nombre));
  }
  if (sesion.CLIENTE2) {
    const e = lista(await (await sesion.CLIENTE2.get('/estructuras')).json());
    idsB = e.map(x => x.id); nombresB = e.map(x => String(x.nombre));
    const i = lista(await (await sesion.CLIENTE2.get('/inspecciones?limite=20')).json());
    inspeccionesB = i.map(x => x.id);
  }
});

test.afterAll(async () => {
  await anonimo?.dispose();
  for (const c of Object.values(sesion)) await c?.dispose();
});

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== PROYECTO, 'Las pruebas de API corren solo en un proyecto');
});

const PROTEGIDAS_GET = [
  '/auth/sesion', '/estructuras', '/estructuras/1', '/inspecciones', '/inspecciones/1', '/inspecciones/1/imagen',
  '/diagnosticos/1', '/reportes/general?formato=json', '/reportes/estructuras/1?formato=json', '/usuarios',
  '/usuarios/perfil', '/empresas', '/alertas', '/configuracion', '/broker/estado', '/tipos-estructura',
  '/estructuras/1/observaciones', '/estructuras/1/umbral/clima',
];
const PROTEGIDAS_ESCRITURA: Array<[string, string]> = [
  ['POST', '/inspecciones'], ['POST', '/estructuras'], ['PUT', '/estructuras/1'], ['DELETE', '/estructuras/1'],
  ['POST', '/riesgos/evaluar'], ['PUT', '/diagnosticos/1'], ['POST', '/usuarios/corporativo'],
  ['PUT', '/configuracion'], ['POST', '/empresas'], ['POST', '/estructuras/1/observaciones'],
];

test.describe('HU14.1 · Sin sesión todo se rechaza con 401', () => {
  for (const ruta of PROTEGIDAS_GET) {
    test(`SEG: GET ${ruta} sin sesión → 401`, async () => {
      expect((await anonimo.get(ruta)).status()).toBe(401);
    });
  }
  for (const [metodo, ruta] of PROTEGIDAS_ESCRITURA) {
    test(`SEG: ${metodo} ${ruta} sin sesión → 401`, async () => {
      const r = await anonimo.fetch(ruta, { method: metodo, data: {} });
      expect(r.status()).toBe(401);
    });
  }
});

test.describe('HU14.1 · Token y cookie', () => {
  test('SEG: un token inventado o alterado se rechaza con 401', async () => {
    const falso = await request.newContext({ baseURL: API, extraHTTPHeaders: { Cookie: 'srife_token=abc.def.ghi' } });
    expect((await falso.get('/estructuras')).status()).toBe(401);
    await falso.dispose();

    necesita('ADMIN');
    const c = await entrar('ADMIN');
    const cookies = (await c!.storageState()).cookies;
    const jwt = cookies.find(k => k.name === 'srife_token')?.value ?? '';
    expect(jwt.split('.').length).toBe(3);
    const alterado = jwt.slice(0, -2) + (jwt.endsWith('AA') ? 'BB' : 'AA');
    const c2 = await request.newContext({ baseURL: API, extraHTTPHeaders: { Cookie: `srife_token=${alterado}` } });
    expect((await c2.get('/estructuras')).status()).toBe(401);
    await c.dispose(); await c2.dispose();
  });

  test('SEG: la cookie de sesión es HttpOnly y el JWT no viaja en el cuerpo', async () => {
    const { email, pass } = cred('ADMIN');
    test.skip(!email || !pass, 'Faltan credenciales E2E_ADMIN');
    const r = await anonimo.post('/auth/login', { data: { email, password: pass } });
    expect(r.ok()).toBeTruthy();
    const setCookie = r.headersArray().filter(h => h.name.toLowerCase() === 'set-cookie').map(h => h.value).join('\n');
    expect(setCookie).toContain('srife_token=');
    expect(setCookie.toLowerCase()).toContain('httponly');
    expect(JSON.stringify(await r.json())).not.toMatch(/access_token|eyJ/);
  });

  test('SEG: cerrar sesión invalida la cookie', async () => {
    necesita('ADMIN');
    const c = await entrar('ADMIN');
    expect((await c!.get('/auth/sesion')).status()).toBe(200);
    await c!.post('/auth/logout');
    expect((await c!.get('/auth/sesion')).status()).toBe(401);
    await c!.dispose();
  });

  test('SEG: credenciales malas dan el mismo mensaje, exista o no el correo', async () => {
    const { email } = cred('ADMIN');
    test.skip(!email, 'Faltan credenciales E2E_ADMIN');
    const a = await anonimo.post('/auth/login', { data: { email, password: 'clave-incorrecta-123' } });
    const b = await anonimo.post('/auth/login', { data: { email: 'no.existe.zzz@example.com', password: 'clave-incorrecta-123' } });
    expect(a.status()).toBe(401);
    expect(b.status()).toBe(401);
    expect((await a.json()).message).toBe((await b.json()).message);
  });
});

test.describe('HU14.4 · Cada rol solo accede a lo suyo (403)', () => {
  const SOLO_ADMIN: Array<[string, string]> = [
    ['GET', '/usuarios'], ['GET', '/empresas'], ['GET', '/alertas'], ['GET', '/configuracion'],
    ['GET', '/broker/estado'], ['POST', '/riesgos/evaluar'], ['POST', '/estructuras'],
    ['PUT', '/estructuras/999999'], ['DELETE', '/estructuras/999999'], ['POST', '/usuarios/corporativo'],
    ['PUT', '/configuracion'], ['POST', '/empresas'], ['POST', '/tipos-estructura'],
  ];
  for (const quien of ['SUPERVISOR', 'INSPECTOR', 'CLIENTE'] as Quien[]) {
    for (const [metodo, ruta] of SOLO_ADMIN) {
      test(`SEG: ${quien} no puede ${metodo} ${ruta} → 403`, async () => {
        necesita(quien);
        const r = await sesion[quien]!.fetch(ruta, { method: metodo, data: {} });
        expect(r.status()).toBe(403);
      });
    }
  }

  test('SEG: el cliente no puede subir inspecciones ni validar diagnósticos', async () => {
    necesita('CLIENTE');
    const c = sesion.CLIENTE!;
    expect((await c.post('/inspecciones', { multipart: { estructura_id: '1' } })).status()).toBe(403);
    expect((await c.put('/diagnosticos/1', { data: { nivel_dano: 'SIN_DANO' } })).status()).toBe(403);
    expect((await c.post('/inspecciones/1/reintentar')).status()).toBe(403);
  });

  test('SEG: el cliente no ve ni escribe observaciones', async () => {
    necesita('CLIENTE');
    const c = sesion.CLIENTE!;
    expect((await c.get('/estructuras/1/observaciones')).status()).toBe(403);
    expect((await c.post('/estructuras/1/observaciones', { data: { texto: 'x' } })).status()).toBe(403);
  });

  test('SEG: el inspector no puede validar diagnósticos', async () => {
    necesita('INSPECTOR');
    expect((await sesion.INSPECTOR!.put('/diagnosticos/1', { data: { nivel_dano: 'SIN_DANO' } })).status()).toBe(403);
  });

  test('SEG: el supervisor no puede subir inspecciones', async () => {
    necesita('SUPERVISOR');
    expect((await sesion.SUPERVISOR!.post('/inspecciones', { multipart: { estructura_id: '1' } })).status()).toBe(403);
  });
});

test.describe('HU14.5 · Aislamiento entre empresas', () => {
  test('SEG: las listas de las dos empresas no se cruzan', async () => {
    necesita('CLIENTE', 'CLIENTE2');
    expect(idsA.length, 'CLIENTE necesita al menos una estructura en su empresa').toBeGreaterThan(0);
    expect(idsB.length, 'CLIENTE2 necesita al menos una estructura en su empresa').toBeGreaterThan(0);
    expect(idsA.filter(x => idsB.includes(x))).toEqual([]);
    const a = lista(await (await sesion.CLIENTE!.get('/inspecciones?limite=20')).json()).map(x => x.id);
    expect(a.filter((x: number) => inspeccionesB.includes(x))).toEqual([]);
  });

  test('SEG: un cliente no puede abrir una estructura de otra empresa', async () => {
    necesita('CLIENTE', 'CLIENTE2');
    const ajenas = idsB.filter(x => !idsA.includes(x));
    test.skip(ajenas.length === 0, 'CLIENTE2 no tiene estructuras propias');
    for (const id of ajenas.slice(0, 3)) {
      expect([403, 404], `GET /estructuras/${id}`).toContain((await sesion.CLIENTE!.get(`/estructuras/${id}`)).status());
      expect([403, 404], `reporte de ${id}`).toContain((await sesion.CLIENTE!.get(`/reportes/estructuras/${id}?formato=json`)).status());
    }
  });

  test('SEG: un cliente no puede ver el detalle ni la foto de inspecciones de otra empresa', async () => {
    necesita('CLIENTE', 'CLIENTE2');
    test.skip(inspeccionesB.length === 0, 'La empresa de CLIENTE2 no tiene inspecciones');
    for (const id of inspeccionesB.slice(0, 3)) {
      expect([403, 404], `GET /inspecciones/${id}`).toContain((await sesion.CLIENTE!.get(`/inspecciones/${id}`)).status());
      expect([403, 404], `GET /inspecciones/${id}/imagen`).toContain((await sesion.CLIENTE!.get(`/inspecciones/${id}/imagen`)).status());
    }
  });

  test('SEG: el reporte general de un cliente no incluye estructuras de otra empresa, aunque pida otra empresa_id', async () => {
    necesita('ADMIN', 'CLIENTE', 'CLIENTE2');
    const soloB = nombresB.filter(n => !nombresA.includes(n));
    test.skip(soloB.length === 0, 'No hay nombres de estructura exclusivos de la empresa B para buscar');
    const empresas = lista(await (await sesion.ADMIN!.get('/empresas')).json());
    const nombreB = process.env.E2E_EMPRESA_B_NOMBRE ?? 'empresa2';
    const idEmpresaB = empresas.find(e => e.nombre === nombreB)?.id ?? 999999;
    for (const url of ['/reportes/general?formato=json', `/reportes/general?formato=json&empresa_id=${idEmpresaB}`]) {
      const r = await sesion.CLIENTE!.get(url);
      const texto = r.ok() ? await r.text() : '';
      for (const n of soloB) expect(texto, `${url} no debe contener "${n}"`).not.toContain(n);
    }
  });
});

test.describe('Entradas inválidas y archivos subidos', () => {
  test('SEG: valores raros en filtros y ids no provocan errores 500', async () => {
    necesita('ADMIN');
    const c = sesion.ADMIN!;
    const sql = encodeURIComponent("' OR 1=1 --");
    const xss = encodeURIComponent('<script>alert(1)</script>');
    for (const ruta of [`/inspecciones?estado=${sql}`, `/inspecciones?nivel_dano=${xss}`,
      `/inspecciones?estructura_id=${sql}`, `/inspecciones?usuario_id=${sql}`, `/inspecciones?pagina=-5&limite=99999`,
      '/estructuras/abc', '/inspecciones/abc', '/reportes/general?formato=exe']) {
      const s = (await c.get(ruta)).status();
      expect(s, ruta).toBeLessThan(500);
    }
    expect((await c.get('/estructuras/abc')).status()).toBe(400);
    expect((await c.get('/reportes/general?formato=exe')).status()).toBe(400);
  });

  test('SEG: un archivo que no es imagen (texto con extensión .jpg) se rechaza', async () => {
    necesita('ADMIN');
    const c = sesion.ADMIN!;
    const e = lista(await (await c.get('/estructuras')).json());
    test.skip(e.length === 0, 'No hay estructuras');
    const r = await c.post('/inspecciones', {
      multipart: {
        estructura_id: String(e[0].id),
        foto: { name: 'falsa.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('esto no es una imagen') },
      },
    });
    expect([400, 415, 422], `HTTP ${r.status()}`).toContain(r.status());
  });

  test('SEG: una foto de más de 10 MB se rechaza', async () => {
    necesita('ADMIN');
    const c = sesion.ADMIN!;
    const e = lista(await (await c.get('/estructuras')).json());
    test.skip(e.length === 0, 'No hay estructuras');
    const r = await c.post('/inspecciones', {
      multipart: {
        estructura_id: String(e[0].id),
        foto: { name: 'grande.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(11 * 1024 * 1024, 0xff) },
      },
    });
    expect([400, 413], `HTTP ${r.status()}`).toContain(r.status());
  });
});
