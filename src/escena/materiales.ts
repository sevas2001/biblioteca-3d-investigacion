/**
 * Materiales de la biblioteca.
 *
 * En calidad «alta» son materiales físicos (MeshStandardMaterial): cada
 * superficie tiene su rugosidad, el bronce es metal de verdad y los suelos
 * pulidos reflejan la sala. En «baja» siguen siendo mate (Lambert), que es lo
 * más barato de dibujar.
 *
 * El reflejo de la sala es una foto en 360° que `Entorno.tsx` saca del propio
 * edificio al arrancar; `ponerEntorno` la reparte a los materiales que la piden.
 */
import { MeshLambertMaterial, type MeshLambertMaterialParameters, MeshStandardMaterial, type Texture } from 'three';
import { ALTA } from '../calidad';

export type Mate = MeshLambertMaterial | MeshStandardMaterial;

/** Cómo es la superficie (solo cuenta en calidad alta). */
export interface Acabado {
  /** 0 = espejo, 1 = completamente mate. Por defecto 0.9. */
  rugosidad?: number;
  /** 0 = piedra, madera, tela… 1 = metal. */
  metal?: number;
  /** Cuánto refleja la sala (0 = nada). */
  reflejo?: number;
  /** Color y brillo propio distintos para la versión física (un metal no se pinta igual que un mate). */
  color?: string;
  emissive?: string;
}

const conReflejo: [MeshStandardMaterial, number][] = [];
let entorno: Texture | null = null;

function reflejar(m: MeshStandardMaterial, cuanto: number) {
  m.envMap = entorno;
  m.envMapIntensity = cuanto;
  m.needsUpdate = true;
}

/** Un material de superficie: físico en alta, mate en baja. */
export function mate(p: MeshLambertMaterialParameters = {}, a: Acabado = {}): Mate {
  if (!ALTA) return new MeshLambertMaterial(p);
  const m = new MeshStandardMaterial({ ...p, roughness: a.rugosidad ?? 0.9, metalness: a.metal ?? 0 });
  if (a.color) m.color.set(a.color);
  if (a.emissive) m.emissive.set(a.emissive);
  if (a.reflejo) {
    conReflejo.push([m, a.reflejo]);
    if (entorno) reflejar(m, a.reflejo);
  }
  return m;
}

export const esFisico = (m: Mate): m is MeshStandardMaterial => (m as MeshStandardMaterial).isMeshStandardMaterial === true;

/** Reparte la foto de la sala a todos los materiales que reflejan. */
export function ponerEntorno(t: Texture | null) {
  entorno = t;
  for (const [m, cuanto] of conReflejo) reflejar(m, cuanto);
}
