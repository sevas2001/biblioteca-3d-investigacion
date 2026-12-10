/**
 * La parte alta de la nave: galería con balaustrada, estanterías que suben
 * por los muros, pilastras, cornisas, vidrieras y bóveda. Nada de esto se
 * puede alcanzar andando: es arquitectura para mirar hacia arriba, así que
 * no lleva colisión y sus libros son de adorno (no son archivos).
 */
import { BoxGeometry, BufferGeometry, Float32BufferAttribute, Matrix4 } from 'three';
import { azarDe } from './distribucion';
import { unirGeometrias } from './geometria';
import { alturaBoveda, type Caja, MEDIDAS } from './planos';

const X = MEDIDAS.anchoX / 2;
const Z = MEDIDAS.fondoZ / 2;
const N = MEDIDAS.nave;
/** Suelo de la galería alta. */
const G = N.galeria;
const VUELO = 0.95;

export type Muro = 'izquierdo' | 'derecho' | 'fondo' | 'entrada';

/** Estantería alta: `centro` es el punto medio de su base contra el muro. */
export interface EstanteAlto {
  muro: Muro;
  /** Coordenada a lo largo del muro (z en los laterales, x en fondo y entrada). */
  a: number;
  ancho: number;
}

const ALTO_ESTANTE = 4.6;
const FONDO_ESTANTE = 0.42;
const BALDAS = 6;
const Y_ESTANTE = G + 0.27;

export function estantesAltos(): EstanteAlto[] {
  const out: EstanteAlto[] = [];
  for (const muro of ['izquierdo', 'derecho'] as const) for (const a of [-8, -4, 0, 4, 8]) out.push({ muro, a, ancho: 3.2 });
  for (const a of [-10, -6, -2, 2, 6, 10]) out.push({ muro: 'entrada', a, ancho: a === -10 || a === 10 ? 3 : 3.2 });
  for (const a of [-9.7, -6.3, 6.3, 9.7]) out.push({ muro: 'fondo', a, ancho: 2.8 });
  return out;
}

/** Matriz que lleva del sistema del muro (x a lo largo, y arriba, z hacia la sala) al mundo. */
export function matrizMuro(muro: Muro, a: number, y: number): Matrix4 {
  const m = new Matrix4();
  if (muro === 'fondo') return m.makeTranslation(a, y, -Z);
  if (muro === 'entrada') return m.makeRotationY(Math.PI).setPosition(a, y, Z);
  if (muro === 'izquierdo') return m.makeRotationY(Math.PI / 2).setPosition(-X, y, a);
  return m.makeRotationY(-Math.PI / 2).setPosition(X, y, a);
}

/** Convierte una caja descrita en el sistema del muro en una Caja del mundo. */
function enMuro(muro: Muro, a: number, y: number, min: [number, number, number], max: [number, number, number], material: Caja['material']): Caja {
  const cx = (min[0] + max[0]) / 2;
  const cy = (min[1] + max[1]) / 2;
  const cz = (min[2] + max[2]) / 2;
  const t: [number, number, number] = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  if (muro === 'fondo') return { centro: [a + cx, y + cy, -Z + cz], tamano: t, material };
  if (muro === 'entrada') return { centro: [a - cx, y + cy, Z - cz], tamano: t, material };
  if (muro === 'izquierdo') return { centro: [-X + cz, y + cy, a - cx], tamano: [t[2], t[1], t[0]], material };
  return { centro: [X - cz, y + cy, a + cx], tamano: [t[2], t[1], t[0]], material };
}

