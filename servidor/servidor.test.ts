import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { construirCatalogo, DESCARGA_A_MEDIAS, EXTENSIONES_VIDEO, leerConfig } from '../scripts/catalogo-lib.mjs';
import { resolverTipo } from '../src/catalogo/tiposArchivo';
import { pluginArchivos } from './pluginArchivos';

let dir: string;
let carpeta: string;
let servidor: http.Server;
let base: string;
let catalogo: Awaited<ReturnType<typeof construirCatalogo>>;
let proyecto: string;
let elegida: string | null = null;
let cerrarPlugin = () => {};

beforeAll(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'biblioteca-test-'));
  carpeta = path.join(dir, 'datos');
  mkdirSync(path.join(carpeta, 'sub', 'node_modules'), { recursive: true });
  writeFileSync(path.join(carpeta, 'hola.txt'), 'hola mundo');
  writeFileSync(path.join(carpeta, 'sub', 'pagina.html'), '<script>alert(1)</script>');
  writeFileSync(path.join(carpeta, 'sub', 'node_modules', 'x.js'), 'x');
  writeFileSync(path.join(carpeta, '.oculto'), 'x');
  writeFileSync(path.join(dir, 'secreto.txt'), 'fuera de la raíz');
  try {
    symlinkSync(path.join(dir, 'secreto.txt'), path.join(carpeta, 'enlace.txt'));
  } catch {
    /* en Windows sin permisos no se pueden crear enlaces; se omite */
  }
  catalogo = await construirCatalogo([carpeta]);
  proyecto = path.join(dir, 'proyecto');
  mkdirSync(path.join(proyecto, 'catalogo'), { recursive: true });
  const rutaCat = path.join(proyecto, 'catalogo', 'catalogo.json');
  // Elemento manipulado a mano que intenta salir de la raíz.
  const manipulado = { ...catalogo.elementos[0], id: 'ffffffffffffffff', rutaRelativa: '../secreto.txt', nombre: 'secreto.txt' };
  writeFileSync(rutaCat, JSON.stringify({ ...catalogo, elementos: [...catalogo.elementos, manipulado] }));

  const plugin = pluginArchivos(proyecto, { regenerarAlArrancar: false, selector: async () => elegida, esperaVigilancia: 150 });
  cerrarPlugin = plugin.cerrar;
  const pila: ((req: http.IncomingMessage, res: http.ServerResponse, next: () => void) => void)[] = [];
  (plugin.configureServer as (s: unknown) => void)({ middlewares: { use: (f: (typeof pila)[number]) => pila.push(f) }, config: { logger: { info() {} } } });
  servidor = http.createServer((req, res) =>
    pila[0](req, res, () => {
      res.statusCode = 404;
      res.end();
    }),
  );
  await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});

