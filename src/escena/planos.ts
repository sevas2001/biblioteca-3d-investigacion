/**
 * Geometría del edificio como datos puros (cajas), para poder probarla sin
 * WebGL y para construir a la vez lo que se dibuja y lo que colisiona.
 *
 * Unidades: metros. Eje Y hacia arriba. El visitante entra mirando a -Z.
 *
 *   Planta baja:  X ∈ [-12, 12], Z ∈ [-10, 10], suelo en y = 0.
 *   Entreplanta:  X ∈ [-12, 12], Z ∈ [-10, -2], suelo en y = 4.
 *   Escalera:     X ∈ [-1.2, 1.2], sube de Z = 4 (abajo) a Z = -2 (arriba).
 */

export type Material = 'suelo' | 'pared' | 'techo' | 'madera' | 'maderaOscura' | 'peldano' | 'barandilla';

export interface Caja {
  centro: [number, number, number];
  tamano: [number, number, number];
  /** Giro alrededor de X (radianes). */
  rotX?: number;
  /** Giro alrededor de Y (radianes). */
  rotY?: number;
  material: Material;
}

export type ModoEscalera = 'peldanos' | 'rampa';

export const MEDIDAS = {
  anchoX: 24,
  fondoZ: 20,
  altoTecho: 8,
  pared: 0.3,
  alturaEntreplanta: 4,
  grosorForjado: 0.3,
  bordeEntreplantaZ: -2,
  escalera: { anchoMedio: 1.2, inicioZ: 4, peldanos: 20, huella: 0.3, tabica: 0.2 },
  barandilla: 1.05,
  estanteria: { ancho: 2, alto: 2.4, fondo: 0.4, baldas: 5, grosor: 0.025, lateral: 0.05 },
} as const;

/** Posición de salida del visitante (centro de la cápsula). */
export const SALIDA: [number, number, number] = [0, 1.2, 8];

const X = MEDIDAS.anchoX / 2;
const Z = MEDIDAS.fondoZ / 2;
const H = MEDIDAS.altoTecho;
const P = MEDIDAS.pared;
const E = MEDIDAS.alturaEntreplanta;
const ZE = MEDIDAS.bordeEntreplantaZ;
const ESC = MEDIDAS.escalera;

/** Desde min/max a caja centrada. */
function caja(min: [number, number, number], max: [number, number, number], material: Material): Caja {
  return {
    centro: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
    tamano: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
    material,
  };
}

/** Estructura fija: suelos, paredes, techo y forjado de la entreplanta. */
export function estructura(): Caja[] {
  return [
    caja([-X - P, -0.2, -Z - P], [X + P, 0, Z + P], 'suelo'),
    caja([-X, E - MEDIDAS.grosorForjado, -Z], [X, E, ZE], 'suelo'),
    caja([-X - P, H, -Z - P], [X + P, H + 0.2, Z + P], 'techo'),
    caja([-X - P, 0, -Z - P], [X + P, H, -Z], 'pared'),
    caja([-X - P, 0, Z], [X + P, H, Z + P], 'pared'),
    caja([-X - P, 0, -Z], [-X, H, Z], 'pared'),
    caja([X, 0, -Z], [X + P, H, Z], 'pared'),
  ];
}

/** Línea de la escalera: altura del borde de los peldaños en función de z. */
export function alturaEscaleraEn(z: number): number {
  const largo = ESC.peldanos * ESC.huella;
  const t = (ESC.inicioZ - z) / largo;
  return Math.max(0, Math.min(1, t)) * E;
}

/** Peldaños macizos (cada uno va del suelo a su altura). */
export function peldanos(): Caja[] {
  const out: Caja[] = [];
  for (let i = 0; i < ESC.peldanos; i++) {
    const zAlto = ESC.inicioZ - i * ESC.huella;
    const zBajo = zAlto - ESC.huella;
    out.push(caja([-ESC.anchoMedio, 0, zBajo], [ESC.anchoMedio, (i + 1) * ESC.tabica, zAlto], 'peldano'));
  }
  return out;
}

