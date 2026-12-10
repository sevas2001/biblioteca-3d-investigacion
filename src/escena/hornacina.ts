/**
 * Geometría del ábside y de la exedra: un nicho semicircular con media
 * cúpula que se abre en un muro lateral. Aquí están las piezas curvas (lo
 * que no se puede hacer con cajas): muro, cúpula, cornisa, banco, pedestal,
 * el trozo de muro que rodea el arco y la moldura que lo enmarca.
 *
 * Se construye en un sistema propio y al final se lleva a su sitio:
 *   X = hacia dentro del nicho (alejándose de la sala), Y = arriba,
 *   Z = a lo largo del muro. El origen es el centro del semicírculo, en el
 *   suelo, sobre la cara exterior del muro.
 */
import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Matrix4, Shape, ShapeGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { uvEnMetros } from './geometria';
import { ABSIDE, BANCO_EXEDRA, centroHornacina, EXEDRA, type Hornacina, MEDIDAS, PEDESTAL_ABSIDE } from './planos';

const P = MEDIDAS.pared;

interface Punto {
  p: [number, number, number];
  n: [number, number, number];
  uv: [number, number];
}

/** Malla en rejilla a partir de una función de (s, t) ∈ [0, 1]². Las caras miran hacia donde apunta la normal. */
export function superficie(nu: number, nv: number, f: (s: number, t: number) => Punto): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const q = f(i / nu, j / nv);
      pos.push(...q.p);
      nor.push(...q.n);
      uv.push(...q.uv);
    }
  const idx: number[] = [];
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const n = new Vector3();
  const tri = (i0: number, i1: number, i2: number) => {
    a.fromArray(pos, i0 * 3);
    b.fromArray(pos, i1 * 3).sub(a);
    c.fromArray(pos, i2 * 3).sub(a);
    b.cross(c);
    // Triángulo sin área (en el polo de la cúpula): sobra.
    if (b.lengthSq() < 1e-14) return;
    n.set(nor[i0 * 3] + nor[i1 * 3] + nor[i2 * 3], nor[i0 * 3 + 1] + nor[i1 * 3 + 1] + nor[i2 * 3 + 1], nor[i0 * 3 + 2] + nor[i1 * 3 + 2] + nor[i2 * 3 + 2]);
    if (b.dot(n) >= 0) idx.push(i0, i1, i2);
    else idx.push(i0, i2, i1);
  };
  const w = nu + 1;
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const k = j * w + i;
      tri(k, k + 1, k + w);
      tri(k + 1, k + w + 1, k + w);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * Barre un perfil (radio, altura) alrededor del eje vertical entre dos
 * ángulos. Cada tramo del perfil es una banda con su propia normal, así que
 * las aristas de las molduras quedan vivas. El sentido del perfil decide
 * hacia dónde miran las caras: subiendo, hacia fuera; bajando, hacia dentro.
 */
export function barrido(perfil: [number, number][], a0: number, a1: number, n: number): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  let recorrido = 0;
  for (let k = 0; k + 1 < perfil.length; k++) {
    const [r0, y0] = perfil[k];
    const [r1, y1] = perfil[k + 1];
    const largo = Math.hypot(r1 - r0, y1 - y0);
    if (largo < 1e-9) continue;
    const nr = (y1 - y0) / largo;
    const ny = -(r1 - r0) / largo;
    const v0 = recorrido;
    out.push(
      superficie(n, 1, (s, t) => {
        const ang = a0 + (a1 - a0) * s;
        const r = r0 + (r1 - r0) * t;
        return { p: [r * Math.cos(ang), y0 + (y1 - y0) * t, r * Math.sin(ang)], n: [nr * Math.cos(ang), ny, nr * Math.sin(ang)], uv: [((r0 + r1) / 2) * ang, v0 + largo * t] };
      }),
    );
    recorrido += largo;
  }
  return out;
}

/** Tapa de un barrido de media vuelta: el perfil visto de canto, donde se corta contra la sala. */
function tapas(perfil: [number, number][], radio: number): BufferGeometry[] {
  const cerrado = [...perfil];
  if (Math.abs(cerrado[cerrado.length - 1][0] - radio) > 1e-6) cerrado.push([radio, cerrado[cerrado.length - 1][1]]);
  return [-1, 1].map((lado) => {
    const s = new Shape();
    cerrado.forEach(([r, y], i) => (i ? s.lineTo(lado * r, y) : s.moveTo(lado * r, y)));
    s.closePath();
    // El plano del dibujo (X, Y) pasa a (Z, Y) y su cara mira hacia la sala (-X).
    return new ShapeGeometry(s).rotateY(-Math.PI / 2);
  });
}

function unir(gs: BufferGeometry[]): BufferGeometry {
  const sueltas = gs.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of sueltas) for (const nombre of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(nombre)) g.deleteAttribute(nombre);
  const unida = mergeGeometries(sueltas, false);
  if (!unida) throw new Error('No se pudieron unir las geometrías de la hornacina.');
  return unida;
}

export interface PiezasHornacina {
  /** Sillería: muro curvo y enjutas del arco. UV en metros. */
  pared: BufferGeometry;
  /** Mármol: suelo, cornisa, zócalo, moldura del arco y, según el caso, banco o pedestal. UV en metros. */
  marmol: BufferGeometry;
  /** Media cúpula. Su UV es el dibujo visto de frente: u a lo ancho, v de la cornisa a la clave. */
  cupula: BufferGeometry;
}

