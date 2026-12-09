/**
 * Servidor local de la biblioteca (solo en `npm run dev` y `npm run preview`).
 *
 * - GET /api/catalogo      → devuelve catalogo/catalogo.json (404 si no existe).
 * - GET /api/archivo/:id   → contenido de un archivo del catálogo, buscado por id.
 *
 * Nunca acepta rutas del navegador: solo ids que estén en el catálogo, y
 * comprueba que la ruta resultante siga dentro de la carpeta raíz. Las
 * respuestas llevan `nosniff` y, salvo PDF, `Content-Security-Policy: sandbox`
 * para que un HTML o SVG del disco no pueda ejecutar scripts en este origen.
 */
import { createReadStream, promises as fs } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Connect, Plugin } from 'vite';
import type { Catalogo, Elemento } from '../src/catalogo/esquema.ts';
import { validarCatalogo } from '../src/catalogo/esquema.ts';
import { MIME } from '../src/catalogo/tiposArchivo.ts';

interface Indice {
  mtime: number;
  catalogo: Catalogo;
  porId: Map<string, Elemento>;
  raices: Map<string, string>;
}

export function pluginArchivos(rutaCatalogo: string): Plugin {
  let cache: Indice | null = null;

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

  async function servirArchivo(req: IncomingMessage, res: ServerResponse, id: string, descargar: boolean) {
    const indice = await cargar();
    const elemento = indice?.porId.get(id);
    const raiz = elemento && indice!.raices.get(elemento.fuente);
    if (!elemento || !raiz) return enviarJson(res, 404, { error: 'No está en el catálogo.' });

    const absoluta = path.resolve(raiz, elemento.rutaRelativa);
    const dentro = absoluta === raiz || absoluta.startsWith(raiz + path.sep);
    if (!dentro) return enviarJson(res, 403, { error: 'Ruta fuera de la carpeta catalogada.' });
    const st = await fs.lstat(absoluta).catch(() => null);
    if (!st || !st.isFile()) return enviarJson(res, 404, { error: 'El archivo ya no existe o ha cambiado.' });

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
    if (rango && total > 0) {
      let inicio = rango[1] ? Number(rango[1]) : total - Number(rango[2]);
      let fin = rango[1] && rango[2] ? Number(rango[2]) : total - 1;
      if (!rango[1]) fin = total - 1;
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
    if (!url.pathname.startsWith('/api/')) return next();
    if (req.method !== 'GET' && req.method !== 'HEAD') return enviarJson(res, 405, { error: 'Método no permitido.' });
    (async () => {
      if (url.pathname === '/api/catalogo') {
        const indice = await cargar();
        // 200 y no 404: que falte el catálogo es un caso normal y no debe salir como error en la consola.
        if (!indice) return enviarJson(res, 200, { sinCatalogo: true });
        return enviarJson(res, 200, indice.catalogo);
      }
      const m = /^\/api\/archivo\/([0-9a-f]{16})$/.exec(url.pathname);
      if (m) return servirArchivo(req, res, m[1], url.searchParams.has('descargar'));
      return enviarJson(res, 404, { error: 'Ruta desconocida.' });
    })().catch((e: unknown) => {
      if (!res.headersSent) enviarJson(res, 500, { error: e instanceof Error ? e.message : String(e) });
      else res.destroy();
    });
  };

  return {
    name: 'biblioteca-archivos-locales',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
