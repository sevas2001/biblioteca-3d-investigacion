import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { construirCatalogo, leerConfig } from '../scripts/catalogo-lib.mjs';
import { esLocal, pluginArchivos, rutaPrivada } from './pluginArchivos';
import { nombreLimpio } from './sala';

let dir: string;
let servidor: http.Server;
let base: string;
let proyecto: string;
let idArchivo: string;
let cerrarPlugin = () => {};
const INVITADO = { 'x-prueba-invitado': '1' };

beforeAll(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'biblioteca-sala-'));
  const carpeta = path.join(dir, 'datos');
  mkdirSync(carpeta);
  writeFileSync(path.join(carpeta, 'privado.txt'), 'cosas mías');
  const catalogo = await construirCatalogo([carpeta]);
  idArchivo = catalogo.elementos[0].id;
  proyecto = path.join(dir, 'proyecto');
  mkdirSync(path.join(proyecto, 'catalogo'), { recursive: true });
  writeFileSync(path.join(proyecto, 'catalogo', 'catalogo.json'), JSON.stringify(catalogo));
  writeFileSync(path.join(proyecto, 'biblioteca.config.json'), JSON.stringify({ carpetas: [carpeta] }));
  const plugin = pluginArchivos(proyecto, { regenerarAlArrancar: false, vigilar: false, esInvitado: (req) => req.headers['x-prueba-invitado'] === '1' });
  cerrarPlugin = plugin.cerrar;
  const pila: ((req: http.IncomingMessage, res: http.ServerResponse, next: () => void) => void)[] = [];
  (plugin.configureServer as (s: unknown) => void)({ middlewares: { use: (f: (typeof pila)[number]) => pila.push(f) }, config: { logger: { info() {} } } });
  servidor = http.createServer((req, res) => pila[0](req, res, () => res.end('estatico')));
  await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});

afterAll(() => {
  cerrarPlugin();
  servidor?.closeAllConnections?.();
  servidor?.close();
  rmSync(dir, { recursive: true, force: true });
});

