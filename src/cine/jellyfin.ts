/**
 * Cliente de /api/jellyfin: la página nunca habla con Jellyfin directamente ni
 * ve su llave de acceso; lo hace el servidor local (servidor/jellyfin.ts).
 */
export interface EstadoJellyfin {
  conectado: boolean;
  url?: string;
  servidor?: string;
  version?: string;
  usuario?: string;
}

export interface Pelicula {
  id: string;
  nombre: string;
  detalle: string;
  /** Segundos; 0 si no consta. */
  duracion: number;
  caratula: boolean;
}

async function pedir<T>(ruta: string, cuerpo?: unknown): Promise<T> {
  const r = await fetch(ruta, cuerpo === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
  if (!(r.headers.get('content-type') ?? '').includes('json')) throw new Error('Para conectar con Jellyfin hace falta abrir la biblioteca con «npm run dev».');
  const j = (await r.json()) as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`);
  return j;
}

export const estadoJellyfin = () => pedir<EstadoJellyfin>('/api/jellyfin');
export const conectarJellyfin = (url: string, usuario: string, clave: string) => pedir<EstadoJellyfin>('/api/jellyfin/conectar', { url, usuario, clave });
export const desconectarJellyfin = () => pedir<EstadoJellyfin>('/api/jellyfin/desconectar', {});
export const peliculasJellyfin = () => pedir<{ peliculas: Pelicula[]; total: number }>('/api/jellyfin/peliculas');
