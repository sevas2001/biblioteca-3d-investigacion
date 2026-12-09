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
 * @param {{ maximo?: number, ocultos?: boolean, avisar?: (m: string) => void }} [opciones]
 */
export async function construirCatalogo(raices, opciones = {}) {
  const maximo = opciones.maximo ?? 5000;
  const ocultos = opciones.ocultos ?? false;
  const avisar = opciones.avisar ?? (() => {});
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
          extension: extensionDe(ent.name),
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