const post = (ruta: string, cuerpo: unknown, cabeceras: Record<string, string> = {}) =>
  fetch(`${base}${ruta}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base, ...cabeceras }, body: JSON.stringify(cuerpo) });

/** Se conecta a la sala y va guardando los avisos que llegan. */
async function entrar(id: string, cabeceras: Record<string, string> = {}, nombre = '') {
  const control = new AbortController();
  const r = await fetch(`${base}/api/sala/eventos?id=${id}&nombre=${encodeURIComponent(nombre)}`, { headers: cabeceras, signal: control.signal });
  const avisos: { evento: string; dato: any }[] = [];
  const lector = r.body!.getReader();
  const texto = new TextDecoder();
  let resto = '';
  void (async () => {
    try {
      for (;;) {
        const { done, value } = await lector.read();
        if (done) return;
        resto += texto.decode(value, { stream: true });
        let corte: number;
        while ((corte = resto.indexOf('\n\n')) >= 0) {
          const m = /^event: (\w+)\ndata: (.*)$/s.exec(resto.slice(0, corte));
          resto = resto.slice(corte + 2);
          if (m) avisos.push({ evento: m[1], dato: JSON.parse(m[2]) });
        }
      }
    } catch {
      /* conexión cerrada */
    }
  })();
  const esperar = async (evento: string, cumple: (d: any) => boolean = () => true) => {
    for (let i = 0; i < 100; i++) {
      const a = avisos.find((x) => x.evento === evento && cumple(x.dato));
      if (a) return a.dato;
      await new Promise((ok) => setTimeout(ok, 20));
    }
    throw new Error(`no llegó «${evento}»`);
  };
  return { estado: r.status, avisos, esperar, salir: () => control.abort() };
}

const sq = (n: string) => (8 - Number(n[1])) * 8 + 'abcdefgh'.indexOf(n[0]);
const A = 'aaaaaaaaaaaaaaaa';
const B = 'bbbbbbbbbbbbbbbb';

describe('invitados', () => {
  it('solo es dueño quien entra desde el propio ordenador', () => {
    for (const d of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) expect(esLocal(d)).toBe(true);
    for (const d of ['192.168.1.20', '::ffff:192.168.1.20', '10.0.0.3', undefined, '']) expect(esLocal(d)).toBe(false);
  });
  it('un invitado no ve el catálogo, ni los archivos, ni las carpetas, ni Jellyfin', async () => {
    expect(await (await fetch(`${base}/api/catalogo`, { headers: INVITADO })).json()).toEqual({ sinCatalogo: true });
    expect((await fetch(`${base}/api/archivo/${idArchivo}`, { headers: INVITADO })).status).toBe(403);
    expect((await fetch(`${base}/api/carpetas`, { headers: INVITADO })).status).toBe(403);
    expect((await fetch(`${base}/api/jellyfin`, { headers: INVITADO })).status).toBe(403);
    expect((await fetch(`${base}/api/jellyfin/peliculas`, { headers: INVITADO })).status).toBe(403);
    expect(await (await fetch(`${base}/api/colocacion`, { headers: INVITADO })).json()).toEqual({ libros: {} });
    // El dueño sí.
    expect((await fetch(`${base}/api/archivo/${idArchivo}`)).status).toBe(200);
  });
  it('un invitado no puede cambiar nada', async () => {
    for (const [ruta, cuerpo] of [
      ['/api/carpetas', { ruta: dir }],
      ['/api/carpetas/quitar', { ruta: dir }],
      ['/api/carpetas/elegir', {}],
      ['/api/catalogo/actualizar', {}],
      ['/api/colocacion', { vaciar: true }],
      ['/api/red', { activa: true }],
      ['/api/jellyfin/conectar', { url: 'http://x' }],
    ] as const)
      expect((await post(ruta, cuerpo, INVITADO)).status, ruta).toBe(403);
    expect((await leerConfig(proyecto)).redLocal).toBe(false);
  });
  it('un invitado no puede leer los archivos privados del proyecto', async () => {
    for (const u of ['/biblioteca.jellyfin.json', '/biblioteca.config.json?raw', '/catalogo/catalogo.json', '/@fs/C:/Users/x/biblioteca.jellyfin.json', '/src/../biblioteca.config.json', '/%62iblioteca.jellyfin.json', '/.git/config', '/.env', '/x%'])
      expect(rutaPrivada(u), u).toBe(true);
    for (const u of ['/', '/src/main.tsx', '/@vite/client', '/node_modules/.vite/deps/three.js?v=1', '/altar/indice.json', '/catalogo-ejemplo.json', '/modelos/robot/robot_gato.glb']) expect(rutaPrivada(u), u).toBe(false);
    expect((await fetch(`${base}/biblioteca.jellyfin.json`, { headers: INVITADO })).status).toBe(403);
    expect(await (await fetch(`${base}/src/main.tsx`, { headers: INVITADO })).text()).toBe('estatico');
  });
  it('/api/yo dice quién eres; solo al dueño le cuenta cómo está la red', async () => {
    expect(await (await fetch(`${base}/api/yo`, { headers: INVITADO })).json()).toEqual({ invitado: true });
    const yo = (await (await fetch(`${base}/api/yo`)).json()) as { invitado: boolean; red: { activa: boolean; escuchando: boolean } };
    expect(yo).toMatchObject({ invitado: false, red: { activa: false, escuchando: false } });
  });
  it('el dueño abre y cierra la red local, y queda apuntado sin perder las carpetas', async () => {
    expect((await post('/api/red', { activa: 'sí' })).status).toBe(400);
    expect(await (await post('/api/red', { activa: true })).json()).toMatchObject({ activa: true });
    const config = await leerConfig(proyecto);
    expect(config.redLocal).toBe(true);
    expect(config.carpetas.length).toBe(1);
    await post('/api/red', { activa: false });
    expect((await leerConfig(proyecto)).redLocal).toBe(false);
  });
});

describe('sala compartida', () => {
  it('limpia los nombres', () => {
    expect(nombreLimpio('  Ana <b>\u0007 ')).toBe('Ana b');
    expect(nombreLimpio('x'.repeat(40)).length).toBe(16);
    expect(nombreLimpio(7)).toBe('');
  });
  it('dos personas se ven, se mueven y juegan la misma partida', async () => {
    const a = await entrar(A);
    const hola = await a.esperar('hola');
    expect(hola.yo).toEqual({ id: A, nombre: 'Anfitrión', invitado: false });
    const b = await entrar(B, INVITADO, 'Marta');
    expect((await b.esperar('hola')).yo).toEqual({ id: B, nombre: 'Marta', invitado: true });
    await a.esperar('jugadores', (d) => d.length === 2 && d.some((j: any) => j.nombre === 'Marta'));

    // Posición: lo que manda uno le llega al otro.
    expect((await post('/api/sala/posicion', { id: B, p: [1, 1.5, -12], giro: 0.5 }, INVITADO)).status).toBe(200);
    expect((await a.esperar('pos', (d) => B in d))[B]).toEqual([1, 1.5, -12, 0.5]);
    expect((await post('/api/sala/posicion', { id: B, p: [1, 'x', 0], giro: 0 }, INVITADO)).status).toBe(400);
    expect((await post('/api/sala/posicion', { id: 'cccccccccccccccc', p: [0, 0, 0], giro: 0 })).status).toBe(403);

    // Ajedrez: mueve el dueño, lo ve la invitada; luego mueve ella.
    expect((await post('/api/sala/ajedrez', { id: A, n: 0, accion: 'jugada', de: sq('e2'), a: sq('e4') })).status).toBe(200);
    expect((await b.esperar('ajedrez')).jugadas).toEqual([{ de: sq('e2'), a: sq('e4') }]);
    expect((await post('/api/sala/ajedrez', { id: B, n: 1, accion: 'jugada', de: sq('e7'), a: sq('e5') }, INVITADO)).status).toBe(200);
    await a.esperar('ajedrez', (d) => d.jugadas.length === 2);
    // Jugada ilegal, y jugada de quien no se ha enterado de que ya se movió.
    const ilegal = await post('/api/sala/ajedrez', { id: A, n: 2, accion: 'jugada', de: sq('a1'), a: sq('a5') });
    expect(ilegal.status).toBe(409);
    expect(((await ilegal.json()) as { jugadas: unknown[] }).jugadas.length).toBe(2);
    expect((await post('/api/sala/ajedrez', { id: A, n: 1, accion: 'jugada', de: sq('d2'), a: sq('d4') })).status).toBe(409);
    expect((await post('/api/sala/ajedrez', { id: A, n: 2, accion: 'jugada', de: sq('e7'), a: sq('e6') })).status).toBe(409);
    // Deshacer y partida nueva.
    expect(((await (await post('/api/sala/ajedrez', { id: B, n: 2, accion: 'deshacer' }, INVITADO)).json()) as { jugadas: unknown[] }).jugadas.length).toBe(1);
    expect(((await (await post('/api/sala/ajedrez', { id: A, n: 1, accion: 'nueva' })).json()) as { jugadas: unknown[] }).jugadas).toEqual([]);

    // Quien entra más tarde recibe la partida como va.
    await post('/api/sala/ajedrez', { id: A, n: 0, accion: 'jugada', de: sq('g1'), a: sq('f3') });
    const c = await entrar('cccccccccccccccc', INVITADO);
    expect((await c.esperar('hola')).ajedrez.jugadas).toEqual([{ de: sq('g1'), a: sq('f3') }]);
    c.salir();

    // Cambio de nombre y salida.
    expect((await post('/api/sala/nombre', { id: B, nombre: 'Marta 2' }, INVITADO)).status).toBe(200);
    await a.esperar('jugadores', (d) => d.some((j: any) => j.nombre === 'Marta 2'));
    b.salir();
    await a.esperar('jugadores', (d) => d.length === 1 && d[0].id === A);
    a.salir();
  });
  it('rechaza identificadores mal escritos y peticiones de otra web', async () => {
    expect((await fetch(`${base}/api/sala/eventos?id=hola`)).status).toBe(400);
    const r = await fetch(`${base}/api/sala/ajedrez`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://otra.web' }, body: '{}' });
    expect(r.status).toBe(403);
  });
});
