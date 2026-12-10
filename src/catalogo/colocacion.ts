/** Cliente de /api/colocacion: los libros que se han cambiado de estante a mano. */
import type { Colocacion } from '../escena/distribucion';

async function pedir(cuerpo?: unknown): Promise<Colocacion | null> {
  try {
    const r = await fetch('/api/colocacion', cuerpo === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return null;
    return ((await r.json()) as { libros?: Colocacion }).libros ?? null;
  } catch {
    return null;
  }
}

/** Devuelve null si no hay servidor local (entonces los cambios solo duran hasta recargar). */
export const leerColocacion = () => pedir();
export const guardarSitio = (id: string, hueco: string, balda: number) => pedir({ id, hueco, balda });
export const quitarSitio = (id: string) => pedir({ id, quitar: true });
export const vaciarColocacion = () => pedir({ vaciar: true });