/** Rampa invisible que sigue el borde de los peldaños (alternativa de colisión). */
export function rampa(): Caja {
  const largo = ESC.peldanos * ESC.huella;
  const angulo = Math.atan2(E, largo);
  const grosor = 0.1;
  const diagonal = Math.hypot(E, largo);
  // El canto superior de la caja coincide con la línea de los bordes de los peldaños.
  const cz = ESC.inicioZ - largo / 2 - (grosor / 2) * Math.sin(angulo);
  const cy = E / 2 - (grosor / 2) * Math.cos(angulo);
  return { centro: [0, cy, cz], tamano: [ESC.anchoMedio * 2, grosor, diagonal + 0.2], rotX: angulo, material: 'peldano' };
}

/** Zancas (laterales) de la escalera y panel trasero bajo la entreplanta. */
export function cierresEscalera(): Caja[] {
  const out: Caja[] = [];
  for (const lado of [-1, 1]) {
    const x0 = lado * ESC.anchoMedio;
    const x1 = lado * (ESC.anchoMedio + 0.1);
    for (let i = 0; i < ESC.peldanos; i++) {
      const zAlto = ESC.inicioZ - i * ESC.huella;
      out.push(caja([Math.min(x0, x1), 0, zAlto - ESC.huella], [Math.max(x0, x1), (i + 1) * ESC.tabica, zAlto], 'maderaOscura'));
    }
  }
  out.push(caja([-ESC.anchoMedio - 0.1, 0, ZE - 0.1], [ESC.anchoMedio + 0.1, E - MEDIDAS.grosorForjado, ZE], 'maderaOscura'));
  return out;
}

/** Barandillas: borde de la entreplanta y laterales de la escalera. */
export function barandillas(): { colision: Caja[]; visual: Caja[] } {
  const alto = MEDIDAS.barandilla;
  const colision: Caja[] = [];
  const visual: Caja[] = [];
  const hueco = ESC.anchoMedio + 0.1;
  // Borde de la entreplanta, a ambos lados del hueco de la escalera.
  for (const [a, b] of [[-X, -hueco], [hueco, X]] as const) {
    colision.push(caja([a, E, ZE - 0.1], [b, E + alto, ZE]));
    visual.push(caja([a, E + alto - 0.06, ZE - 0.1], [b, E + alto, ZE], 'barandilla'));
    for (let x = a + 0.05; x < b; x += 0.5) visual.push(caja([x, E, ZE - 0.08], [x + 0.04, E + alto, ZE - 0.02], 'barandilla'));
  }
  // Laterales de la escalera: cajas giradas que siguen la pendiente.
  const largo = ESC.peldanos * ESC.huella;
  const angulo = Math.atan2(E, largo);
  const diagonal = Math.hypot(E, largo);
  for (const lado of [-1, 1]) {
    const x = lado * (ESC.anchoMedio + 0.05);
    const cz = ESC.inicioZ - largo / 2;
    colision.push({ centro: [x, E / 2 + alto / 2, cz], tamano: [0.1, alto, diagonal], rotX: angulo, material: 'barandilla' });
    visual.push({ centro: [x, E / 2 + alto - 0.03, cz], tamano: [0.08, 0.06, diagonal], rotX: angulo, material: 'barandilla' });
    for (let i = 0; i <= ESC.peldanos; i += 2) {
      const z = ESC.inicioZ - i * ESC.huella;
      const y0 = alturaEscaleraEn(z);
      visual.push(caja([x - 0.02, y0, z - 0.02], [x + 0.02, y0 + alto, z + 0.02], 'barandilla'));
    }
  }
  return { colision, visual };

  function caja(min: [number, number, number], max: [number, number, number], material: Material = 'barandilla'): Caja {
    return {
      centro: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
      tamano: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
      material,
    };
  }
}