function piezas(h: Hornacina, extra: (R: number) => BufferGeometry[]): PiezasHornacina {
  const R = h.radio;
  const J = h.jamba;
  const na = Math.max(24, Math.round(R * 10));
  const medio = (s: number) => -Math.PI / 2 + s * Math.PI;

  const muro = superficie(na, 1, (s, t) => {
    const a = medio(s);
    return { p: [R * Math.cos(a), t * J, R * Math.sin(a)], n: [-Math.cos(a), 0, -Math.sin(a)], uv: [0, 0] };
  });
  const cupula = superficie(na, Math.round(na / 2.5), (s, t) => {
    const a = medio(s);
    const f = (t * Math.PI) / 2;
    const d: [number, number, number] = [Math.cos(f) * Math.cos(a), Math.sin(f), Math.cos(f) * Math.sin(a)];
    return { p: [R * d[0], J + R * d[1], R * d[2]], n: [-d[0], -d[1], -d[2]], uv: [d[2] / 2 + 0.5, d[1]] };
  });

  // Enjutas: el trozo de muro entre el arco y el rectángulo que lo envuelve.
  const enjutas = [-1, 1].map((lado) => {
    const s = new Shape();
    s.moveTo(lado * R, J);
    s.lineTo(lado * R, J + R);
    s.lineTo(0, J + R);
    s.absarc(0, J, R, Math.PI / 2, lado < 0 ? Math.PI : 0, lado > 0);
    return new ExtrudeGeometry(s, { depth: P, bevelEnabled: false, curveSegments: 20 }).rotateY(-Math.PI / 2);
  });

  // Moldura que enmarca el arco por el lado de la sala, con sus jambas.
  const m = Math.min(0.32, R * 0.1 + 0.02);
  const marco = new Shape();
  marco.moveTo(R + m, 0);
  marco.lineTo(R + m, J);
  marco.absarc(0, J, R + m, 0, Math.PI, false);
  marco.lineTo(-R - m, 0);
  marco.lineTo(-R, 0);
  marco.lineTo(-R, J);
  marco.absarc(0, J, R, Math.PI, 0, true);
  marco.lineTo(R, 0);
  marco.closePath();
  const moldura = new ExtrudeGeometry(marco, { depth: 0.1, bevelEnabled: false, curveSegments: 28 }).rotateY(-Math.PI / 2).translate(-P + 0.03, 0, 0);

  const suelo = new Shape();
  suelo.moveTo(0, -R);
  suelo.absarc(0, 0, R, -Math.PI / 2, Math.PI / 2, false);
  suelo.closePath();
  const losa = new ShapeGeometry(suelo, 24).rotateX(-Math.PI / 2).translate(0, 0.002, 0);

  const cornisa: [number, number][] = [
    [R, J],
    [R - 0.14, J],
    [R - 0.14, J - 0.1],
    [R - 0.08, J - 0.16],
    [R - 0.08, J - 0.24],
    [R, J - 0.24],
  ];
  const marmol = [moldura, losa, ...barrido(cornisa, -Math.PI / 2, Math.PI / 2, na), ...tapas(cornisa, R), ...extra(R)];

  const [cx, cz] = centroHornacina(h);
  const aMundo = new Matrix4().makeTranslation(cx, 0, cz);
  if (h.lado < 0) aMundo.multiply(new Matrix4().makeRotationY(Math.PI));
  return {
    pared: uvEnMetros(unir([muro, ...enjutas]).applyMatrix4(aMundo)),
    marmol: uvEnMetros(unir(marmol).applyMatrix4(aMundo)),
    cupula: cupula.applyMatrix4(aMundo),
  };
}

/** Ábside: zócalo de mármol al pie del muro y pedestal redondo para la estatua. */
export function piezasAbside(): PiezasHornacina {
  const { dentro, radio: r, alto } = PEDESTAL_ABSIDE;
  return piezas(ABSIDE, (R) => {
    const zocalo: [number, number][] = [
      [R, 0.55],
      [R - 0.07, 0.55],
      [R - 0.07, 0.47],
      [R - 0.04, 0.44],
      [R - 0.04, 0],
    ];
    const pedestal: [number, number][] = [
      [r + 0.14, 0],
      [r + 0.14, 0.18],
      [r + 0.04, 0.26],
      [r, 0.3],
      [r, alto - 0.24],
      [r + 0.05, alto - 0.18],
      [r + 0.1, alto - 0.1],
      [r + 0.1, alto],
      [0, alto],
    ];
    return [...barrido(zocalo, -Math.PI / 2, Math.PI / 2, 40), ...tapas(zocalo, R), ...barrido(pedestal, 0, Math.PI * 2, 48).map((g) => g.translate(dentro, 0, 0))];
  });
}

/** Exedra: banco corrido de mármol con un respaldo bajo. */
export function piezasExedra(): PiezasHornacina {
  const { alto, fondo } = BANCO_EXEDRA;
  return piezas(EXEDRA, (R) => {
    const banco: [number, number][] = [
      [R, alto + 0.42],
      [R - 0.06, alto + 0.42],
      [R - 0.06, alto],
      [R - fondo - 0.03, alto],
      [R - fondo - 0.03, alto - 0.07],
      [R - fondo + 0.03, alto - 0.1],
      [R - fondo + 0.03, 0.06],
      [R - fondo, 0.06],
      [R - fondo, 0],
    ];
    return [...barrido(banco, -Math.PI / 2, Math.PI / 2, 28), ...tapas(banco, R)];
  });
}
