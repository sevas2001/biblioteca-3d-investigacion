/**
 * La conexión con Jellyfin, contra un servidor FALSO que responde como dice
 * la especificación oficial. Comprueba este código, no a Jellyfin: con un
 * servidor de verdad no se ha probado.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aPelicula, cabeceraAutorizacion, normalizarUrl } from './jellyfin';
import { pluginArchivos } from './pluginArchivos';

const TOKEN = 'llave-de-prueba-123';
const USUARIO = '11111111-2222-3333-4444-555555555555';
const PELI = 'aaaaaaaabbbbccccddddeeeeeeeeeeee';
const VIDEO = Buffer.from('0123456789abcdefghij');
const pedidas: { ruta: string; autorizacion: string; rango?: string }[] = [];

let dir: string;
let falso: http.Server;
let local: http.Server;
let urlFalso: string;
let base: string;
let cerrar = () => {};

const escuchar = (s: http.Server) => new Promise<string>((ok) => s.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${(s.address() as AddressInfo).port}`)));
const cuerpoDe = async (req: http.IncomingMessage) => {
  let t = '';
  for await (const c of req) t += c;
  return t;
};

beforeAll(async () => {
  falso = http.createServer(async (req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    const autorizacion = req.headers.authorization ?? '';
    pedidas.push({ ruta: `${req.method} ${u.pathname}${u.search}`, autorizacion, rango: req.headers.range });
    const json = (codigo: number, dato: unknown) => {
      res.writeHead(codigo, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(dato));
    };
    const conLlave = autorizacion.includes(`Token="${TOKEN}"`);
    if (u.pathname === '/System/Info/Public') return json(200, { ServerName: 'Casa de Prueba', Version: '0.0.0-falso', ProductName: 'Jellyfin Server', Id: 'x' });
    if (u.pathname === '/Users/AuthenticateByName' && req.method === 'POST') {
      const c = JSON.parse(await cuerpoDe(req)) as { Username?: string; Pw?: string };
      if (!/^MediaBrowser Client="[^"]+", Device="[^"]+", DeviceId="[^"]+", Version="[^"]+", Token=""$/.test(autorizacion)) return json(400, {});
      if (c.Username !== 'ana' || c.Pw !== 'correcta') return json(401, {});
      return json(200, { AccessToken: TOKEN, User: { Id: USUARIO, Name: 'Ana' }, ServerId: 'x' });
    }
    if (!conLlave) return json(401, {});
    if (u.pathname === '/Items') {
      const inicio = Number(u.searchParams.get('startIndex'));
      // 501 elementos: obliga a pedir dos páginas.
      const todos = Array.from({ length: 501 }, (_, i) => ({ Id: i === 0 ? PELI : `${String(i).padStart(8, '0')}bbbbccccddddeeeeeeeeeeee`, Name: `Película ${i}`, Type: 'Movie', ProductionYear: 1990 + (i % 30), RunTimeTicks: 72_000_000_000, ImageTags: i === 0 ? { Primary: 'abc' } : {} }));
      return json(200, { Items: todos.slice(inicio, inicio + Number(u.searchParams.get('limit'))), TotalRecordCount: todos.length, StartIndex: inicio });
    }
    if (u.pathname === `/Videos/${PELI}/stream` || u.pathname === `/Videos/${PELI}/stream.mp4`) {
      const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
      if (r) {
        const a = Number(r[1]);
        const b = r[2] ? Number(r[2]) : VIDEO.length - 1;
        res.writeHead(206, { 'Content-Type': 'video/mp4', 'Content-Range': `bytes ${a}-${b}/${VIDEO.length}`, 'Content-Length': b - a + 1, 'Accept-Ranges': 'bytes' });
        return res.end(VIDEO.subarray(a, b + 1));
      }
      res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': VIDEO.length, 'Accept-Ranges': 'bytes' });
      return res.end(VIDEO);
    }
    if (u.pathname === `/Items/${PELI}/Images/Primary`) {
      res.writeHead(200, { 'Content-Type': 'image/jpeg' });
      return res.end(Buffer.from([0xff, 0xd8, 0xff]));
    }
    if (u.pathname === '/Sessions/Logout') return res.writeHead(204).end();
    json(404, {});
  });
  urlFalso = await escuchar(falso);

  dir = mkdtempSync(path.join(os.tmpdir(), 'biblioteca-jellyfin-'));
  mkdirSync(path.join(dir, 'catalogo'), { recursive: true });
  const plugin = pluginArchivos(dir, { regenerarAlArrancar: false, vigilar: false });
  cerrar = plugin.cerrar;
  const pila: ((req: http.IncomingMessage, res: http.ServerResponse, next: () => void) => void)[] = [];
  (plugin.configureServer as (s: unknown) => void)({ middlewares: { use: (f: (typeof pila)[number]) => pila.push(f) }, config: { logger: { info() {} } } });
  local = http.createServer((req, res) => pila[0](req, res, () => res.writeHead(404).end()));
  base = await escuchar(local);
});

afterAll(() => {
  cerrar();
  for (const s of [falso, local]) {
    s?.closeAllConnections?.();
    s?.close();
  }
  rmSync(dir, { recursive: true, force: true });
});

const post = (ruta: string, cuerpo: unknown, cabeceras: Record<string, string> = { 'Content-Type': 'application/json', Origin: base }) => fetch(`${base}${ruta}`, { method: 'POST', headers: cabeceras, body: JSON.stringify(cuerpo) });
const sesionEnDisco = () => path.join(dir, 'biblioteca.jellyfin.json');

describe('piezas sueltas', () => {
  it('la cabecera de autorización tiene la forma del SDK oficial', () => {
    expect(cabeceraAutorizacion('mi id', 'abc')).toBe('MediaBrowser Client="Biblioteca%203D", Device="Navegador", DeviceId="mi%20id", Version="1.0.0", Token="abc"');
  });
  it('la dirección se limpia y se rechaza si no vale', () => {
    expect(normalizarUrl(' 192.168.1.20:8096/ ')).toBe('http://192.168.1.20:8096');
    expect(normalizarUrl('https://cine.ejemplo.test/jellyfin//')).toBe('https://cine.ejemplo.test/jellyfin');
    for (const mala of ['', 'ftp://x', 'http://usuario:clave@x', 'http://', 42]) expect(() => normalizarUrl(mala)).toThrow();
  });
  it('un elemento de Jellyfin se convierte en una línea de cartelera', () => {
    expect(aPelicula({ Id: PELI, Name: 'Metrópolis', Type: 'Movie', ProductionYear: 1927, RunTimeTicks: 91_800_000_000, ImageTags: { Primary: 'x' } })).toEqual({ id: PELI, nombre: 'Metrópolis', detalle: '1927', duracion: 9180, caratula: true });
    expect(aPelicula({ Id: PELI, Name: 'Piloto', Type: 'Episode', SeriesName: 'La serie', ParentIndexNumber: 1, IndexNumber: 3 })).toMatchObject({ detalle: 'La serie · T1 E3', duracion: 0, caratula: false });
    expect(aPelicula({ Id: '../../etc', Name: 'x' })).toBeNull();
  });
});

describe('conexión con Jellyfin (servidor falso)', () => {
  it('sin conectar no hay nada que listar ni que ver', async () => {
    expect(await (await fetch(`${base}/api/jellyfin`)).json()).toEqual({ conectado: false });
    expect((await fetch(`${base}/api/jellyfin/peliculas`)).status).toBe(409);
    expect((await fetch(`${base}/api/jellyfin/video/${PELI}`)).status).toBe(409);
  });
  it('rechaza una contraseña mala, una dirección que no es Jellyfin y las peticiones de otra web', async () => {
    const mala = await post('/api/jellyfin/conectar', { url: urlFalso, usuario: 'ana', clave: 'otra' });
    expect(mala.status).toBe(401);
    expect(((await mala.json()) as { error: string }).error).toContain('incorrectos');
    expect((await post('/api/jellyfin/conectar', { url: base, usuario: 'ana', clave: 'correcta' })).status).toBe(502);
    expect((await post('/api/jellyfin/conectar', { url: urlFalso, usuario: '', clave: 'x' })).status).toBe(400);
    expect((await post('/api/jellyfin/conectar', { url: urlFalso, usuario: 'ana', clave: 'correcta' }, { 'Content-Type': 'application/json', Origin: 'http://otra.web' })).status).toBe(403);
    expect((await fetch(`${base}/api/jellyfin/peliculas`, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(403);
    expect(existsSync(sesionEnDisco())).toBe(false);
  });
  it('conecta, guarda la llave solo en el servidor local y no la enseña a la página', async () => {
    const r = await post('/api/jellyfin/conectar', { url: `${urlFalso}/`, usuario: 'ana', clave: 'correcta' });
    expect(r.status).toBe(200);
    const estado = await r.json();
    expect(estado).toEqual({ conectado: true, url: urlFalso, servidor: 'Casa de Prueba', version: '0.0.0-falso', usuario: 'Ana' });
    expect(JSON.stringify(estado)).not.toContain(TOKEN);
    expect(await (await fetch(`${base}/api/jellyfin`)).json()).toEqual(estado);
    const guardado = readFileSync(sesionEnDisco(), 'utf8');
    expect(guardado).toContain(TOKEN);
    // La contraseña no se guarda.
    expect(guardado).not.toContain('correcta');
  });
  it('lista las películas pidiendo todas las páginas, con la llave en la cabecera', async () => {
    pedidas.length = 0;
    const j = (await (await fetch(`${base}/api/jellyfin/peliculas`)).json()) as { peliculas: { id: string; nombre: string; detalle: string; duracion: number; caratula: boolean }[]; total: number };
    expect(j.total).toBe(501);
    expect(j.peliculas.length).toBe(501);
    expect(j.peliculas[0]).toEqual({ id: PELI, nombre: 'Película 0', detalle: '1990', duracion: 7200, caratula: true });
    expect(pedidas.length).toBe(2);
    expect(pedidas[0].ruta).toContain(`GET /Items?userId=${USUARIO}&recursive=true&includeItemTypes=Movie%2CEpisode%2CVideo`);
    expect(pedidas[1].ruta).toContain('startIndex=500');
    expect(pedidas.every((p) => p.autorizacion.includes(`Token="${TOKEN}"`))).toBe(true);
  });
  it('pasa el vídeo original, entero y a trozos', async () => {
    pedidas.length = 0;
    const entero = await fetch(`${base}/api/jellyfin/video/${PELI}`);
    expect(entero.status).toBe(200);
    expect(entero.headers.get('content-type')).toBe('video/mp4');
    expect(await entero.text()).toBe(VIDEO.toString());
    expect(pedidas[0].ruta).toBe(`GET /Videos/${PELI}/stream?static=true`);
    const trozo = await fetch(`${base}/api/jellyfin/video/${PELI}`, { headers: { Range: 'bytes=5-9' } });
    expect(trozo.status).toBe(206);
    expect(trozo.headers.get('content-range')).toBe(`bytes 5-9/${VIDEO.length}`);
    expect(await trozo.text()).toBe('56789');
    expect(pedidas[1].rango).toBe('bytes=5-9');
  });
  it('pide la versión convertida cuando hace falta, y la carátula', async () => {
    pedidas.length = 0;
    expect((await fetch(`${base}/api/jellyfin/video/${PELI}?convertir=1`)).status).toBe(200);
    expect(pedidas[0].ruta).toMatch(new RegExp(`^GET /Videos/${PELI}/stream\\.mp4\\?videoCodec=h264&audioCodec=aac&deviceId=`));
    const img = await fetch(`${base}/api/jellyfin/imagen/${PELI}`);
    expect(img.headers.get('content-type')).toBe('image/jpeg');
    expect(pedidas[1].ruta).toBe(`GET /Items/${PELI}/Images/Primary?maxWidth=240`);
  });
  it('no deja pedir cualquier ruta del servidor a través del identificador', async () => {
    for (const id of ['..%2F..%2FSystem%2FInfo', 'abc', `${PELI}%3Fx=1`]) expect((await fetch(`${base}/api/jellyfin/video/${id}`)).status).toBe(404);
    expect((await fetch(`${base}/api/jellyfin/video/ffffffffbbbbccccddddeeeeeeeeeeee`)).status).toBe(404);
  });
  it('desconectar avisa al servidor y borra la llave', async () => {
    pedidas.length = 0;
    expect(await (await post('/api/jellyfin/desconectar', {})).json()).toEqual({ conectado: false });
    expect(pedidas[0].ruta).toBe('POST /Sessions/Logout');
    expect(existsSync(sesionEnDisco())).toBe(false);
    expect((await fetch(`${base}/api/jellyfin/peliculas`)).status).toBe(409);
  });
});
