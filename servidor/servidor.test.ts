import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error módulo JS sin tipos
import { construirCatalogo } from '../scripts/catalogo-lib.mjs';
import { pluginArchivos } from './pluginArchivos';

let dir: string;
let carpeta: string;
let servidor: http.Server;
let base: string;
let catalogo: { elementos: { id: string; nombre: string; rutaRelativa: string }[] };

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
  const rutaCat = path.join(dir, 'catalogo.json');
  // Elemento manipulado a mano que intenta salir de la raíz.
  const manipulado = { ...catalogo.elementos[0], id: 'ffffffffffffffff', rutaRelativa: '../secreto.txt', nombre: 'secreto.txt' };
  writeFileSync(rutaCat, JSON.stringify({ ...catalogo, elementos: [...catalogo.elementos, manipulado] }));

  const plugin = pluginArchivos(rutaCat);
  const pila: ((req: http.IncomingMessage, res: http.ServerResponse, next: () => void) => void)[] = [];
  (plugin.configureServer as (s: unknown) => void)({ middlewares: { use: (f: (typeof pila)[number]) => pila.push(f) } });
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
    const otro = pluginArchivos(path.join(dir, 'no-existe.json'));
    const pila2: ((req: http.IncomingMessage, res: http.ServerResponse, next: () => void) => void)[] = [];
    (otro.configureServer as (s: unknown) => void)({ middlewares: { use: (f: (typeof pila2)[number]) => pila2.push(f) } });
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
  it('solo acepta GET y HEAD', async () => {
    expect((await fetch(`${base}/api/catalogo`, { method: 'POST' })).status).toBe(405);
  });
});