/** Hueco para una estantería, pegada a una pared y mirando hacia la sala. */
export interface Hueco {
  /** Centro de la base (a ras de suelo). */
  x: number;
  y: number;
  z: number;
  /** Giro alrededor de Y: con 0 la estantería mira a +Z. */
  rotY: number;
  planta: 0 | 1;
  pared: 'fondo' | 'izquierda' | 'derecha' | 'frente';
}

/**
 * Huecos para estanterías, en el orden en que se llenan: primero la planta
 * baja (fondo, izquierda, derecha, frente) y luego la entreplanta.
 */
export function huecos(): Hueco[] {
  const est = MEDIDAS.estanteria;
  const m = est.fondo / 2;
  const out: Hueco[] = [];
  const fila = (desde: number, hasta: number) => {
    const n = Math.floor((hasta - desde) / est.ancho + 1e-9);
    const sobra = hasta - desde - n * est.ancho;
    return Array.from({ length: n }, (_, i) => desde + sobra / 2 + est.ancho * (i + 0.5));
  };
  // Planta baja
  for (const x of fila(-X + 0.5, X - 0.5)) out.push({ x, y: 0, z: -Z + m, rotY: 0, planta: 0, pared: 'fondo' });
  for (const z of fila(-Z + 0.5, Z - 0.5)) out.push({ x: -X + m, y: 0, z, rotY: Math.PI / 2, planta: 0, pared: 'izquierda' });
  for (const z of fila(-Z + 0.5, Z - 0.5)) out.push({ x: X - m, y: 0, z, rotY: -Math.PI / 2, planta: 0, pared: 'derecha' });
  for (const x of fila(-X + 1, X - 1)) out.push({ x, y: 0, z: Z - m, rotY: Math.PI, planta: 0, pared: 'frente' });
  // Entreplanta
  for (const x of fila(-X + 0.5, X - 0.5)) out.push({ x, y: E, z: -Z + m, rotY: 0, planta: 1, pared: 'fondo' });
  for (const z of fila(-Z + 0.5, ZE - 0.5)) out.push({ x: -X + m, y: E, z, rotY: Math.PI / 2, planta: 1, pared: 'izquierda' });
  for (const z of fila(-Z + 0.5, ZE - 0.5)) out.push({ x: X - m, y: E, z, rotY: -Math.PI / 2, planta: 1, pared: 'derecha' });
  return out;
}

/** Pasa un punto del sistema local de una estantería al mundo. */
export function aMundo(h: Hueco, lx: number, ly: number, lz: number): [number, number, number] {
  const c = Math.cos(h.rotY);
  const s = Math.sin(h.rotY);
  return [h.x + lx * c + lz * s, h.y + ly, h.z - lx * s + lz * c];
}

/** Piezas de una estantería en su sistema local (base centrada en el origen, frente en +Z). */
export function piezasEstanteria(): Caja[] {
  const e = MEDIDAS.estanteria;
  const a = e.ancho / 2;
  const f = e.fondo / 2;
  const out: Caja[] = [
    { centro: [-a + e.lateral / 2, e.alto / 2, 0], tamano: [e.lateral, e.alto, e.fondo], material: 'madera' },
    { centro: [a - e.lateral / 2, e.alto / 2, 0], tamano: [e.lateral, e.alto, e.fondo], material: 'madera' },
    { centro: [0, e.alto / 2, -f + 0.01], tamano: [e.ancho, e.alto, 0.02], material: 'maderaOscura' },
  ];
  for (let i = 0; i <= e.baldas; i++) {
    const y = baseBalda(i) - e.grosor / 2;
    out.push({ centro: [0, Math.max(y, e.grosor / 2), 0], tamano: [e.ancho - 2 * e.lateral, e.grosor, e.fondo], material: 'madera' });
  }
  return out;
}

/** Altura (local) de la cara superior de la balda i (0 = la de abajo; baldas = el techo del mueble). */
export function baseBalda(i: number): number {
  const e = MEDIDAS.estanteria;
  const hueco = (e.alto - e.grosor) / e.baldas;
  return e.grosor + i * hueco;
}
