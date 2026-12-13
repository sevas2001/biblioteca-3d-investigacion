// Recorre carpetas del ordenador y construye el catálogo JSON (versión 1).
// Solo lee metadatos (nombre, tamaño, fechas); no abre el contenido de los archivos.
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export const VERSION_CATALOGO = 1;

/** Carpetas que no se recorren por defecto. */
export const IGNORAR_CARPETAS = new Set(['node_modules', '.git', '.svn', '.hg', '__pycache__', '.venv', 'venv', '$RECYCLE.BIN', 'System Volume Information']);
/** Archivos que no se catalogan por defecto. */
export const IGNORAR_ARCHIVOS = new Set(['desktop.ini', 'thumbs.db', '.ds_store']);

/** Extensiones que la sala de cine puede intentar proyectar (las mismas que tiposArchivo.ts marca como vídeo con vista previa). */
export const EXTENSIONES_VIDEO = new Set(['mp4', 'webm', 'mov', 'mkv']);
/** Extensiones que usan los navegadores mientras una descarga no ha terminado. */
export const DESCARGA_A_MEDIAS = new Set(['crdownload', 'part', 'partial', 'download', 'opdownload']);

const hash = (texto, largo) => createHash('sha1').update(texto).digest('hex').slice(0, largo);

/** Normaliza una ruta absoluta para que el id no dependa de mayúsculas en Windows. */
function claveRaiz(raiz) {
  const r = path.resolve(raiz);
  return process.platform === 'win32' ? r.toLowerCase() : r;
}

export function idFuente(raiz) {
  return hash(claveRaiz(raiz), 8);
}

export function idElemento(fuente, rutaRelativa) {
  return hash(`${fuente}:${rutaRelativa}`, 16);
}

export function extensionDe(nombre) {
  const i = nombre.lastIndexOf('.');
  if (i <= 0 || i === nombre.length - 1) return '';
  return nombre.slice(i + 1).toLowerCase();
}

/**
 * @param {string[]} raices Carpetas a recorrer.
 * @param {{ maximo?: number, ocultos?: boolean, soloVideos?: string[], avisar?: (m: string) => void }} [opciones]
 *   `soloVideos`: carpetas (de entre las raíces) de las que solo se catalogan los vídeos.
 */
export async function construirCatalogo(raices, opciones = {}) {
  const maximo = opciones.maximo ?? 5000;
  const ocultos = opciones.ocultos ?? false;
  const avisar = opciones.avisar ?? (() => {});
  const soloVideos = new Set((opciones.soloVideos ?? []).map(claveRaiz));
  const fuentes = [];
  const elementos = [];
  let recortado = false;

  for (const raizEntrada of raices) {
    const raiz = path.resolve(raizEntrada);
    const st = await fs.stat(raiz).catch(() => null);
    if (!st || !st.isDirectory()) {
      avisar(`No es una carpeta, se omite: ${raiz}`);
      continue;
    }
    const fuente = { id: idFuente(raiz), tipo: 'carpeta', nombre: path.basename(raiz) || raiz, raiz };
    const videos = soloVideos.has(claveRaiz(raiz));
    if (fuentes.some((f) => f.id === fuente.id)) continue;
    fuentes.push(fuente);

    // Recorrido en anchura y en orden alfabético para que el resultado sea estable.
    const pendientes = [''];
    while (pendientes.length) {
      const relCarpeta = pendientes.shift();
      let entradas;
      try {
        entradas = await fs.readdir(path.join(raiz, relCarpeta), { withFileTypes: true });
      } catch (e) {
        avisar(`No se pudo leer ${path.join(raiz, relCarpeta)}: ${e.code ?? e.message}`);
        continue;
      }
      entradas.sort((a, b) => a.name.localeCompare(b.name, 'es'));
      for (const ent of entradas) {
        const oculto = ent.name.startsWith('.');
        if (oculto && !ocultos) continue;
        const rel = relCarpeta ? `${relCarpeta}/${ent.name}` : ent.name;
        // No se siguen enlaces simbólicos ni uniones: evita bucles y salir de la raíz.
        if (ent.isSymbolicLink()) continue;
        if (ent.isDirectory()) {
          if (!IGNORAR_CARPETAS.has(ent.name)) pendientes.push(rel);
          continue;
        }
        if (!ent.isFile()) continue;
        if (IGNORAR_ARCHIVOS.has(ent.name.toLowerCase())) continue;
        const extension = extensionDe(ent.name);
        // Una descarga sin terminar no es todavía un archivo que se pueda abrir.
        if (DESCARGA_A_MEDIAS.has(extension)) continue;
        if (videos && !EXTENSIONES_VIDEO.has(extension)) continue;
        if (elementos.length >= maximo) {
          recortado = true;
          break;
        }
        let info;
        try {
          info = await fs.stat(path.join(raiz, rel));
        } catch {
          continue;
        }
        const elemento = {
          id: idElemento(fuente.id, rel),
          fuente: fuente.id,
          tipo: 'archivo',
          nombre: ent.name,
          extension,
          rutaRelativa: rel,
          carpeta: relCarpeta,
          tamano: info.size,
          modificado: info.mtime.toISOString(),
        };
        if (info.birthtimeMs > 0) elemento.creado = info.birthtime.toISOString();
        elementos.push(elemento);
      }
      if (recortado) break;
    }
    if (recortado) break;
  }
  if (recortado) avisar(`Se alcanzó el máximo de ${maximo} archivos; el resto no entra en el catálogo (usa --max para cambiarlo).`);
  return { version: VERSION_CATALOGO, generado: new Date().toISOString(), fuentes, elementos };
}

