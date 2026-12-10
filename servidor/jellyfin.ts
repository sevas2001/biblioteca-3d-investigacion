/**
 * Conexión con un servidor Jellyfin para la sala de cine.
 *
 * Todo pasa por este servidor local: el navegador solo habla con
 * /api/jellyfin/*, y la llave de acceso que da Jellyfin se guarda en
 * `biblioteca.jellyfin.json` (fuera de git) y nunca llega a la página. La
 * contraseña se usa una vez para pedir esa llave y no se guarda ni se escribe
 * en ningún registro.
 *
 * Rutas de Jellyfin usadas, tal como constan en su especificación oficial
 * (https://api.jellyfin.org/openapi/jellyfin-openapi-stable.json, consultada
 * el 2026-12-10):
 *   GET  /System/Info/Public                 → nombre y versión del servidor (sin llave)
 *   POST /Users/AuthenticateByName           → { Username, Pw } → { AccessToken, User }
 *   GET  /Items                              → userId, recursive, includeItemTypes, sortBy, sortOrder, startIndex, limit
 *   GET  /Videos/{itemId}/stream             → static=true: el archivo original, sin convertir
 *   GET  /Videos/{itemId}/stream.{container} → videoCodec, audioCodec: convertido por el servidor
 *   GET  /Items/{itemId}/Images/{imageType}  → carátula (imageType = Primary), maxWidth
 *   POST /Sessions/Logout                    → cierra la sesión
 * La cabecera `Authorization: MediaBrowser Client=…, Device=…, DeviceId=…,
 * Version=…, Token=…` es la que construye el SDK oficial de Jellyfin
 * (jellyfin-sdk-typescript, src/utils/authentication.ts).
 *
 * NO CONSTA en esa especificación una ruta de lista HLS (.m3u8) para vídeo:
 * por eso no se usa hls.js. Si el navegador no sabe leer el archivo original,
 * se pide al servidor la versión convertida a MP4.
 *
 * Nada de esto se ha probado contra un Jellyfin de verdad: las pruebas usan un
 * servidor falso que responde como dice la especificación.
 */
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { Readable } from 'node:stream';

const CLIENTE = { nombre: 'Biblioteca 3D', dispositivo: 'Navegador', version: '1.0.0' };
const PLAZO_MS = 15_000;
const POR_PAGINA = 500;
const MAX_PELICULAS = 5000;
/** Los identificadores de Jellyfin son GUID (con o sin guiones). */
const ID = /^[0-9a-fA-F]{8}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{12}$/;

export interface Sesion {
  url: string;
  token: string;
  usuarioId: string;
  usuario: string;
  servidor: string;
  version: string;
  deviceId: string;
}

export interface Pelicula {
  id: string;
  nombre: string;
  /** Año, o «Serie · T1 E3» en un episodio. */
  detalle: string;
  /** Segundos; 0 si el servidor no lo dice. */
  duracion: number;
  caratula: boolean;
}

