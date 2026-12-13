/**
 * Servidor local de la biblioteca (solo en `npm run dev` y `npm run preview`).
 *
 * Lectura:
 * - GET  /api/catalogo         → catalogo/catalogo.json, o { sinCatalogo: true } si no existe.
 * - GET  /api/archivo/:id      → contenido de un archivo del catálogo, buscado por id.
 * - GET  /api/carpetas         → carpetas configuradas.
 * - GET  /api/colocacion       → libros cambiados de estante a mano.
 * - /api/jellyfin…             → conexión con un servidor Jellyfin para el cine (ver jellyfin.ts).
 * - GET  /api/yo               → si quien pregunta es el dueño o un invitado y, para el dueño, cómo está la red local.
 * - /api/sala…                 → quién está en la biblioteca y la partida de ajedrez común (ver sala.ts).
 * - GET  /api/eventos          → avisos en directo (Server-Sent Events): «catalogo» cuando cambian los archivos
 *                                y «video» cuando ha llegado un vídeo nuevo y ya está entero.
 * Cambios (solo desde la propia página, ver `peticionPropia`):
 * - POST /api/carpetas         → { ruta } añade una carpeta y regenera el catálogo.
 * - POST /api/carpetas/quitar  → { ruta } la quita y regenera.
 * - POST /api/carpetas/elegir  → abre el selector de carpetas de Windows y añade la elegida.
 * - POST /api/catalogo/actualizar → vuelve a recorrer las carpetas.
 * - POST /api/red              → { activa } abre o cierra la biblioteca a la red local (reinicia el servidor).
 * - POST /api/colocacion       → { id, hueco, balda } deja un libro en una balda;
 *                                { id, quitar: true } lo devuelve a su sitio; { vaciar: true } los devuelve todos.
 *
 * El servidor vigila las carpetas configuradas: si aparece, cambia o se borra
 * un archivo, rehace el catálogo solo y avisa a las páginas abiertas.
 *
 * Invitados: quien entra desde otro equipo de la red (solo posible con la red local abierta) es un
 * invitado. Puede pasear y usar la sala compartida, pero no ve el catálogo ni los archivos (recibe la
 * biblioteca de ejemplo), no puede cambiar nada, no llega a Jellyfin y no puede leer los archivos
 * privados de la carpeta del proyecto.
 *
 * Los archivos nunca se piden por ruta: solo por un id que esté en el
 * catálogo, y se comprueba que la ruta resultante siga dentro de la carpeta
 * raíz. Las respuestas llevan `nosniff` y, salvo PDF, `Content-Security-Policy:
 * sandbox` para que un HTML o SVG del disco no pueda ejecutar scripts aquí.
 */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, type FSWatcher, promises as fs, watch } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { Connect, Plugin } from 'vite';
import { crearJellyfin, ErrorJellyfin } from './jellyfin.ts';
import { crearSala } from './sala.ts';
import { DESCARGA_A_MEDIAS, EXTENSIONES_VIDEO, guardarConfig, IGNORAR_ARCHIVOS, IGNORAR_CARPETAS, leerConfig, motivoRechazo, regenerarDesdeConfig } from '../scripts/catalogo-lib.mjs';
import type { Catalogo, Elemento } from '../src/catalogo/esquema.ts';
import { validarCatalogo } from '../src/catalogo/esquema.ts';
import { MIME } from '../src/catalogo/tiposArchivo.ts';

interface Indice {
  mtime: number;
  catalogo: Catalogo;
  porId: Map<string, Elemento>;
  raices: Map<string, string>;
}

