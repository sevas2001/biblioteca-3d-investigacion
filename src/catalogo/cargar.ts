import { type Catalogo, validarCatalogo } from './esquema';

export interface CatalogoCargado {
  catalogo: Catalogo;
  origen: 'local' | 'ejemplo';
  aviso?: string;
}

async function pedir(url: string): Promise<unknown> {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

/**
 * Carga el catálogo real (servido por el servidor local desde catalogo/catalogo.json).
 * Si no existe, carga el de ejemplo. `?ejemplo` en la URL fuerza el de ejemplo.
 */
export async function cargarCatalogo(): Promise<CatalogoCargado> {
  const forzarEjemplo = new URLSearchParams(location.search).has('ejemplo');
  let aviso: string | undefined;
  if (!forzarEjemplo) {
    try {
      const dato = await pedir('/api/catalogo');
      if ((dato as { sinCatalogo?: boolean }).sinCatalogo) throw new Error('sin catálogo');
      const errores = validarCatalogo(dato);
      if (!errores.length) return { catalogo: dato as Catalogo, origen: 'local' };
      aviso = `El catálogo local no es válido (${errores[0]}). Se muestra el de ejemplo.`;
    } catch {
      aviso = 'No hay catálogo propio. Se muestra uno de ejemplo con archivos inventados. Genera el tuyo con: npm run catalogo -- "ruta de la carpeta"';
    }
  }
  const dato = await pedir(`${import.meta.env.BASE_URL}catalogo-ejemplo.json`);
  const errores = validarCatalogo(dato);
  if (errores.length) throw new Error(`El catálogo de ejemplo no es válido: ${errores.join(' ')}`);
  return { catalogo: dato as Catalogo, origen: 'ejemplo', aviso };
}