afterAll(() => {
  cerrarPlugin();
  servidor?.closeAllConnections?.();
  servidor?.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('generador del catálogo', () => {
  it('cataloga archivos, ignora ocultos, node_modules y enlaces', () => {
    const nombres = catalogo.elementos.map((e) => e.rutaRelativa).sort();
    expect(nombres).toEqual(['hola.txt', 'sub/pagina.html']);
  });
  it('respeta el máximo', async () => {
    const c = await construirCatalogo([carpeta], { maximo: 1 });
    expect(c.elementos.length).toBe(1);
  });
});

describe('servidor local', () => {
  it('sin catálogo responde 200 con sinCatalogo', async () => {
    const vacio = path.join(dir, 'vacio');
    mkdirSync(vacio);
    const otro = pluginArchivos(vacio, { regenerarAlArrancar: false });
    const pila2: ((req: http.IncomingMessage, res: http.ServerResponse, next: () => void) => void)[] = [];
    (otro.configureServer as (s: unknown) => void)({ middlewares: { use: (f: (typeof pila2)[number]) => pila2.push(f) }, config: { logger: { info() {} } } });
    const s2 = http.createServer((req, res) => pila2[0](req, res, () => res.end()));
    await new Promise<void>((r) => s2.listen(0, '127.0.0.1', r));
    const r = await fetch(`http://127.0.0.1:${(s2.address() as AddressInfo).port}/api/catalogo`);
    s2.close();
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ sinCatalogo: true });
  });
  it('sirve el catálogo', async () => {
    const r = await fetch(`${base}/api/catalogo`);
    expect(r.status).toBe(200);
    expect((await r.json()).elementos.length).toBe(3);
  });
  it('sirve un archivo por id, como texto y con cabeceras seguras', async () => {
    const e = catalogo.elementos.find((x) => x.nombre === 'pagina.html')!;
    const r = await fetch(`${base}/api/archivo/${e.id}`);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('text/plain');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('content-security-policy')).toBe('sandbox');
  });
  it('admite rangos', async () => {
    const e = catalogo.elementos.find((x) => x.nombre === 'hola.txt')!;
    const r = await fetch(`${base}/api/archivo/${e.id}`, { headers: { Range: 'bytes=0-3' } });
    expect(r.status).toBe(206);
    expect(await r.text()).toBe('hola');
  });
  it('rechaza rutas fuera de la raíz, ids desconocidos y rutas libres', async () => {
    expect((await fetch(`${base}/api/archivo/ffffffffffffffff`)).status).toBe(403);
    expect((await fetch(`${base}/api/archivo/0000000000000000`)).status).toBe(404);
    expect((await fetch(`${base}/api/archivo/..%2F..%2Fsecreto.txt`)).status).toBe(404);
  });
  it('rechaza métodos raros y cambios que no vienen de la propia página', async () => {
    expect((await fetch(`${base}/api/catalogo`, { method: 'DELETE' })).status).toBe(405);
    const cuerpo = JSON.stringify({ ruta: carpeta });
    // Sin Origin, con Origin ajeno y con otro tipo de contenido.
    expect((await fetch(`${base}/api/carpetas`, { method: 'POST', body: cuerpo, headers: { 'Content-Type': 'application/json' } })).status).toBe(403);
    expect((await fetch(`${base}/api/carpetas`, { method: 'POST', body: cuerpo, headers: { 'Content-Type': 'application/json', Origin: 'http://otra.example' } })).status).toBe(403);
    expect((await fetch(`${base}/api/carpetas`, { method: 'POST', body: cuerpo, headers: { 'Content-Type': 'text/plain', Origin: base } })).status).toBe(403);
  });
});