class ErrorPeticion extends Error {
  constructor(
    readonly codigo: number,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

/** Abre el selector de carpetas nativo de Windows. Devuelve la ruta o null si se cancela. */
function selectorDeCarpetas(): Promise<string | null> {
  if (process.platform !== 'win32') return Promise.reject(new ErrorPeticion(501, 'El selector de carpetas solo está disponible en Windows. Pega la ruta a mano.'));
  // Orden fija, sin datos del navegador. El formulario invisible en primer plano evita que el diálogo quede detrás.
  const orden = [
    'Add-Type -AssemblyName System.Windows.Forms',
    '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
    '$d = New-Object System.Windows.Forms.FolderBrowserDialog',
    "$d.Description = 'Elige una carpeta para la biblioteca'",
    '$d.ShowNewFolderButton = $false',
    '$f = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false; Opacity = 0 }',
    '$f.Show(); $f.Activate()',
    "if ($d.ShowDialog($f) -eq 'OK') { Write-Output $d.SelectedPath }",
    '$f.Close()',
  ].join('; ');
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-STA', '-NonInteractive', '-Command', orden], { timeout: 5 * 60_000, windowsHide: true }, (error, stdout) => {
      if (error) return reject(new ErrorPeticion(500, 'No se pudo abrir el selector de carpetas. Pega la ruta a mano.'));
      resolve(stdout.trim() || null);
    });
  });
}

/** Libros colocados a mano: id del elemento → estantería, balda y orden de llegada. */
type Colocacion = Record<string, { hueco: string; balda: number; orden: number }>;
const ID = /^[0-9a-f]{16}$/;
const HUECO = /^[01]\|(fondo|izquierda|derecha|frente)\|-?\d{1,3}\.\d$/;
const MAX_COLOCADOS = 20_000;

/** Se queda solo con las entradas bien formadas (el archivo se puede haber tocado a mano). */
function colocacionLimpia(dato: unknown): Colocacion {
  const out: Colocacion = {};
  if (typeof dato !== 'object' || dato === null) return out;
  for (const [id, v] of Object.entries(dato as Record<string, unknown>)) {
    const s = v as { hueco?: unknown; balda?: unknown; orden?: unknown } | null;
    if (!ID.test(id) || !s || typeof s.hueco !== 'string' || !HUECO.test(s.hueco)) continue;
    if (!Number.isInteger(s.balda) || (s.balda as number) < 0 || (s.balda as number) > 20 || typeof s.orden !== 'number' || !Number.isFinite(s.orden)) continue;
    out[id] = { hueco: s.hueco, balda: s.balda as number, orden: s.orden };
  }
  return out;
}

/** Lo que cuenta de un catálogo para saber si ha cambiado (la fecha en que se generó no cuenta). */
function huella(catalogo: Catalogo | undefined): string {
  if (!catalogo) return '';
  const h = createHash('sha1');
  for (const f of catalogo.fuentes) h.update(`${f.id}\n`);
  for (const e of catalogo.elementos) h.update(`${e.id}|${e.tamano}|${e.modificado}\n`);
  return h.digest('hex');
}

/** ¿Es un cambio en algo que el catálogo no recoge (archivos ocultos, node_modules…)? */
function cambioIgnorado(archivo: string | null): boolean {
  if (!archivo) return false;
  const partes = archivo.split(/[\\/]/);
  const nombre = partes[partes.length - 1].toLowerCase();
  return partes.some((p) => p.startsWith('.') || IGNORAR_CARPETAS.has(p)) || IGNORAR_ARCHIVOS.has(nombre) || DESCARGA_A_MEDIAS.has(nombre.slice(nombre.lastIndexOf('.') + 1));
}

export interface OpcionesPlugin {
  regenerarAlArrancar?: boolean;
  selector?: () => Promise<string | null>;
  /** Vigilar las carpetas y rehacer el catálogo cuando cambien (por defecto, sí). */
  vigilar?: boolean;
  /** Cuánto esperar tras el último cambio antes de rehacer el catálogo (ms). */
  esperaVigilancia?: number;
  /** Decide si una petición es de un invitado (por defecto, toda la que no viene de este mismo ordenador). */
  esInvitado?: (req: IncomingMessage) => boolean;
}

/** ¿Viene la petición de este mismo ordenador? */
export function esLocal(direccion: string | undefined): boolean {
  return direccion === '127.0.0.1' || direccion === '::1' || direccion === '::ffff:127.0.0.1';
}

