import type { Catalogo, Elemento } from '../catalogo/esquema';
import type { Hueco } from '../escena/planos';

export function tamanoLegible(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const u = ['KB', 'MB', 'GB', 'TB'];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toLocaleString('es-ES', { maximumFractionDigits: v < 10 ? 1 : 0 })} ${u[i]}`;
}

export function fechaLegible(iso?: string): string {
  if (!iso) return 'no consta';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'no consta';
  return d.toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' });
}

/** Ruta completa en el ordenador, con el separador del sistema de la raíz. */
export function rutaCompleta(catalogo: Catalogo, e: Elemento): string {
  const raiz = catalogo.fuentes.find((f) => f.id === e.fuente)?.raiz;
  if (!raiz) return e.rutaRelativa;
  const sep = raiz.includes('\\') ? '\\' : '/';
  return `${raiz.replace(/[\\/]+$/, '')}${sep}${e.rutaRelativa.split('/').join(sep)}`;
}

const PARED: Record<Hueco['pared'], string> = {
  fondo: 'pared del fondo',
  izquierda: 'pared izquierda',
  derecha: 'pared derecha',
  frente: 'pared de la entrada',
};

export function ubicacionLegible(huecos: Hueco[], indiceHueco: number | undefined): string {
  if (indiceHueco === undefined) return 'No cabe en la escena; solo está en la lista.';
  const h = huecos[indiceHueco];
  const mismos = huecos.filter((x) => x.planta === h.planta && x.pared === h.pared);
  const n = mismos.indexOf(h) + 1;
  return `${h.planta === 0 ? 'Planta baja' : 'Entreplanta'}, ${PARED[h.pared]}, estantería ${n} de ${mismos.length}`;
}