describe('libros colocados a mano', () => {
  const propia = () => ({ 'Content-Type': 'application/json', Origin: base });
  const enviar = (cuerpo: unknown, cabeceras: Record<string, string> = propia()) => fetch(`${base}/api/colocacion`, { method: 'POST', headers: cabeceras, body: JSON.stringify(cuerpo) });
  const id = 'a'.repeat(16);

  it('empieza vacía, guarda un sitio, lo cambia, lo quita y vacía', async () => {
    expect(await (await fetch(`${base}/api/colocacion`)).json()).toEqual({ libros: {} });
    let r = (await (await enviar({ id, hueco: '1|derecha|-6.0', balda: 2 })).json()) as { libros: Record<string, { hueco: string; balda: number; orden: number }> };
    expect(r.libros[id]).toMatchObject({ hueco: '1|derecha|-6.0', balda: 2 });
    expect(r.libros[id].orden).toBeGreaterThan(0);
    r = (await (await enviar({ id, hueco: '0|fondo|3.0', balda: 0 })).json()) as typeof r;
    expect(Object.keys(r.libros)).toEqual([id]);
    expect(r.libros[id].hueco).toBe('0|fondo|3.0');
    // Queda en disco: lo ve una lectura nueva.
    expect(((await (await fetch(`${base}/api/colocacion`)).json()) as typeof r).libros[id].balda).toBe(0);
    await enviar({ id: 'b'.repeat(16), hueco: '0|frente|-4.0', balda: 4 });
    r = (await (await enviar({ id, quitar: true })).json()) as typeof r;
    expect(Object.keys(r.libros)).toEqual(['b'.repeat(16)]);
    expect(await (await enviar({ vaciar: true })).json()).toEqual({ libros: {} });
  });
  it('rechaza sitios mal formados y peticiones de otra web', async () => {
    for (const malo of [{ id: 'corto', hueco: '0|fondo|3.0', balda: 0 }, { id, hueco: '../../x', balda: 0 }, { id, hueco: '0|fondo|3.0', balda: -1 }, { id, hueco: '0|fondo|3.0', balda: 1.5 }, { id, hueco: '2|techo|3.0', balda: 0 }, {}]) {
      expect((await enviar(malo)).status, JSON.stringify(malo)).toBe(400);
    }
    expect((await enviar({ id, hueco: '0|fondo|3.0', balda: 0 }, { 'Content-Type': 'application/json', Origin: 'http://otra.web' })).status).toBe(403);
    expect(await (await fetch(`${base}/api/colocacion`)).json()).toEqual({ libros: {} });
  });
  it('ignora lo que no entiende de un archivo tocado a mano', async () => {
    writeFileSync(path.join(proyecto, 'biblioteca.colocacion.json'), JSON.stringify({ libros: { [id]: { hueco: '0|fondo|3.0', balda: 1, orden: 5 }, mal: { hueco: 'x' }, ['c'.repeat(16)]: { hueco: '0|fondo|3.0', balda: 'dos', orden: 1 } } }));
    expect(await (await fetch(`${base}/api/colocacion`)).json()).toEqual({ libros: { [id]: { hueco: '0|fondo|3.0', balda: 1, orden: 5 } } });
    await enviar({ vaciar: true });
  });
});