/** Cajas visibles de la parte alta (se unen con el resto del edificio, por material). */
export function cajasNave(): Caja[] {
  const out: Caja[] = [];
  const largo: Record<Muro, number> = { izquierdo: Z, derecho: Z, fondo: X, entrada: X };
  for (const muro of ['izquierdo', 'derecho', 'fondo', 'entrada'] as const) {
    const L = largo[muro];
    // Galería: losa volada sobre ménsulas, con moldura al frente.
    out.push(enMuro(muro, 0, G, [-L, -0.28, 0], [L, 0, VUELO], 'peldano'));
    out.push(enMuro(muro, 0, G, [-L, -0.4, VUELO - 0.12], [L, -0.28, VUELO + 0.06], 'peldano'));
    for (let a = -L + 1; a <= L - 1 + 1e-6; a += 2) {
      out.push(enMuro(muro, a, G, [-0.14, -0.75, 0], [0.14, -0.28, VUELO - 0.2], 'peldano'));
      out.push(enMuro(muro, a, G, [-0.1, -1.05, 0], [0.1, -0.75, VUELO - 0.55], 'peldano'));
    }
    // Balaustrada: pasamanos, zócalo y balaustres.
    out.push(enMuro(muro, 0, G, [-L + 0.02, 0.98, VUELO - 0.16], [L - 0.02, 1.08, VUELO - 0.02], 'peldano'));
    out.push(enMuro(muro, 0, G, [-L + 0.02, 0, VUELO - 0.15], [L - 0.02, 0.1, VUELO - 0.03], 'peldano'));
    for (let a = -L + 0.3; a <= L - 0.3 + 1e-6; a += 0.4) out.push(enMuro(muro, a, G, [-0.045, 0.1, VUELO - 0.135], [0.045, 0.98, VUELO - 0.045], 'peldano'));
    // Cornisa sobre las estanterías y cornisa de arranque de la bóveda.
    for (const [y, vuelo, alto] of [
      [13.05, 0.6, 0.32],
      [N.arranque - 0.45, 0.5, 0.45],
    ] as const) {
      out.push(enMuro(muro, 0, y, [-L, 0, 0], [L, alto, vuelo], 'peldano'));
      out.push(enMuro(muro, 0, y, [-L, -0.16, 0], [L, 0, vuelo - 0.2], 'peldano'));
    }
  }
  // Pilastras: de la galería a la bóveda, marcando los tramos.
  const pilastra = (muro: Muro, a: number) => {
    out.push(enMuro(muro, a, G, [-0.42, 0, 0], [0.42, 0.5, 0.5], 'peldano'));
    out.push(enMuro(muro, a, G, [-0.33, 0.5, 0], [0.33, N.arranque - G - 0.9, 0.38], 'pared'));
    out.push(enMuro(muro, a, N.arranque - 0.9, [-0.45, 0, 0], [0.45, 0.45, 0.52], 'peldano'));
  };
  for (const muro of ['izquierdo', 'derecho'] as const) for (const a of [-6, -2, 2, 6]) pilastra(muro, a);
  for (const a of [-8, -4, 0, 4, 8]) pilastra('entrada', a);
  for (const a of [-8, -4.75, 4.75, 8]) pilastra('fondo', a);
  // Estanterías altas: laterales, techo, base, fondo, baldas y un montante central.
  for (const e of estantesAltos()) {
    const w = e.ancho / 2;
    const c = (min: [number, number, number], max: [number, number, number], mat: Caja['material'] = 'maderaOscura') => out.push(enMuro(e.muro, e.a, Y_ESTANTE, min, max, mat));
    c([-w, 0, 0], [-w + 0.07, ALTO_ESTANTE, FONDO_ESTANTE]);
    c([w - 0.07, 0, 0], [w, ALTO_ESTANTE, FONDO_ESTANTE]);
    c([-0.035, 0, 0], [0.035, ALTO_ESTANTE, FONDO_ESTANTE]);
    c([-w, ALTO_ESTANTE, 0], [w, ALTO_ESTANTE + 0.14, FONDO_ESTANTE + 0.08], 'madera');
    c([-w, -0.02, 0], [w, 0.1, FONDO_ESTANTE + 0.04], 'madera');
    c([-w, 0, 0], [w, ALTO_ESTANTE, 0.03]);
    for (let i = 1; i < BALDAS; i++) c([-w + 0.07, (i * ALTO_ESTANTE) / BALDAS, 0.03], [w - 0.07, (i * ALTO_ESTANTE) / BALDAS + 0.04, FONDO_ESTANTE - 0.02], 'madera');
  }
  // Nervio de la clave, a lo largo de toda la bóveda.
  out.push({ centro: [0, N.arranque + N.flecha - 0.16, 0], tamano: [0.5, 0.32, Z * 2], material: 'peldano' });
  return out;
}