export class ErrorJellyfin extends Error {
  constructor(
    readonly codigo: number,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

/** La misma cabecera que construye el SDK oficial. */
export function cabeceraAutorizacion(deviceId: string, token = ''): string {
  const c = encodeURIComponent;
  return [`MediaBrowser Client="${c(CLIENTE.nombre)}"`, `Device="${c(CLIENTE.dispositivo)}"`, `DeviceId="${c(deviceId)}"`, `Version="${c(CLIENTE.version)}"`, `Token="${c(token)}"`].join(', ');
}

/** Deja la dirección del servidor en su forma base: http(s), sin barra final, sin usuario ni parámetros. */
export function normalizarUrl(texto: unknown): string {
  if (typeof texto !== 'string' || !texto.trim()) throw new ErrorJellyfin(400, 'Falta la dirección del servidor.');
  let t = texto.trim();
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) t = `http://${t}`;
  let u: URL;
  try {
    u = new URL(t);
  } catch {
    throw new ErrorJellyfin(400, 'La dirección del servidor no es válida.');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new ErrorJellyfin(400, 'La dirección debe empezar por http:// o https://.');
  if (u.username || u.password) throw new ErrorJellyfin(400, 'No pongas el usuario ni la contraseña dentro de la dirección.');
  return `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
}

/** Duración en segundos. RunTimeTicks va en «ticks» de .NET: 10 millones por segundo. */
const segundos = (ticks: unknown) => (typeof ticks === 'number' && ticks > 0 ? Math.round(ticks / 1e7) : 0);

interface ItemJellyfin {
  Id?: string;
  Name?: string | null;
  Type?: string;
  ProductionYear?: number | null;
  RunTimeTicks?: number | null;
  SeriesName?: string | null;
  ParentIndexNumber?: number | null;
  IndexNumber?: number | null;
  ImageTags?: Record<string, string | null> | null;
}

/** De un elemento de Jellyfin, lo que enseña la cartelera. */
export function aPelicula(it: ItemJellyfin): Pelicula | null {
  if (!it.Id || !ID.test(it.Id)) return null;
  let detalle = it.ProductionYear ? String(it.ProductionYear) : '';
  if (it.Type === 'Episode') {
    const numero = [it.ParentIndexNumber != null ? `T${it.ParentIndexNumber}` : '', it.IndexNumber != null ? `E${it.IndexNumber}` : ''].filter(Boolean).join(' ');
    detalle = [it.SeriesName, numero].filter(Boolean).join(' · ');
  }
  return { id: it.Id, nombre: it.Name || '(sin título)', detalle, duracion: segundos(it.RunTimeTicks), caratula: !!it.ImageTags?.Primary };
}

interface Ayudas {
  enviarJson: (res: ServerResponse, codigo: number, dato: unknown) => void;
  leerCuerpo: (req: IncomingMessage) => Promise<Record<string, unknown>>;
}

export function crearJellyfin(raizProyecto: string, { enviarJson, leerCuerpo }: Ayudas) {
  const ruta = path.join(raizProyecto, 'biblioteca.jellyfin.json');

  async function leerSesion(): Promise<Sesion | null> {
    try {
      const s = JSON.parse(await fs.readFile(ruta, 'utf8')) as Partial<Sesion>;
      if (typeof s.url !== 'string' || typeof s.token !== 'string' || typeof s.usuarioId !== 'string' || typeof s.deviceId !== 'string') return null;
      return { url: normalizarUrl(s.url), token: s.token, usuarioId: s.usuarioId, deviceId: s.deviceId, usuario: String(s.usuario ?? ''), servidor: String(s.servidor ?? ''), version: String(s.version ?? '') };
    } catch {
      return null;
    }
  }

  const publico = (s: Sesion | null) => (s ? { conectado: true, url: s.url, servidor: s.servidor, version: s.version, usuario: s.usuario } : { conectado: false });

  /** Una petición a Jellyfin, con plazo y con los fallos traducidos a algo que se pueda leer. */
  async function pedir(url: string, opciones: RequestInit & { deviceId: string; token?: string; plazo?: boolean }): Promise<Response> {
    const { deviceId, token, plazo = true, ...resto } = opciones;
    let r: Response;
    try {
      r = await fetch(url, { ...resto, headers: { Accept: 'application/json', ...(resto.headers as Record<string, string> | undefined), Authorization: cabeceraAutorizacion(deviceId, token) }, signal: resto.signal ?? (plazo ? AbortSignal.timeout(PLAZO_MS) : undefined) });
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') throw e;
      throw new ErrorJellyfin(502, e instanceof Error && e.name === 'TimeoutError' ? 'El servidor de Jellyfin no responde.' : 'No se pudo llegar al servidor de Jellyfin. Revisa la dirección y que esté encendido.');
    }
    if (r.status === 401) throw new ErrorJellyfin(401, token ? 'Jellyfin ya no acepta la sesión. Vuelve a conectar.' : 'Usuario o contraseña incorrectos.');
    if (r.status === 403) throw new ErrorJellyfin(403, 'Jellyfin no da permiso para esto con ese usuario.');
    return r;
  }

  async function conectar(cuerpo: Record<string, unknown>) {
    const url = normalizarUrl(cuerpo.url);
    const usuario = typeof cuerpo.usuario === 'string' ? cuerpo.usuario.trim() : '';
    const clave = typeof cuerpo.clave === 'string' ? cuerpo.clave : '';
    if (!usuario) throw new ErrorJellyfin(400, 'Falta el usuario.');
    const anterior = await leerSesion();
    const deviceId = anterior?.deviceId ?? randomUUID();

    const info = await pedir(`${url}/System/Info/Public`, { deviceId });
    const datos = info.ok ? ((await info.json().catch(() => null)) as { ServerName?: string; Version?: string; ProductName?: string } | null) : null;
    if (!datos || (typeof datos.Version !== 'string' && typeof datos.ServerName !== 'string')) throw new ErrorJellyfin(502, 'En esa dirección no responde un servidor Jellyfin.');

    const r = await pedir(`${url}/Users/AuthenticateByName`, { method: 'POST', deviceId, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ Username: usuario, Pw: clave }) });
    if (!r.ok) throw new ErrorJellyfin(502, `Jellyfin rechazó la conexión (código ${r.status}).`);
    const a = (await r.json().catch(() => null)) as { AccessToken?: string; User?: { Id?: string; Name?: string } } | null;
    if (!a?.AccessToken || !a.User?.Id) throw new ErrorJellyfin(502, 'Jellyfin respondió sin llave de acceso.');

    const sesion: Sesion = { url, token: a.AccessToken, usuarioId: a.User.Id, usuario: a.User.Name ?? usuario, servidor: datos.ServerName ?? '', version: datos.Version ?? '', deviceId };
    await fs.writeFile(ruta, JSON.stringify(sesion, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
    return publico(sesion);
  }

  async function desconectar() {
    const s = await leerSesion();
    // Avisar al servidor es una cortesía: si falla, la llave se borra de aquí igualmente.
    if (s) await pedir(`${s.url}/Sessions/Logout`, { method: 'POST', deviceId: s.deviceId, token: s.token }).catch(() => {});
    await fs.rm(ruta, { force: true });
    return publico(null);
  }

  async function conSesion(): Promise<Sesion> {
    const s = await leerSesion();
    if (!s) throw new ErrorJellyfin(409, 'No hay ningún servidor Jellyfin conectado.');
    return s;
  }

  async function peliculas(): Promise<{ peliculas: Pelicula[]; total: number }> {
    const s = await conSesion();
    const out: Pelicula[] = [];
    let total = 0;
    for (let inicio = 0; inicio < MAX_PELICULAS; inicio += POR_PAGINA) {
      const q = new URLSearchParams({ userId: s.usuarioId, recursive: 'true', includeItemTypes: 'Movie,Episode,Video', sortBy: 'SortName', sortOrder: 'Ascending', startIndex: String(inicio), limit: String(POR_PAGINA) });
      const r = await pedir(`${s.url}/Items?${q}`, { deviceId: s.deviceId, token: s.token });
      if (!r.ok) throw new ErrorJellyfin(502, `Jellyfin no devolvió la lista (código ${r.status}).`);
      const j = (await r.json().catch(() => null)) as { Items?: ItemJellyfin[]; TotalRecordCount?: number } | null;
      const items = Array.isArray(j?.Items) ? j.Items : [];
      total = typeof j?.TotalRecordCount === 'number' ? j.TotalRecordCount : inicio + items.length;
      for (const it of items) {
        const p = aPelicula(it);
        if (p) out.push(p);
      }
      if (items.length < POR_PAGINA || inicio + items.length >= total) break;
    }
    return { peliculas: out, total };
  }

  /** Pasa a la página un vídeo o una imagen de Jellyfin, con sus cabeceras de tamaño y de trozo. */
  async function pasar(req: IncomingMessage, res: ServerResponse, url: string, s: Sesion, tipoEsperado: RegExp) {
    const corte = new AbortController();
    res.on('close', () => corte.abort());
    const cabeceras: Record<string, string> = { Accept: '*/*' };
    if (req.headers.range) cabeceras.Range = req.headers.range;
    let r: Response;
    try {
      r = await pedir(url, { method: req.method === 'HEAD' ? 'HEAD' : 'GET', deviceId: s.deviceId, token: s.token, headers: cabeceras, signal: corte.signal, plazo: false });
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return;
      throw e;
    }
    if (r.status >= 400) {
      await r.body?.cancel().catch(() => {});
      throw new ErrorJellyfin(r.status === 404 ? 404 : r.status === 416 ? 416 : 502, r.status === 404 ? 'Jellyfin ya no tiene ese elemento.' : `Jellyfin respondió con el código ${r.status}.`);
    }
    const tipo = r.headers.get('content-type') ?? '';
    if (!tipoEsperado.test(tipo)) {
      await r.body?.cancel().catch(() => {});
      throw new ErrorJellyfin(502, 'Jellyfin devolvió algo que no es lo que se pidió.');
    }
    res.statusCode = r.status;
    res.setHeader('Content-Type', tipo);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    for (const c of ['content-length', 'content-range', 'accept-ranges']) {
      const v = r.headers.get(c);
      if (v) res.setHeader(c, v);
    }
    if (!r.body || req.method === 'HEAD') return void res.end();
    Readable.fromWeb(r.body as Parameters<typeof Readable.fromWeb>[0])
      .on('error', () => res.destroy())
      .pipe(res);
  }

  return {
    /** Atiende una ruta /api/jellyfin… Devuelve false si la ruta no es suya. */
    async manejar(req: IncomingMessage, res: ServerResponse, url: URL, propia: boolean): Promise<boolean> {
      const p = url.pathname;
      if (p !== '/api/jellyfin' && !p.startsWith('/api/jellyfin/')) return false;
      // Solo la propia página puede pedir aquí (las peticiones de otras webs llevan otra marca de origen).
      const sitio = req.headers['sec-fetch-site'];
      if (typeof sitio === 'string' && sitio !== 'same-origin' && sitio !== 'none') throw new ErrorJellyfin(403, 'Petición no permitida.');
      if (req.method === 'POST') {
        if (!propia) throw new ErrorJellyfin(403, 'Petición no permitida.');
        const cuerpo = await leerCuerpo(req);
        if (p === '/api/jellyfin/conectar') return enviarJson(res, 200, await conectar(cuerpo)), true;
        if (p === '/api/jellyfin/desconectar') return enviarJson(res, 200, await desconectar()), true;
        throw new ErrorJellyfin(404, 'Ruta desconocida.');
      }
      if (p === '/api/jellyfin') return enviarJson(res, 200, publico(await leerSesion())), true;
      if (p === '/api/jellyfin/peliculas') return enviarJson(res, 200, await peliculas()), true;
      const m = /^\/api\/jellyfin\/(video|imagen)\/([^/]+)$/.exec(p);
      if (!m || !ID.test(m[2])) throw new ErrorJellyfin(404, 'Ruta desconocida.');
      const s = await conSesion();
      const id = encodeURIComponent(m[2]);
      if (m[1] === 'imagen') await pasar(req, res, `${s.url}/Items/${id}/Images/Primary?maxWidth=240`, s, /^image\//i);
      else if (url.searchParams.has('convertir')) await pasar(req, res, `${s.url}/Videos/${id}/stream.mp4?${new URLSearchParams({ videoCodec: 'h264', audioCodec: 'aac', deviceId: s.deviceId })}`, s, /^video\//i);
      else await pasar(req, res, `${s.url}/Videos/${id}/stream?static=true`, s, /^(video|audio)\/|^application\/octet-stream/i);
      return true;
    },
  };
}
