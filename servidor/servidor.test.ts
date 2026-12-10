import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { construirCatalogo, leerConfig } from '../scripts/catalogo-lib.mjs';
import { pluginArchivos } from './pluginArchivos';

let dir: string;
let carpeta: string;
let servidor: http.Server;
let base: string;
let catalogo: Awaited<ReturnType<typeof construirCatalogo>>;
let proyecto: string;
let elegida: string | null = null;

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

  const plugin = pluginArchivos(proyecto, { regenerarAlArrancar: false, selector: async () => elegida });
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
});