/** Libros de adorno de las estanterías altas: matrices, color (rgb 0–1) y variante de lomo. */
export function librosAltos(): { matrices: Matrix4[]; colores: [number, number, number][]; lomos: number[] } {
  const matrices: Matrix4[] = [];
  const colores: [number, number, number][] = [];
  const lomos: number[] = [];
  const CUEROS: [number, number, number][] = [
    [0.36, 0.1, 0.09],
    [0.12, 0.25, 0.17],
    [0.11, 0.2, 0.32],
    [0.42, 0.3, 0.14],
    [0.26, 0.15, 0.3],
    [0.2, 0.14, 0.1],
    [0.5, 0.42, 0.28],
    [0.3, 0.07, 0.07],
  ];
  let n = 0;
  const azar = () => azarDe(`alto${n++}`);
  const escala = new Matrix4();
  for (const e of estantesAltos()) {
    for (let fila = 0; fila < BALDAS; fila++) {
      const yBalda = Y_ESTANTE + (fila * ALTO_ESTANTE) / BALDAS + (fila === 0 ? 0.1 : 0.04);
      const hueco = ALTO_ESTANTE / BALDAS - 0.1;
      for (const lado of [-1, 1]) {
        // Cada media estantería se llena por tandas del mismo color, como colecciones.
        let x = lado < 0 ? -e.ancho / 2 + 0.09 : 0.05;
        const fin = lado < 0 ? -0.05 : e.ancho / 2 - 0.09;
        let cuero = CUEROS[Math.floor(azar() * CUEROS.length)];
        let quedan = 0;
        while (x < fin - 0.05) {
          if (quedan-- <= 0) {
            cuero = CUEROS[Math.floor(azar() * CUEROS.length)];
            quedan = 3 + Math.floor(azar() * 12);
            // De vez en cuando, un hueco.
            if (azar() < 0.12) x += 0.08 + azar() * 0.2;
          }
          const grosor = 0.045 + azar() * 0.05;
          if (x + grosor > fin) break;
          const alto = hueco * (0.62 + azar() * 0.33);
          const fondo = 0.2 + azar() * 0.1;
          const v = 0.75 + azar() * 0.5;
          escala.makeScale(grosor, alto, fondo).setPosition(x + grosor / 2, alto / 2, 0.05 + fondo / 2);
          matrices.push(matrizMuro(e.muro, e.a, yBalda).multiply(escala));
          colores.push([cuero[0] * v, cuero[1] * v, cuero[2] * v]);
          lomos.push(Math.floor(azar() * 4));
          x += grosor + 0.002;
        }
      }
    }
  }
  return { matrices, colores, lomos };
}

/** Bóveda de cañón de perfil parabólico, vista desde dentro. UV en metros. */
export function geometriaBoveda(): BufferGeometry {
  const nx = 32;
  const z0 = -Z - 0.3;
  const z1 = Z + 0.3;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  let arco = 0;
  let antes: [number, number] | null = null;
  for (let i = 0; i <= nx; i++) {
    const x = -X + (2 * X * i) / nx;
    const y = alturaBoveda(x);
    if (antes) arco += Math.hypot(x - antes[0], y - antes[1]);
    antes = [x, y];
    // Normal hacia dentro (hacia abajo): perpendicular a la tangente (dx, dy).
    const dy = (-2 * N.flecha * (x / X)) / X;
    const k = Math.hypot(dy, 1);
    for (const z of [z0, z1]) {
      pos.push(x, y, z);
      nor.push(dy / k, -1 / k, 0);
      uv.push(arco, z);
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < nx; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Arcos fajones: nervios de piedra que cruzan la bóveda en cada tramo. */
export function geometriaFajones(): BufferGeometry {
  const partes: BufferGeometry[] = [];
  const seg = 28;
  const m = new Matrix4();
  for (const z of [-9.8, -6, -2, 2, 6, 9.8]) {
    for (let i = 0; i < seg; i++) {
      const xa = -X + (2 * X * i) / seg;
      const xb = -X + (2 * X * (i + 1)) / seg;
      const ya = alturaBoveda(xa);
      const yb = alturaBoveda(xb);
      const g = new BoxGeometry(Math.hypot(xb - xa, yb - ya) + 0.04, 0.42, 0.62);
      m.makeRotationZ(Math.atan2(yb - ya, xb - xa)).setPosition((xa + xb) / 2, (ya + yb) / 2 - 0.2, z);
      partes.push(g.applyMatrix4(m));
    }
  }
  return unirGeometrias(partes);
}

// ---------------------------------------------------------------------------
// Vidrieras

export interface Vidriera {
  muro: Muro;
  a: number;
  /** Altura del alféizar. */
  y: number;
  ancho: number;
  /** Alto total, incluido el arco de medio punto. */
  alto: number;
  /** Dibujo de la vidriera. */
  diseno: 0 | 1 | 2;
}

export const ROSETON = { muro: 'entrada' as Muro, a: 0, y: 16, radio: 2.75 };

export function vidrieras(): Vidriera[] {
  const out: Vidriera[] = [];
  // Claristorio: una por tramo en cada lateral.
  for (const muro of ['izquierdo', 'derecho'] as const) for (const [i, a] of [-8, -4, 0, 4, 8].entries()) out.push({ muro, a, y: 13.9, ancho: 2.2, alto: 4.45, diseno: (i % 2) as 0 | 1 });
  // Cabecera: tres grandes lancetas sobre la entreplanta.
  out.push({ muro: 'fondo', a: 0, y: 9.5, ancho: 2.9, alto: 9, diseno: 2 });
  out.push({ muro: 'fondo', a: -3.15, y: 9.5, ancho: 2.1, alto: 7.2, diseno: 1 });
  out.push({ muro: 'fondo', a: 3.15, y: 9.5, ancho: 2.1, alto: 7.2, diseno: 0 });
  return out;
}

/**
 * Dirección de la luz de la luna, que entra por las vidrieras del muro
 * izquierdo: avanza hacia +x mientras baja.
 */
export const LUNA = { dx: 17, dy: -16 };
