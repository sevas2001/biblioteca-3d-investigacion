/**
 * Esquema del catálogo común entre las fuentes de datos y la escena.
 *
 * Hoy solo hay fuentes de tipo "carpeta" (archivos del ordenador). El tipo
 * "jellyfin" queda reservado para la sala de cine: sus campos concretos se
 * decidirán cuando haya un servidor real con el que probar, por eso viven en
 * `extra` y no en el esquema.
 */

export const VERSION_CATALOGO = 1;

export type TipoFuente = 'carpeta' | 'jellyfin';

export interface Fuente {
  /** Identificador estable (hash de la raíz). */
  id: string;
  tipo: TipoFuente;
  /** Nombre corto para mostrar (por ejemplo, el nombre de la carpeta). */
  nombre: string;
  /** Ruta absoluta de la carpeta raíz. Solo existe en fuentes de tipo carpeta. */
  raiz?: string;
}

export type TipoElemento = 'archivo' | 'pelicula';

export interface Elemento {
  /** Identificador estable: hash de la fuente y la ruta relativa. */
  id: string;
  /** `id` de la fuente a la que pertenece. */
  fuente: string;
  tipo: TipoElemento;
  /** Nombre del archivo con extensión. */
  nombre: string;
  /** Extensión en minúsculas, sin punto. Vacía si no tiene. */
  extension: string;
  /** Ruta relativa a la raíz de la fuente, con separador "/". */
  rutaRelativa: string;
  /** Carpeta contenedora relativa a la raíz ("" si está en la raíz). */
  carpeta: string;
  /** Tamaño en bytes. */
  tamano: number;
  /** Fecha de modificación en ISO 8601. */
  modificado: string;
  /** Fecha de creación en ISO 8601, si el sistema la da. */
  creado?: string;
  /** Datos propios de cada fuente (por ejemplo, de Jellyfin en el futuro). */
  extra?: Record<string, unknown>;
}

export interface Catalogo {
  version: typeof VERSION_CATALOGO;
  /** Momento en que se generó, ISO 8601. */
  generado: string;
  /** Verdadero en el catálogo de ejemplo: sus archivos no existen en disco. */
  ejemplo?: boolean;
  fuentes: Fuente[];
  elementos: Elemento[];
}

/** Comprueba la forma mínima del catálogo y devuelve los problemas encontrados. */
export function validarCatalogo(dato: unknown): string[] {
  const errores: string[] = [];
  if (typeof dato !== 'object' || dato === null) return ['El catálogo no es un objeto.'];
  const c = dato as Partial<Catalogo>;
  if (c.version !== VERSION_CATALOGO) errores.push(`Versión no admitida: ${String(c.version)}.`);
  if (!Array.isArray(c.fuentes)) errores.push('Falta la lista "fuentes".');
  if (!Array.isArray(c.elementos)) errores.push('Falta la lista "elementos".');
  if (errores.length) return errores;
  const fuentes = new Set(c.fuentes!.map((f) => f.id));
  const ids = new Set<string>();
  c.elementos!.forEach((e, i) => {
    if (!e || typeof e.id !== 'string') errores.push(`Elemento ${i}: falta "id".`);
    else if (ids.has(e.id)) errores.push(`Elemento ${i}: "id" repetido (${e.id}).`);
    else ids.add(e.id);
    if (e && !fuentes.has(e.fuente)) errores.push(`Elemento ${i}: fuente desconocida.`);
    if (e && typeof e.nombre !== 'string') errores.push(`Elemento ${i}: falta "nombre".`);
    if (e && typeof e.tamano !== 'number') errores.push(`Elemento ${i}: falta "tamano".`);
  });
  return errores.slice(0, 20);
}
