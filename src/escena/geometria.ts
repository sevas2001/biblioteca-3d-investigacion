import { BoxGeometry, BufferGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Caja } from './planos';

const m = new Matrix4();
const q = new Quaternion();
const e = new Euler();
const p = new Vector3();
const s = new Vector3(1, 1, 1);

/** Une muchas cajas en una sola geometría (una sola draw call por material). */
export function geometriaDeCajas(cajas: Caja[], extra?: Matrix4): BufferGeometry {
  const partes = cajas.map((c) => {
    const g = new BoxGeometry(c.tamano[0], c.tamano[1], c.tamano[2]);
    e.set(c.rotX ?? 0, c.rotY ?? 0, 0, 'YXZ');
    q.setFromEuler(e);
    p.set(c.centro[0], c.centro[1], c.centro[2]);
    m.compose(p, q, s);
    if (extra) m.premultiply(extra);
    g.applyMatrix4(m);
    return g;
  });
  if (!partes.length) return new BufferGeometry();
  const unida = mergeGeometries(partes, false);
  partes.forEach((g) => g.dispose());
  if (!unida) throw new Error('No se pudieron unir las geometrías.');
  return unida;
}

/** Une geometrías ya colocadas. */
export function unirGeometrias(gs: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(gs, false);
  if (!g) throw new Error('No se pudieron unir las geometrías.');
  gs.forEach((x) => x.dispose());
  return g;
}

/**
 * Sustituye las UV por coordenadas del mundo en metros, eligiendo el plano
 * según hacia dónde mira cada cara. Así una textura enlosable se ve a la
 * misma escala en cualquier caja, mida lo que mida.
 */
export function uvEnMetros(g: BufferGeometry): BufferGeometry {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    const az = Math.abs(nor.getZ(i));
    if (ay >= ax && ay >= az) uv.setXY(i, pos.getX(i), pos.getZ(i));
    else if (ax >= az) uv.setXY(i, pos.getZ(i), pos.getY(i));
    else uv.setXY(i, pos.getX(i), pos.getY(i));
  }
  uv.needsUpdate = true;
  return g;
}