describe('carpetas configurables', () => {
  const post = (ruta: string, cuerpo: unknown = {}) =>
    fetch(`${base}${ruta}`, { method: 'POST', body: JSON.stringify(cuerpo), headers: { 'Content-Type': 'application/json', Origin: base } });

  it('rechaza rutas que no valen', async () => {
    expect((await post('/api/carpetas', { ruta: path.join(dir, 'no-existe') })).status).toBe(400);
    expect((await post('/api/carpetas', { ruta: path.join(carpeta, 'hola.txt') })).status).toBe(400);
    expect((await post('/api/carpetas', { ruta: path.parse(dir).root })).status).toBe(400);
    expect((await post('/api/carpetas', { ruta: 'relativa/sin/disco' })).status).toBe(400);
    expect((await post('/api/carpetas', {})).status).toBe(400);
  });
  it('añade una carpeta, regenera el catálogo y sirve sus archivos', async () => {
    const r = await post('/api/carpetas', { ruta: carpeta });
    expect(r.status).toBe(200);
    expect((await r.json()).archivos).toBe(2);
    expect((await leerConfig(proyecto)).carpetas).toEqual([carpeta]);
    // Añadirla otra vez no la duplica.
    await post('/api/carpetas', { ruta: carpeta });
    expect((await leerConfig(proyecto)).carpetas.length).toBe(1);
    const cat = await (await fetch(`${base}/api/catalogo`)).json();
    expect(cat.elementos.length).toBe(2);
    // El elemento manipulado ya no existe: el catálogo se ha regenerado desde disco.
    expect((await fetch(`${base}/api/archivo/ffffffffffffffff`)).status).toBe(404);
    const e = cat.elementos.find((x: { nombre: string }) => x.nombre === 'hola.txt');
    expect(await (await fetch(`${base}/api/archivo/${e.id}`)).text()).toBe('hola mundo');
    expect((await (await fetch(`${base}/api/carpetas`)).json()).carpetas).toEqual([carpeta]);
  });
  it('actualizar ve los archivos nuevos', async () => {
    writeFileSync(path.join(carpeta, 'nuevo.md'), '# nuevo');
    expect((await (await post('/api/catalogo/actualizar')).json()).archivos).toBe(3);
  });
  it('vigila la carpeta: un archivo nuevo rehace el catálogo y avisa a la página', async () => {
    const control = new AbortController();
    const r = await fetch(`${base}/api/eventos`, { signal: control.signal });
    expect(r.headers.get('content-type')).toContain('text/event-stream');
    const lector = r.body!.getReader();
    const texto = new TextDecoder();
    let recibido = '';
    // Una sola lectura pendiente cada vez: si vence el plazo, la misma lectura sigue valiendo para la espera siguiente.
    let lectura: ReturnType<typeof lector.read> | null = null;
    const hasta = async (patron: RegExp, ms: number) => {
      const fin = Date.now() + ms;
      while (!patron.test(recibido) && Date.now() < fin) {
        lectura ??= lector.read();
        const trozo = await Promise.race([lectura, new Promise<null>((ok) => setTimeout(() => ok(null), fin - Date.now()))]);
        if (!trozo) break;
        lectura = null;
        if (trozo.done) break;
        recibido += texto.decode(trozo.value, { stream: true });
      }
      return patron.test(recibido);
    };
    try {
      expect(await hasta(/conectado/, 2000)).toBe(true);
      // Lo que el catálogo no recoge (archivos ocultos) no provoca avisos…
      writeFileSync(path.join(carpeta, '.borrador'), 'x');
      expect(await hasta(/event: catalogo/, 700)).toBe(false);
      // …un archivo de verdad, sí.
      writeFileSync(path.join(carpeta, 'sub', 'vigilado.txt'), 'hola');
      expect(await hasta(/event: catalogo\ndata: \{"archivos":4\}/, 5000)).toBe(true);
      const cat = (await (await fetch(`${base}/api/catalogo`)).json()) as { elementos: { nombre: string }[] };
      expect(cat.elementos.some((e) => e.nombre === 'vigilado.txt')).toBe(true);
    } finally {
      control.abort();
      rmSync(path.join(carpeta, 'sub', 'vigilado.txt'), { force: true });
      rmSync(path.join(carpeta, '.borrador'), { force: true });
      // Se deja pasar el aviso del borrado para que no se cruce con la prueba siguiente.
      await new Promise((ok) => setTimeout(ok, 600));
    }
  }, 15_000);
  it('un vídeo nuevo se anuncia cuando ya está entero; una descarga a medias, no', async () => {
    const control = new AbortController();
    const r = await fetch(`${base}/api/eventos`, { signal: control.signal });
    const lector = r.body!.getReader();
    const texto = new TextDecoder();
    let recibido = '';
    let lectura: ReturnType<typeof lector.read> | null = null;
    const hasta = async (patron: RegExp, ms: number) => {
      const fin = Date.now() + ms;
      while (!patron.test(recibido) && Date.now() < fin) {
        lectura ??= lector.read();
        const trozo = await Promise.race([lectura, new Promise<null>((ok) => setTimeout(() => ok(null), fin - Date.now()))]);
        if (!trozo) break;
        lectura = null;
        if (trozo.done) break;
        recibido += texto.decode(trozo.value, { stream: true });
      }
      return patron.test(recibido);
    };
    const aMedias = path.join(carpeta, 'peli.mp4.crdownload');
    const peli = path.join(carpeta, 'peli.mp4');
    try {
      expect(await hasta(/conectado/, 2000)).toBe(true);
      // Mientras el navegador descarga, el archivo tiene otra extensión: ni entra en el catálogo ni se anuncia.
      writeFileSync(aMedias, 'medio');
      expect(await hasta(/event: (catalogo|video)/, 800)).toBe(false);
      // Al terminar, el navegador le pone su nombre: entra como libro y, cuando deja de crecer, se anuncia.
      renameSync(aMedias, peli);
      expect(await hasta(/event: catalogo\ndata: \{"archivos":4\}/, 5000)).toBe(true);
      expect(await hasta(/event: video\ndata: (.*)\n/, 5000)).toBe(true);
      const aviso = JSON.parse(/event: video\ndata: (.*)\n/.exec(recibido)![1]) as { videos: { id: string; nombre: string }[] };
      expect(aviso.videos.map((v) => v.nombre)).toEqual(['peli.mp4']);
      // El id sirve para pedirlo tal cual.
      expect(await (await fetch(`${base}/api/archivo/${aviso.videos[0].id}`)).text()).toBe('medio');
      // Se anuncia una sola vez.
      recibido = '';
      expect(await hasta(/event: video/, 700)).toBe(false);
    } finally {
      control.abort();
      rmSync(aMedias, { force: true });
      rmSync(peli, { force: true });
      await new Promise((ok) => setTimeout(ok, 600));
    }
  }, 20_000);
  it('el selector añade la carpeta elegida y respeta la cancelación', async () => {
    elegida = null;
    expect(await (await post('/api/carpetas/elegir')).json()).toEqual({ cancelado: true });
    const otra = path.join(dir, 'otra');
    mkdirSync(otra);
    writeFileSync(path.join(otra, 'x.txt'), 'x');
    elegida = otra;
    expect((await (await post('/api/carpetas/elegir')).json()).archivos).toBe(4);
  });
  it('quitar todas las carpetas borra el catálogo', async () => {
    await post('/api/carpetas/quitar', { ruta: carpeta });
    const r = await (await post('/api/carpetas/quitar', { ruta: path.join(dir, 'otra') })).json();
    expect(r.archivos).toBe(0);
    expect(await (await fetch(`${base}/api/catalogo`)).json()).toEqual({ sinCatalogo: true });
  });
  it('de una carpeta «solo vídeos» entran solo los vídeos', async () => {
    const descargas = path.join(dir, 'descargas');
    mkdirSync(path.join(descargas, 'sub'), { recursive: true });
    for (const n of ['instalador.exe', 'apuntes.pdf', 'corto.mp4', 'sub/largo.MKV', 'a-medias.mp4.crdownload', 'otro.webm.part']) writeFileSync(path.join(descargas, n), 'x');
    const r = (await (await post('/api/carpetas', { ruta: descargas, soloVideos: true })).json()) as { archivos: number };
    expect(r.archivos).toBe(2);
    expect((await (await fetch(`${base}/api/carpetas`)).json()).soloVideos).toEqual([descargas]);
    const cat = (await (await fetch(`${base}/api/catalogo`)).json()) as { elementos: { rutaRelativa: string }[] };
    expect(cat.elementos.map((e) => e.rutaRelativa).sort()).toEqual(['corto.mp4', 'sub/largo.MKV']);
    // Volver a añadirla sin la marca la deja entera (sin las descargas a medias).
    expect(((await (await post('/api/carpetas', { ruta: descargas })).json()) as { archivos: number }).archivos).toBe(4);
    expect((await leerConfig(proyecto)).soloVideos).toEqual([]);
    // Al quitarla no queda rastro de la marca.
    await post('/api/carpetas', { ruta: descargas, soloVideos: true });
    await post('/api/carpetas/quitar', { ruta: descargas });
    expect(await leerConfig(proyecto)).toMatchObject({ carpetas: [], soloVideos: [] });
  });
  it('los vídeos del servidor son los mismos que la sala de cine sabe proyectar', () => {
    for (const e of EXTENSIONES_VIDEO) expect(resolverTipo(e).vista, e).toBe('video');
    for (const e of ['avi', 'txt', 'pdf', 'mp3', ...DESCARGA_A_MEDIAS]) expect(EXTENSIONES_VIDEO.has(e), e).toBe(false);
  });
});
