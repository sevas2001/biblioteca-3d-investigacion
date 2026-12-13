/** Cliente de las rutas /api/carpetas del servidor local. */

export interface EstadoCarpetas {
  carpetas: string[];
  /** Carpetas de las que solo entran los vídeos. */
  soloVideos?: string[];
  /** Si el servidor puede abrir el selector de carpetas del sistema. */
  selector: boolean;
}

export interface ResultadoCambio {
  carpetas?: string[];
  archivos?: number;
  avisos?: string[];
  cancelado?: boolean;
}

export async function leerCarpetas(): Promise<EstadoCarpetas | null> {
  try {
    const r = await fetch('/api/carpetas', { cache: 'no-store' });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return null;
    return (await r.json()) as EstadoCarpetas;
  } catch {
    return null;
  }
}

async function post(ruta: string, cuerpo: unknown = {}): Promise<ResultadoCambio> {
  const r = await fetch(ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
  const dato = (await r.json().catch(() => ({}))) as ResultadoCambio & { error?: string };
  if (!r.ok) throw new Error(dato.error ?? `Error ${r.status}`);
  return dato;
}

export const anadirCarpeta = (ruta: string, soloVideos = false) => post('/api/carpetas', { ruta, soloVideos });
export const quitarCarpeta = (ruta: string) => post('/api/carpetas/quitar', { ruta });
export const elegirCarpeta = (soloVideos = false) => post('/api/carpetas/elegir', { soloVideos });
export const actualizarCatalogo = () => post('/api/catalogo/actualizar');