/** Archivos de la carpeta del proyecto que un invitado no debe poder pedir (rutas, ids y la sesión de Jellyfin). */
export function rutaPrivada(url: string): boolean {
  let limpia = url;
  try {
    limpia = decodeURIComponent(url);
  } catch {
    return true;
  }
  return /biblioteca\.[^/\\]*json|catalogo[/\\]catalogo|[/\\]\.(git|claude|env)|[/\\]@fs[/\\]|\.\.[/\\]/i.test(`${url} ${limpia}`);
}

/** Direcciones de este ordenador en la red local. */
function direccionesLocales(): string[] {
  const out: string[] = [];
  for (const lista of Object.values(os.networkInterfaces())) for (const d of lista ?? []) if (d.family === 'IPv4' && !d.internal && !d.address.startsWith('169.254.')) out.push(d.address);
  return out;
}

export function pluginArchivos(raizProyecto: string, opciones: OpcionesPlugin = {}): Plugin & { cerrar: () => void } {
  const rutaCatalogo = path.join(raizProyecto, 'catalogo', 'catalogo.json');
  // No se sube a git: guarda ids de archivos privados.
  const rutaColocacion = path.join(raizProyecto, 'biblioteca.colocacion.json');
  const elegir = opciones.selector ?? selectorDeCarpetas;
  let cache: Indice | null = null;
  let ocupado: Promise<unknown> = Promise.resolve();

  async function cargar(): Promise<Indice | null> {
    const st = await fs.stat(rutaCatalogo).catch(() => null);
    if (!st) return null;
    if (cache && cache.mtime === st.mtimeMs) return cache;
    const catalogo = JSON.parse(await fs.readFile(rutaCatalogo, 'utf8')) as Catalogo;
    const errores = validarCatalogo(catalogo);
    if (errores.length) throw new Error(`Catálogo no válido: ${errores.join(' ')}`);
    const raices = new Map<string, string>();
    for (const f of catalogo.fuentes) if (f.tipo === 'carpeta' && f.raiz) raices.set(f.id, path.resolve(f.raiz));
    cache = { mtime: st.mtimeMs, catalogo, porId: new Map(catalogo.elementos.map((e) => [e.id, e])), raices };
    return cache;
  }

  const enviarJson = (res: ServerResponse, codigo: number, dato: unknown) => {
    res.statusCode = codigo;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(dato));
  };

  /**
   * Los cambios solo se aceptan si vienen de la propia página: mismo origen y
   * cuerpo JSON. Otra web abierta en el navegador no puede cumplir las dos
   * cosas sin que el navegador le pida antes un permiso (CORS) que aquí no se da.
   */
  function peticionPropia(req: IncomingMessage): boolean {
    const origen = req.headers.origin;
    if (!origen || !req.headers.host) return false;
    try {
      if (new URL(origen).host !== req.headers.host) return false;
    } catch {
      return false;
    }
    return (req.headers['content-type'] ?? '').startsWith('application/json');
  }

  async function leerCuerpo(req: IncomingMessage): Promise<Record<string, unknown>> {
    const trozos: Buffer[] = [];
    let total = 0;
    for await (const t of req) {
      total += (t as Buffer).length;
      if (total > 10_000) throw new ErrorPeticion(413, 'Petición demasiado grande.');
      trozos.push(t as Buffer);
    }
    try {
      const dato: unknown = JSON.parse(Buffer.concat(trozos).toString('utf8') || '{}');
      if (typeof dato !== 'object' || dato === null) throw new Error();
      return dato as Record<string, unknown>;
    } catch {
      throw new ErrorPeticion(400, 'El cuerpo no es JSON válido.');
    }
  }

  const jellyfin = crearJellyfin(raizProyecto, { enviarJson, leerCuerpo });
  const sala = crearSala({ enviarJson, leerCuerpo });
  const esInvitado = opciones.esInvitado ?? ((req: IncomingMessage) => !esLocal(req.socket.remoteAddress));
  /** Lo rellena el servidor al arrancar: en qué puerto está, si escucha en la red y cómo reiniciarlo. */
  const red: { puerto: number; escuchando: boolean; reiniciar?: () => void } = { puerto: 0, escuchando: false };

  /** Los cambios de configuración van de uno en uno. */
  function enCola<T>(tarea: () => Promise<T>): Promise<T> {
    const r = ocupado.then(tarea, tarea);
    ocupado = r.catch(() => {});
    return r;
  }

  // -------------------------------------------------------------------------
  // Avisos en directo y vigilancia de las carpetas.
  const oyentes = new Set<ServerResponse>();
  /** Conexiones de invitados: se mantienen abiertas pero no reciben avisos de los archivos. */
  const mudos = new Set<ServerResponse>();
  const vigilantes = new Map<string, FSWatcher>();
  let pendiente: ReturnType<typeof setTimeout> | null = null;
  let latido: ReturnType<typeof setInterval> | null = null;

  function avisar(evento: string, dato: unknown) {
    for (const res of oyentes) res.write(`event: ${evento}\ndata: ${JSON.stringify(dato)}\n\n`);
  }

  function eventos(req: IncomingMessage, res: ServerResponse, invitado = false) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write(': conectado\n\n');
    if (invitado) {
      mudos.add(res);
      req.on('close', () => mudos.delete(res));
      return;
    }
    oyentes.add(res);
    // Un comentario de vez en cuando mantiene viva la conexión.
    latido ??= setInterval(() => oyentes.forEach((r) => r.write(': sigo aquí\n\n')), 25_000);
    latido.unref?.();
    req.on('close', () => oyentes.delete(res));
  }

  /**
   * Vídeos nuevos que aún pueden estar escribiéndose (una descarga, una grabación): id → tamaño visto.
   * Se anuncian cuando dos lecturas seguidas dan el mismo tamaño.
   */
  const enEspera = new Map<string, number>();

  /** Alguien ha tocado una carpeta: se espera a que termine y se rehace el catálogo una sola vez. */
  function programarActualizacion() {
    if (pendiente) clearTimeout(pendiente);
    pendiente = setTimeout(() => {
      pendiente = null;
      void enCola(async () => {
        const viejo = (await cargar().catch(() => null))?.catalogo;
        const antes = huella(viejo);
        const habia = new Set(viejo?.elementos.map((e) => e.id));
        const r = await regenerarDesdeConfig(raizProyecto);
        const nuevo = (await cargar().catch(() => null))?.catalogo;
        if (huella(nuevo) !== antes) avisar('catalogo', { archivos: r.archivos });
        // Con un catálogo que ya existía, lo que no estaba es lo que acaba de llegar.
        const listos: { id: string; nombre: string }[] = [];
        for (const e of nuevo?.elementos ?? []) {
          if (!EXTENSIONES_VIDEO.has(e.extension)) continue;
          const visto = enEspera.get(e.id);
          if (visto === undefined) {
            if (viejo && !habia.has(e.id)) enEspera.set(e.id, e.tamano);
          } else if (visto === e.tamano && e.tamano > 0) {
            enEspera.delete(e.id);
            listos.push({ id: e.id, nombre: e.nombre });
          } else enEspera.set(e.id, e.tamano);
        }
        // Los que se han borrado antes de terminar dejan de esperarse.
        const quedan = new Set(nuevo?.elementos.map((e) => e.id));
        for (const id of enEspera.keys()) if (!quedan.has(id)) enEspera.delete(id);
        if (listos.length) avisar('video', { videos: listos.slice(0, 10) });
        if (enEspera.size) programarActualizacion();
      }).catch(() => {});
    }, opciones.esperaVigilancia ?? 1500);
    pendiente.unref?.();
  }

  /** Pone un vigilante en cada carpeta configurada y quita los de las que ya no lo están. */
  async function vigilar() {
    if (opciones.vigilar === false) return;
    const config = await leerConfig(raizProyecto);
    const quiero = new Set(config.carpetas.map((c) => path.resolve(c)));
    for (const [carpeta, v] of vigilantes) {
      if (quiero.has(carpeta)) continue;
      v.close();
      vigilantes.delete(carpeta);
    }
    for (const carpeta of quiero) {
      if (vigilantes.has(carpeta)) continue;
      try {
        const v = watch(carpeta, { recursive: true }, (_tipo, archivo) => {
          if (!cambioIgnorado(archivo)) programarActualizacion();
        });
        // Si la carpeta desaparece o el sistema deja de avisar, se suelta sin tirar el servidor.
        v.on('error', () => {
          v.close();
          vigilantes.delete(carpeta);
        });
        v.unref();
        vigilantes.set(carpeta, v);
      } catch {
        /* carpeta que no se puede vigilar: queda el botón «Actualizar» */
      }
    }
  }

  function cerrar() {
    if (pendiente) clearTimeout(pendiente);
    if (latido) clearInterval(latido);
    pendiente = latido = null;
    for (const v of vigilantes.values()) v.close();
    vigilantes.clear();
    for (const res of [...oyentes, ...mudos]) res.end();
    oyentes.clear();
    mudos.clear();
    sala.cerrar();
  }

  const mismaRuta = (a: string, b: string) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);

  /** Añade una carpeta (o cambia si de ella se quieren solo los vídeos). */
  async function anadirCarpeta(ruta: unknown, soloVideos = false) {
    const motivo = await motivoRechazo(ruta);
    if (motivo) throw new ErrorPeticion(400, motivo);
    const abs = path.resolve((ruta as string).trim());
    const config = await leerConfig(raizProyecto);
    if (!config.carpetas.some((c) => mismaRuta(path.resolve(c), abs))) config.carpetas.push(abs);
    config.soloVideos = config.soloVideos.filter((c) => !mismaRuta(path.resolve(c), abs));
    if (soloVideos) config.soloVideos.push(abs);
    await guardarConfig(raizProyecto, config);
    const r = await regenerarDesdeConfig(raizProyecto);
    await vigilar();
    return r;
  }

  async function leerColocacion(): Promise<Colocacion> {
    try {
      return colocacionLimpia((JSON.parse(await fs.readFile(rutaColocacion, 'utf8')) as { libros?: unknown }).libros);
    } catch {
      return {};
    }
  }

  async function cambiarColocacion(cuerpo: Record<string, unknown>): Promise<Colocacion> {
    let libros = await leerColocacion();
    if (cuerpo.vaciar === true) libros = {};
    else {
      if (typeof cuerpo.id !== 'string' || !ID.test(cuerpo.id)) throw new ErrorPeticion(400, 'Falta el libro.');
      if (cuerpo.quitar === true) delete libros[cuerpo.id];
      else {
        const [nuevo] = Object.values(colocacionLimpia({ [cuerpo.id]: { hueco: cuerpo.hueco, balda: cuerpo.balda, orden: Date.now() } }));
        if (!nuevo) throw new ErrorPeticion(400, 'Ese sitio no vale.');
        if (!(cuerpo.id in libros) && Object.keys(libros).length >= MAX_COLOCADOS) throw new ErrorPeticion(400, 'Demasiados libros colocados a mano.');
        libros[cuerpo.id] = nuevo;
      }
    }
    await fs.writeFile(rutaColocacion, JSON.stringify({ libros }, null, 2) + '\n', 'utf8');
    return libros;
  }

  async function cambios(req: IncomingMessage, res: ServerResponse, ruta: string) {
    if (!peticionPropia(req)) throw new ErrorPeticion(403, 'Petición no permitida.');
    const cuerpo = await leerCuerpo(req);
    switch (ruta) {
      case '/api/red': {
        if (typeof cuerpo.activa !== 'boolean') throw new ErrorPeticion(400, 'Falta decir si se abre o se cierra.');
        const activa = cuerpo.activa;
        await enCola(async () => guardarConfig(raizProyecto, { ...(await leerConfig(raizProyecto)), redLocal: activa }));
        // Escuchar o no en la red se decide al arrancar: hay que reiniciar el servidor.
        if (red.reiniciar && activa !== red.escuchando) setTimeout(red.reiniciar, 300).unref?.();
        return enviarJson(res, 200, { activa, reiniciando: Boolean(red.reiniciar) && activa !== red.escuchando });
      }
      case '/api/colocacion':
        return enviarJson(res, 200, { libros: await enCola(() => cambiarColocacion(cuerpo)) });
      case '/api/carpetas':
        return enviarJson(res, 200, await enCola(() => anadirCarpeta(cuerpo.ruta, cuerpo.soloVideos === true)));
      case '/api/carpetas/quitar':
        return enviarJson(
          res,
          200,
          await enCola(async () => {
            if (typeof cuerpo.ruta !== 'string') throw new ErrorPeticion(400, 'Falta la ruta.');
            const config = await leerConfig(raizProyecto);
            const objetivo = path.resolve(cuerpo.ruta);
            config.carpetas = config.carpetas.filter((c) => !mismaRuta(path.resolve(c), objetivo));
            await guardarConfig(raizProyecto, config);
            const r = await regenerarDesdeConfig(raizProyecto);
            await vigilar();
            return r;
          }),
        );
      case '/api/carpetas/elegir': {
        const elegida = await elegir();
        if (!elegida) return enviarJson(res, 200, { cancelado: true });
        return enviarJson(res, 200, await enCola(() => anadirCarpeta(elegida, cuerpo.soloVideos === true)));
      }
      case '/api/catalogo/actualizar':
        return enviarJson(res, 200, await enCola(() => regenerarDesdeConfig(raizProyecto)));
      default:
        throw new ErrorPeticion(404, 'Ruta desconocida.');
    }
  }

  async function servirArchivo(req: IncomingMessage, res: ServerResponse, id: string, descargar: boolean) {
    const indice = await cargar();
    const elemento = indice?.porId.get(id);
    const raiz = elemento && indice!.raices.get(elemento.fuente);
    if (!elemento || !raiz) return enviarJson(res, 404, { error: 'No está en el catálogo.' });

    const absoluta = path.resolve(raiz, elemento.rutaRelativa);
    const dentro = absoluta === raiz || absoluta.startsWith(raiz + path.sep);
    if (!dentro) return enviarJson(res, 403, { error: 'Ruta fuera de la carpeta catalogada.' });
    const st = await fs.lstat(absoluta).catch(() => null);
    if (!st || !st.isFile()) return enviarJson(res, 404, { error: 'El archivo ya no existe o ha cambiado. Actualiza el catálogo.' });

    const ext = elemento.extension.toLowerCase();
    const tipo = MIME[ext] ?? 'text/plain; charset=utf-8';
    res.setHeader('Content-Type', tipo);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Accept-Ranges', 'bytes');
    if (ext !== 'pdf') res.setHeader('Content-Security-Policy', 'sandbox');
    const nombre = encodeURIComponent(elemento.nombre);
    res.setHeader('Content-Disposition', `${descargar ? 'attachment' : 'inline'}; filename*=UTF-8''${nombre}`);

    const total = st.size;
    const rango = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    if (rango && total > 0 && (rango[1] || rango[2])) {
      let inicio = rango[1] ? Number(rango[1]) : total - Number(rango[2]);
      let fin = rango[1] && rango[2] ? Number(rango[2]) : total - 1;
      inicio = Math.max(0, inicio);
      fin = Math.min(total - 1, fin);
      if (inicio > fin) {
        res.statusCode = 416;
        res.setHeader('Content-Range', `bytes */${total}`);
        return res.end();
      }
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${inicio}-${fin}/${total}`);
      res.setHeader('Content-Length', String(fin - inicio + 1));
      if (req.method === 'HEAD') return res.end();
      return createReadStream(absoluta, { start: inicio, end: fin }).on('error', () => res.destroy()).pipe(res);
    }
    res.statusCode = 200;
    res.setHeader('Content-Length', String(total));
    if (req.method === 'HEAD') return res.end();
    createReadStream(absoluta).on('error', () => res.destroy()).pipe(res);
  }

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const invitado = esInvitado(req);
    if (!url.pathname.startsWith('/api/')) {
      if (invitado && rutaPrivada(req.url ?? '')) return enviarJson(res, 403, { error: 'No disponible para invitados.' });
      return next();
    }
    (async () => {
      if (await sala.manejar(req, res, url, peticionPropia(req), invitado)) return;
      if (url.pathname === '/api/yo' && req.method === 'GET') {
        if (invitado) return enviarJson(res, 200, { invitado: true });
        const config = await leerConfig(raizProyecto);
        return enviarJson(res, 200, { invitado: false, red: { activa: config.redLocal, escuchando: red.escuchando, puerto: red.puerto, direcciones: direccionesLocales(), conmutable: Boolean(red.reiniciar) } });
      }
      if (invitado) {
        // Un invitado solo recibe lo imprescindible para pasear: la biblioteca de ejemplo y ningún cambio.
        if (req.method === 'GET' && url.pathname === '/api/catalogo') return enviarJson(res, 200, { sinCatalogo: true });
        if (req.method === 'GET' && url.pathname === '/api/colocacion') return enviarJson(res, 200, { libros: {} });
        if (req.method === 'GET' && url.pathname === '/api/eventos') return eventos(req, res, true);
        throw new ErrorPeticion(403, 'Los invitados no pueden hacer eso.');
      }
      if (await jellyfin.manejar(req, res, url, peticionPropia(req))) return;
      if (req.method === 'POST') return cambios(req, res, url.pathname);
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new ErrorPeticion(405, 'Método no permitido.');
      if (url.pathname === '/api/catalogo') {
        const indice = await cargar();
        // 200 y no 404: que falte el catálogo es un caso normal y no debe salir como error en la consola.
        if (!indice) return enviarJson(res, 200, { sinCatalogo: true });
        return enviarJson(res, 200, indice.catalogo);
      }
      if (url.pathname === '/api/carpetas') {
        const config = await leerConfig(raizProyecto);
        return enviarJson(res, 200, { carpetas: config.carpetas, soloVideos: config.soloVideos, selector: process.platform === 'win32' });
      }
      if (url.pathname === '/api/colocacion') return enviarJson(res, 200, { libros: await leerColocacion() });
      if (url.pathname === '/api/eventos' && req.method === 'GET') return eventos(req, res);
      const m = /^\/api\/archivo\/([0-9a-f]{16})$/.exec(url.pathname);
      if (m) return servirArchivo(req, res, m[1], url.searchParams.has('descargar'));
      throw new ErrorPeticion(404, 'Ruta desconocida.');
    })().catch((e: unknown) => {
      if (res.headersSent) return res.destroy();
      if (e instanceof ErrorPeticion || e instanceof ErrorJellyfin) return enviarJson(res, e.codigo, { error: e.message });
      enviarJson(res, 500, { error: e instanceof Error ? e.message : String(e) });
    });
  };

  const alArrancar = async (avisar: (m: string) => void) => {
    if (opciones.regenerarAlArrancar === false) return;
    void vigilar();
    try {
      const r = await regenerarDesdeConfig(raizProyecto);
      if (r.carpetas.length) avisar(`Biblioteca: ${r.archivos} archivos de ${r.carpetas.length} carpeta(s).`);
      else avisar('Biblioteca: sin carpetas configuradas (se muestra el catálogo de ejemplo). Elígelas en la portada.');
      r.avisos.forEach((a) => avisar(`Biblioteca, aviso: ${a}`));
    } catch (e) {
      avisar(`Biblioteca: no se pudo actualizar el catálogo (${e instanceof Error ? e.message : String(e)}).`);
    }
  };

  return {
    name: 'biblioteca-archivos-locales',
    configureServer(server) {
      red.puerto = server.config?.server?.port ?? 0;
      red.escuchando = server.config?.server?.host === true;
      if (typeof server.restart === 'function') red.reiniciar = () => void server.restart().catch(() => {});
      server.middlewares.use(middleware);
      server.httpServer?.once('close', cerrar);
      void alArrancar((m) => server.config.logger.info(m));
    },
    configurePreviewServer(server) {
      red.puerto = server.config?.preview?.port ?? 0;
      red.escuchando = server.config?.preview?.host === true;
      server.middlewares.use(middleware);
      server.httpServer?.once('close', cerrar);
      void alArrancar((m) => server.config.logger.info(m));
    },
    cerrar,
  };
}