// ---------------------------------------------------------------------------
// Configuración local: qué carpetas forman la biblioteca.
// Vive en biblioteca.config.json (no se sube a git: contiene rutas privadas).
// ---------------------------------------------------------------------------

export const NOMBRE_CONFIG = 'biblioteca.config.json';

export async function leerConfig(raizProyecto) {
  try {
    const dato = JSON.parse(await fs.readFile(path.join(raizProyecto, NOMBRE_CONFIG), 'utf8'));
    const carpetas = Array.isArray(dato.carpetas) ? dato.carpetas.filter((c) => typeof c === 'string' && c.trim()) : [];
    const soloVideos = Array.isArray(dato.soloVideos) ? dato.soloVideos.filter((c) => typeof c === 'string' && c.trim()) : [];
    return { carpetas, soloVideos, maximo: Number.isFinite(dato.maximo) && dato.maximo > 0 ? dato.maximo : 5000, redLocal: dato.redLocal === true };
  } catch {
    return { carpetas: [], soloVideos: [], maximo: 5000, redLocal: false };
  }
}

export async function guardarConfig(raizProyecto, config) {
  const carpetas = [...new Set(config.carpetas.map((c) => path.resolve(c)))];
  const claves = new Set(carpetas.map(claveRaiz));
  // Solo cuentan como «solo vídeos» las carpetas que siguen en la biblioteca.
  const soloVideos = [...new Set((config.soloVideos ?? []).map((c) => path.resolve(c)))].filter((c) => claves.has(claveRaiz(c)));
  const limpio = { carpetas, soloVideos, maximo: config.maximo ?? 5000, redLocal: config.redLocal === true };
  await fs.writeFile(path.join(raizProyecto, NOMBRE_CONFIG), JSON.stringify(limpio, null, 2) + '\n', 'utf8');
  return limpio;
}

/** Devuelve un motivo si la ruta no vale como carpeta de la biblioteca, o null si vale. */
export async function motivoRechazo(ruta) {
  if (typeof ruta !== 'string' || !ruta.trim()) return 'Falta la ruta.';
  if (!path.isAbsolute(ruta.trim())) return 'La ruta debe ser completa (por ejemplo C:\\Users\\tu-nombre\\Documents\\Apuntes).';
  const abs = path.resolve(ruta.trim());
  if (path.parse(abs).root === abs) return 'No se puede añadir un disco entero; elige una carpeta concreta.';
  const st = await fs.stat(abs).catch(() => null);
  if (!st) return 'Esa carpeta no existe.';
  if (!st.isDirectory()) return 'Eso es un archivo, no una carpeta.';
  return null;
}

/**
 * Regenera catalogo/catalogo.json a partir de la configuración.
 * Sin carpetas configuradas borra el catálogo (la biblioteca vuelve al de ejemplo).
 */
export async function regenerarDesdeConfig(raizProyecto, avisar = () => {}) {
  const config = await leerConfig(raizProyecto);
  const salida = path.join(raizProyecto, 'catalogo', 'catalogo.json');
  if (!config.carpetas.length) {
    await fs.rm(salida, { force: true });
    return { carpetas: [], archivos: 0, avisos: [] };
  }
  const avisos = [];
  const catalogo = await construirCatalogo(config.carpetas, { maximo: config.maximo, soloVideos: config.soloVideos, avisar: (m) => (avisos.push(m), avisar(m)) });
  await fs.mkdir(path.dirname(salida), { recursive: true });
  await fs.writeFile(salida, JSON.stringify(catalogo), 'utf8');
  return { carpetas: config.carpetas, archivos: catalogo.elementos.length, avisos };
}
