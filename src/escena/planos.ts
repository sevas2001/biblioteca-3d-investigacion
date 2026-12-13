/**
 * Geometría del edificio como datos puros (cajas), para poder probarla sin
 * WebGL y para construir a la vez lo que se dibuja y lo que colisiona.
 *
 * Unidades: metros. Eje Y hacia arriba. El visitante entra mirando a -Z.
 *
 *   Planta baja:  X ∈ [-12, 12], Z ∈ [-10, 10], suelo en y = 0.
 *   Entreplanta:  X ∈ [-12, 12], Z ∈ [-10, -2], suelo en y = 4.
 *   Escalera:     X ∈ [-1.2, 1.2], sube de Z = 4 (abajo) a Z = -2 (arriba).
 *   Sala de cine: X ∈ [12.3, 27.3], Z ∈ [-1.5, 9.5], tras un arco en la pared
 *                 derecha (Z ∈ [3, 5]). La pantalla está en la pared del fondo (X = 27.3).
 *   Ábside:       semicírculo de radio 4 que se abre en la pared izquierda (Z ∈ [0, 8]),
 *                 con la estatua grande. Enfrente queda el arco del cine.
 *   Exedra:       semicírculo de radio 2 con un banco corrido, en la pared derecha
 *                 bajo la entreplanta (Z ∈ [-7, -3]).
 *   Nichos:       huecos para rollos abiertos en el propio muro.
 */

export type Material = 'suelo' | 'tarima' | 'pared' | 'techo' | 'madera' | 'maderaOscura' | 'peldano' | 'barandilla' | 'tela';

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
  /** Nave monumental: la galería alta arranca donde antes estaba el techo; encima, muros con vidrieras y bóveda. */
  nave: { galeria: 8, arranque: 19, flecha: 4 },
  pared: 0.3,
  alturaEntreplanta: 4,
  grosorForjado: 0.3,
  bordeEntreplantaZ: -2,
  escalera: { anchoMedio: 1.2, inicioZ: 4, peldanos: 20, huella: 0.3, tabica: 0.2 },
  barandilla: 1.05,
  estanteria: { ancho: 2, alto: 2.4, fondo: 0.4, baldas: 5, grosor: 0.025, lateral: 0.05 },
  cine: {
    x0: 12.3,
    x1: 27.3,
    z0: -1.5,
    z1: 9.5,
    alto: 6,
    puerta: { z0: 3, z1: 5, alto: 3.2 },
    /** Pantalla 16:9; `y` es la altura de su centro. */
    pantalla: { ancho: 8.8, alto: 4.95, y: 3.25 },
  },
} as const;

/** Posición de salida del visitante (centro de la cápsula). */
export const SALIDA: [number, number, number] = [0, 1.2, 8];

const X = MEDIDAS.anchoX / 2;
const Z = MEDIDAS.fondoZ / 2;
const NAVE = MEDIDAS.nave;
/** Alto de los muros de la nave: llegan hasta la clave de la bóveda (lo que sobra queda oculto tras ella). */
const HM = NAVE.arranque + NAVE.flecha + 0.3;

/** Altura de la bóveda (de perfil parabólico) sobre el punto x de la nave. */
export function alturaBoveda(x: number): number {
  const u = Math.max(-1, Math.min(1, x / MEDIDAS.anchoX * 2));
  return NAVE.arranque + NAVE.flecha * (1 - u * u);
}
const P = MEDIDAS.pared;
const E = MEDIDAS.alturaEntreplanta;
const ZE = MEDIDAS.bordeEntreplantaZ;
const ESC = MEDIDAS.escalera;
const CINE = MEDIDAS.cine;

/** Desde min/max a caja centrada. */
function caja(min: [number, number, number], max: [number, number, number], material: Material): Caja {
  return {
    centro: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
    tamano: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
    material,
  };
}

// ---------------------------------------------------------------------------
// Ábside, exedra y nichos: lo que se abre en los muros.

/** Nicho semicircular con media cúpula que se abre en un muro lateral. */
export interface Hornacina {
  /** -1: muro izquierdo; 1: muro derecho. */
  lado: -1 | 1;
  /** Centro a lo largo del muro. */
  z: number;
  radio: number;
  /** Altura a la que arranca el arco (y la media cúpula). La clave queda en jamba + radio. */
  jamba: number;
}

/** Ábside de la estatua: frente al arco del cine, en el eje que cruza la nave. */
export const ABSIDE: Hornacina = { lado: -1, z: 4, radio: 4, jamba: 2.6 };
/** Exedra: rincón de tertulia con un banco de mármol corrido, bajo la entreplanta. */
export const EXEDRA: Hornacina = { lado: 1, z: -5, radio: 2, jamba: 1.4 };
export const BANCO_EXEDRA = { alto: 0.46, fondo: 0.52 };
/** Pedestal redondo de la estatua del ábside: centro a esta distancia del muro, radio y alto. */
export const PEDESTAL_ABSIDE = { dentro: 1.9, radio: 1.75, alto: 1.2 };

/** Centro en planta del semicírculo de una hornacina (sobre la cara exterior del muro). */
export function centroHornacina(h: Hornacina): [number, number] {
  return [h.lado * (X + P), h.z];
}

export type MuroNave = 'izquierdo' | 'derecho' | 'fondo' | 'entrada';

/** Convierte una caja descrita en el sistema de un muro (x a lo largo, y arriba, z hacia la sala) en una Caja del mundo. */
export function enMuro(muro: MuroNave, a: number, y: number, min: [number, number, number], max: [number, number, number], material: Material): Caja {
  const cx = (min[0] + max[0]) / 2;
  const cy = (min[1] + max[1]) / 2;
  const cz = (min[2] + max[2]) / 2;
  const t: [number, number, number] = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  if (muro === 'fondo') return { centro: [a + cx, y + cy, -Z + cz], tamano: t, material };
  if (muro === 'entrada') return { centro: [a - cx, y + cy, Z - cz], tamano: t, material };
  if (muro === 'izquierdo') return { centro: [-X + cz, y + cy, a - cx], tamano: [t[2], t[1], t[0]], material };
  return { centro: [X - cz, y + cy, a + cx], tamano: [t[2], t[1], t[0]], material };
}

/** Nicho rectangular para rollos, abierto en el muro (como los de la biblioteca de Celso). */
export interface Nicho {
  muro: MuroNave;
  /** Centro a lo largo del muro. */
  a: number;
  /** Altura del alféizar. */
  y: number;
  ancho: number;
  alto: number;
  /** Cuánto se mete en el muro. */
  fondo: number;
  /** Baldas intermedias. */
  baldas: number;
}

export function nichos(): Nicho[] {
  const out: Nicho[] = [];
  const arriba = { y: 3.8, ancho: 1.2, alto: 2.4, baldas: 2 };
  // A los lados del ábside: uno a mano, a ras de suelo, y otro encima.
  for (const a of [ABSIDE.z - ABSIDE.radio - 1.05, ABSIDE.z + ABSIDE.radio + 1.05]) {
    out.push({ muro: 'izquierdo', a, y: 0.6, ancho: 1.2, alto: 2.6, fondo: 0.55, baldas: 3 });
    out.push({ muro: 'izquierdo', a, ...arriba, fondo: 0.55 });
  }
  // Una hilera alta sobre las estanterías. En el muro derecho son menos hondos: detrás está el cine.
  for (const a of [0, 2, 4, 6, 8]) out.push({ muro: 'derecho', a, ...arriba, fondo: 0.26 });
  for (let a = -10; a <= 10; a += 2) out.push({ muro: 'entrada', a, ...arriba, fondo: 0.55 });
  return out;
}

/** Hueco rectangular en un muro: tramo [a0, a1] a lo largo del muro y alturas [y0, y1]. */
interface Vano {
  a0: number;
  a1: number;
  y0: number;
  y1: number;
}

/** Un muro macizo menos sus vanos, troceado en cajas. `eje` es la dirección en la que corre el muro. */
function muro(eje: 'x' | 'z', f0: number, f1: number, a0: number, a1: number, alto: number, vanos: Vano[]): Caja[] {
  const cortes = [...new Set([a0, a1, ...vanos.flatMap((v) => [v.a0, v.a1])])].filter((c) => c >= a0 && c <= a1).sort((p, q) => p - q);
  const out: Caja[] = [];
  const pieza = (p: number, q: number, y0: number, y1: number) => {
    if (q - p < 1e-6 || y1 - y0 < 1e-6) return;
    out.push(eje === 'z' ? caja([f0, y0, p], [f1, y1, q], 'pared') : caja([p, y0, f0], [q, y1, f1], 'pared'));
  };
  for (let i = 0; i + 1 < cortes.length; i++) {
    const [p, q] = [cortes[i], cortes[i + 1]];
    let y = 0;
    for (const v of vanos.filter((v) => v.a0 <= p + 1e-9 && v.a1 >= q - 1e-9).sort((m, n) => m.y0 - n.y0)) {
      pieza(p, q, y, v.y0);
      y = Math.max(y, v.y1);
    }
    pieza(p, q, y, alto);
  }
  return out;
}

/**
 * Capilla del altar: sala tras la pared izquierda, bajo la entreplanta, con una puerta en arco.
 * Sus paredes se llenan de marcos y al fondo queda el altar.
 */
export const CAPILLA = { x0: -X - P - 9, x1: -X - P, z0: -10, z1: -2, alto: 5, puerta: { z0: -7, z1: -5, alto: 3 } };

export interface Marco {
  /** Centro del cuadro, ya separado de la pared. */
  pos: [number, number, number];
  rotY: number;
  ancho: number;
  alto: number;
}

/** Marcos de la capilla. El primero es el grande, sobre el altar; después, los del fondo y los de los lados. */
export function marcosCapilla(): Marco[] {
  const c = CAPILLA;
  const zc = (c.z0 + c.z1) / 2;
  const [w, h] = [0.5, 0.54];
  const out: Marco[] = [{ pos: [c.x0 + 0.06, 3.05, zc], rotY: Math.PI / 2, ancho: 1.25, alto: 1.35 }];
  for (const y of [2.5, 1.7]) for (const dz of [-3.1, -2.3, 2.3, 3.1]) out.push({ pos: [c.x0 + 0.06, y, zc + dz], rotY: Math.PI / 2, ancho: w, alto: h });
  const n = 11;
  for (const [z, rotY] of [[c.z0 + 0.06, 0], [c.z1 - 0.06, Math.PI]] as const) {
    for (const y of [2.35, 1.5]) for (let i = 0; i < n; i++) out.push({ pos: [c.x0 + 0.6 + (i * (c.x1 - c.x0 - 1.2)) / (n - 1), y, z], rotY, ancho: w, alto: h });
  }
  return out;
}

/** Altar (gradas, mesa y mantel), molduras de los marcos y jambas de la puerta. */
export function capilla(): { visual: Caja[]; colision: Caja[]; velas: Vela[] } {
  const c = CAPILLA;
  const zc = (c.z0 + c.z1) / 2;
  const visual: Caja[] = [];
  const colision: Caja[] = [];
  // Gradas y mesa del altar, contra la pared del fondo.
  visual.push(caja([c.x0, 0, zc - 2], [c.x0 + 2.2, 0.16, zc + 2], 'peldano'), caja([c.x0, 0.16, zc - 1.6], [c.x0 + 1.7, 0.32, zc + 1.6], 'peldano'));
  visual.push(caja([c.x0 + 0.15, 0.32, zc - 1.1], [c.x0 + 1.05, 1.22, zc + 1.1], 'peldano'), caja([c.x0 + 0.1, 1.22, zc - 1.2], [c.x0 + 1.1, 1.3, zc + 1.2], 'peldano'));
  visual.push(caja([c.x0 + 0.12, 1.3, zc - 0.5], [c.x0 + 1.08, 1.32, zc + 0.5], 'tela'));
  colision.push(caja([c.x0, 0, zc - 2], [c.x0 + 2.2, 0.16, zc + 2], 'peldano'), caja([c.x0, 0, zc - 1.6], [c.x0 + 1.7, 0.32, zc + 1.6], 'peldano'), caja([c.x0, 0, zc - 1.2], [c.x0 + 1.1, 1.3, zc + 1.2], 'peldano'));
  // Moldura de bronce detrás de cada cuadro.
  for (const m of marcosCapilla()) {
    const borde = m.ancho > 1 ? 0.1 : 0.045;
    const dentro = 0.035;
    visual.push({ centro: [m.pos[0] - Math.sin(m.rotY) * dentro, m.pos[1], m.pos[2] - Math.cos(m.rotY) * dentro], tamano: [m.ancho + 2 * borde, m.alto + 2 * borde, 0.05], rotY: m.rotY, material: 'barandilla' });
  }
  // Jambas y dintel de la puerta, a los dos lados del muro.
  const pz = c.puerta;
  for (const z of [pz.z0, pz.z1 - 0.12]) visual.push(caja([-X - P - 0.06, 0, z], [-X + 0.06, pz.alto, z + 0.12], 'maderaOscura'));
  visual.push(caja([-X - P - 0.06, pz.alto - 0.14, pz.z0], [-X + 0.06, pz.alto, pz.z1], 'maderaOscura'));
  const velas: Vela[] = [];
  for (const dz of [-1.0, -0.8, -0.62, 0.62, 0.8, 1.0]) velas.push({ pos: [c.x0 + 0.55 + Math.abs(dz) * 0.2, 1.3, zc + dz], alto: 0.42 - Math.abs(dz) * 0.2 });
  for (const dz of [-1.4, 1.4]) velas.push({ pos: [c.x0 + 1.3, 0.32, zc + dz], alto: 0.3 });
  return { visual, colision, velas };
}

/**
 * Sala de ajedrez («Chess Room»): tras la pared del fondo, con la puerta en el centro.
 * En medio, el tablero sobre un zócalo; al fondo, la pantalla que muestra la partida.
 */
export const AJEDREZ = {
  x0: -4.5,
  x1: 4.5,
  z0: -Z - P - 9,
  z1: -Z - P,
  alto: 5,
  puerta: { x0: -1, x1: 1, alto: 3 },
  /** Tablero: centro, lado de una casilla y altura de su cara de arriba. Las blancas quedan del lado de la puerta. */
  tablero: { x: 0, z: -Z - P - 4.3, casilla: 0.3, y: 0.72 },
  pantalla: { ancho: 4.2, alto: 2.4, y: 2.75 },
};

export function salaAjedrez(): { visual: Caja[]; colision: Caja[] } {
  const s = AJEDREZ;
  const t = s.tablero;
  const medio = t.casilla * 4;
  const visual: Caja[] = [];
  const colision: Caja[] = [];
  // Zócalo del tablero, con un escalón alrededor.
  visual.push(caja([t.x - medio - 0.45, 0, t.z - medio - 0.45], [t.x + medio + 0.45, 0.12, t.z + medio + 0.45], 'peldano'));
  visual.push(caja([t.x - medio - 0.14, 0.12, t.z - medio - 0.14], [t.x + medio + 0.14, t.y - 0.05, t.z + medio + 0.14], 'maderaOscura'));
  visual.push(caja([t.x - medio - 0.18, t.y - 0.05, t.z - medio - 0.18], [t.x + medio + 0.18, t.y - 0.004, t.z + medio + 0.18], 'madera'));
  colision.push(caja([t.x - medio - 0.18, 0, t.z - medio - 0.18], [t.x + medio + 0.18, t.y, t.z + medio + 0.18], 'madera'));
  // Marco de la pantalla, en la pared del fondo.
  const p = s.pantalla;
  const m = 0.12;
  visual.push(caja([-p.ancho / 2 - m, p.y - p.alto / 2 - m, s.z0], [p.ancho / 2 + m, p.y + p.alto / 2 + m, s.z0 + 0.06], 'maderaOscura'));
  // Bancos a los lados, para mirar.
  for (const lado of [-1, 1]) {
    const x = lado * (s.x1 - 0.55);
    visual.push(caja([x - 0.25, 0.38, t.z - 1.6], [x + 0.25, 0.46, t.z + 1.6], 'madera'));
    for (const z of [t.z - 1.5, t.z + 1.4]) visual.push(caja([x - 0.25, 0, z], [x + 0.25, 0.38, z + 0.1], 'maderaOscura'));
    colision.push(caja([x - 0.25, 0, t.z - 1.6], [x + 0.25, 0.46, t.z + 1.6], 'madera'));
  }
  // Jambas y dintel de la puerta.
  const pu = s.puerta;
  for (const x of [pu.x0, pu.x1 - 0.12]) visual.push(caja([x, 0, -Z - P - 0.06], [x + 0.12, pu.alto, -Z + 0.06], 'maderaOscura'));
  visual.push(caja([pu.x0, pu.alto - 0.14, -Z - P - 0.06], [pu.x1, pu.alto, -Z + 0.06], 'maderaOscura'));
  return { visual, colision };
}

const vanoHornacina = (h: Hornacina): Vano => ({ a0: h.z - h.radio, a1: h.z + h.radio, y0: 0, y1: h.jamba + h.radio });
const vanosNichos = (m: MuroNave): Vano[] => nichos().filter((n) => n.muro === m).map((n) => ({ a0: n.a - n.ancho / 2, a1: n.a + n.ancho / 2, y0: n.y, y1: n.y + n.alto }));

/**
 * Estructura fija: suelos, paredes, techo y forjado de la entreplanta.
 * Con `conNichos = false` los muros salen sin los nichos (para la colisión:
 * así nadie se cuela por uno de un salto).
 */
export function estructura(conNichos = true): Caja[] {
  const n = (m: MuroNave) => (conNichos ? vanosNichos(m) : []);
  const puerta: Vano = { a0: CINE.puerta.z0, a1: CINE.puerta.z1, y0: 0, y1: CINE.puerta.alto };
  /** El muro derecho va en dos hojas: los nichos solo calan la de dentro, para no asomar al cine. */
  const hoja = 0.26;
  return [
    caja([-X - P, -0.2, -Z - P], [X + P, 0, Z + P], 'suelo'),
    caja([-X, E - MEDIDAS.grosorForjado, -Z], [X, E, ZE], 'tarima'),
    // Pared del fondo, con la puerta de la sala de ajedrez.
    ...muro('x', -Z - P, -Z, -X - P, X + P, HM, [{ a0: AJEDREZ.puerta.x0, a1: AJEDREZ.puerta.x1, y0: 0, y1: AJEDREZ.puerta.alto }]),
    caja([AJEDREZ.x0 - P, -0.2, AJEDREZ.z0 - P], [AJEDREZ.x1 + P, 0, AJEDREZ.z1], 'suelo'),
    caja([AJEDREZ.x0 - P, AJEDREZ.alto, AJEDREZ.z0 - P], [AJEDREZ.x1 + P, AJEDREZ.alto + 0.2, AJEDREZ.z1], 'techo'),
    caja([AJEDREZ.x0 - P, 0, AJEDREZ.z0 - P], [AJEDREZ.x1 + P, AJEDREZ.alto, AJEDREZ.z0], 'pared'),
    caja([AJEDREZ.x0 - P, 0, AJEDREZ.z0], [AJEDREZ.x0, AJEDREZ.alto, AJEDREZ.z1], 'pared'),
    caja([AJEDREZ.x1, 0, AJEDREZ.z0], [AJEDREZ.x1 + P, AJEDREZ.alto, AJEDREZ.z1], 'pared'),
    ...muro('x', Z, Z + P, -X - P, X + P, HM, n('entrada')),
    // Pared izquierda, con el arco del ábside.
    ...muro('z', -X - P, -X, -Z, Z, HM, [vanoHornacina(ABSIDE), { a0: CAPILLA.puerta.z0, a1: CAPILLA.puerta.z1, y0: 0, y1: CAPILLA.puerta.alto }, ...n('izquierdo')]),
    // Capilla del altar.
    caja([CAPILLA.x0 - P, -0.2, CAPILLA.z0 - P], [CAPILLA.x1, 0, CAPILLA.z1 + P], 'suelo'),
    caja([CAPILLA.x0 - P, CAPILLA.alto, CAPILLA.z0 - P], [CAPILLA.x1, CAPILLA.alto + 0.2, CAPILLA.z1 + P], 'techo'),
    caja([CAPILLA.x0 - P, 0, CAPILLA.z0 - P], [CAPILLA.x1, CAPILLA.alto, CAPILLA.z0], 'pared'),
    caja([CAPILLA.x0 - P, 0, CAPILLA.z1], [CAPILLA.x1, CAPILLA.alto, CAPILLA.z1 + P], 'pared'),
    caja([CAPILLA.x0 - P, 0, CAPILLA.z0], [CAPILLA.x0, CAPILLA.alto, CAPILLA.z1], 'pared'),
    // Pared derecha, con el arco de entrada a la sala de cine y el de la exedra.
    ...muro('z', X, X + hoja, -Z, Z, HM, [puerta, vanoHornacina(EXEDRA), ...n('derecho')]),
    ...muro('z', X + hoja, X + P, -Z, Z, HM, [puerta, vanoHornacina(EXEDRA)]),
    // Sala de cine.
    caja([X + P, -0.2, CINE.z0 - P], [CINE.x1 + P, 0, CINE.z1 + P], 'suelo'),
    caja([X + P, CINE.alto, CINE.z0 - P], [CINE.x1 + P, CINE.alto + 0.2, CINE.z1 + P], 'techo'),
    caja([X + P, 0, CINE.z0 - P], [CINE.x1 + P, CINE.alto, CINE.z0], 'pared'),
    caja([X + P, 0, CINE.z1], [CINE.x1 + P, CINE.alto, CINE.z1 + P], 'pared'),
    caja([CINE.x1, 0, CINE.z0], [CINE.x1 + P, CINE.alto, CINE.z1], 'pared'),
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
/** Tramo del borde de la entreplanta sin barandilla: por ahí entra el robot desde su ascensor (ver ronda.ts). */
export const HUECO_ASCENSOR: [number, number] = [5.15, 6.65];

export function barandillas(): { colision: Caja[]; visual: Caja[] } {
  const alto = MEDIDAS.barandilla;
  const colision: Caja[] = [];
  const visual: Caja[] = [];
  const hueco = ESC.anchoMedio + 0.1;
  // Borde de la entreplanta, a ambos lados del hueco de la escalera.
  // A la derecha se abre además el paso del ascensor del robot.
  for (const [a, b] of [[-X, -hueco], [hueco, HUECO_ASCENSOR[0]], [HUECO_ASCENSOR[1], X]] as const) {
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
  // Donde el muro se abre (arcos del cine, del ábside y de la exedra, y nichos a mano) no cabe estantería.
  const abierto: Record<'izquierdo' | 'derecho', [number, number][]> = {
    izquierdo: [
      [ABSIDE.z - ABSIDE.radio, ABSIDE.z + ABSIDE.radio],
      [CAPILLA.puerta.z0, CAPILLA.puerta.z1],
    ],
    derecho: [
      [CINE.puerta.z0, CINE.puerta.z1],
      [EXEDRA.z - EXEDRA.radio, EXEDRA.z + EXEDRA.radio],
    ],
  };
  for (const n of nichos()) if (n.y < est.alto && (n.muro === 'izquierdo' || n.muro === 'derecho')) abierto[n.muro].push([n.a - n.ancho / 2, n.a + n.ancho / 2]);
  const libre = (lado: 'izquierdo' | 'derecho', z: number) => !abierto[lado].some(([z0, z1]) => z + est.ancho / 2 > z0 + 1e-6 && z - est.ancho / 2 < z1 - 1e-6);
  // Planta baja
  // En el fondo, la puerta de la sala de ajedrez ocupa el sitio de una estantería.
  for (const x of fila(-X + 0.5, X - 0.5)) if (x + est.ancho / 2 <= AJEDREZ.puerta.x0 + 1e-6 || x - est.ancho / 2 >= AJEDREZ.puerta.x1 - 1e-6) out.push({ x, y: 0, z: -Z + m, rotY: 0, planta: 0, pared: 'fondo' });
  for (const z of fila(-Z + 0.5, Z - 0.5)) if (libre('izquierdo', z)) out.push({ x: -X + m, y: 0, z, rotY: Math.PI / 2, planta: 0, pared: 'izquierda' });
  for (const z of fila(-Z + 0.5, Z - 0.5)) if (libre('derecho', z)) out.push({ x: X - m, y: 0, z, rotY: -Math.PI / 2, planta: 0, pared: 'derecha' });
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

// ---------------------------------------------------------------------------
// Sala de cine, columnas, mesas y luz de velas
// ---------------------------------------------------------------------------

/** Centro y orientación de la pantalla (mira hacia -X, hacia las butacas). */
export const PANTALLA = {
  posicion: [CINE.x1 - 0.16, CINE.pantalla.y, (CINE.z0 + CINE.z1) / 2] as [number, number, number],
  rotY: -Math.PI / 2,
  ancho: CINE.pantalla.ancho,
  alto: CINE.pantalla.alto,
};

/** Bancos, marco de la pantalla y cortinas. `colision` son los volúmenes sólidos. */
export function mobiliarioCine(): { visual: Caja[]; colision: Caja[] } {
  const visual: Caja[] = [];
  const colision: Caja[] = [];
  const zc = (CINE.z0 + CINE.z1) / 2;
  // Bancos de madera en tres filas, con pasillo central frente al arco.
  for (const x of [16.2, 18.4, 20.6]) {
    for (const [za, zb] of [[CINE.z0 + 0.7, CINE.puerta.z0 - 0.1], [CINE.puerta.z1 + 0.1, CINE.z1 - 0.7]] as const) {
      visual.push(caja([x, 0.38, za], [x + 0.55, 0.45, zb], 'madera'));
      visual.push(caja([x + 0.02, 0.45, za + 0.03], [x + 0.53, 0.5, zb - 0.03], 'tela'));
      visual.push(caja([x - 0.08, 0.3, za], [x, 1.0, zb], 'madera'));
      for (const z of [za, zb - 0.08]) visual.push(caja([x - 0.08, 0, z], [x + 0.55, 0.38, z + 0.08], 'maderaOscura'));
      colision.push(caja([x - 0.08, 0, za], [x + 0.55, 0.5, zb], 'madera'));
    }
  }
  // Marco de la pantalla.
  const { ancho, alto, y } = CINE.pantalla;
  const xa = CINE.x1 - 0.2;
  const m = 0.18;
  visual.push(caja([xa, y + alto / 2, zc - ancho / 2 - m], [CINE.x1, y + alto / 2 + m, zc + ancho / 2 + m], 'maderaOscura'));
  visual.push(caja([xa, y - alto / 2 - m, zc - ancho / 2 - m], [CINE.x1, y - alto / 2, zc + ancho / 2 + m], 'maderaOscura'));
  visual.push(caja([xa, y - alto / 2, zc - ancho / 2 - m], [CINE.x1, y + alto / 2, zc - ancho / 2], 'maderaOscura'));
  visual.push(caja([xa, y - alto / 2, zc + ancho / 2], [CINE.x1, y + alto / 2, zc + ancho / 2 + m], 'maderaOscura'));
  // Cortinas a los lados.
  visual.push(caja([CINE.x1 - 0.45, 0, CINE.z0], [CINE.x1 - 0.25, CINE.alto, zc - ancho / 2 - m], 'tela'));
  visual.push(caja([CINE.x1 - 0.45, 0, zc + ancho / 2 + m], [CINE.x1 - 0.25, CINE.alto, CINE.z1], 'tela'));
  colision.push(caja([CINE.x1 - 0.45, 0, CINE.z0], [CINE.x1, CINE.alto, CINE.z1], 'tela'));
  // Jambas y dintel del arco de entrada.
  const pz = CINE.puerta;
  for (const z of [pz.z0, pz.z1 - 0.12]) visual.push(caja([X - 0.06, 0, z], [X + P + 0.06, pz.alto, z + 0.12], 'maderaOscura'));
  visual.push(caja([X - 0.06, pz.alto - 0.14, pz.z0], [X + P + 0.06, pz.alto, pz.z1], 'maderaOscura'));
  return { visual, colision };
}

export interface Columna {
  x: number;
  z: number;
  alto: number;
  radio: number;
  /** Las que suben hasta la bóveda y llevan el capitel de palma modelado. */
  gigante?: boolean;
}

/** Radio del fuste para el que se modeló el capitel de palma (scripts/blender/modelar.py). */
export const RADIO_CAPITEL = 0.9;
/** Alto de ese capitel a tamaño original (m). */
export const ALTO_CAPITEL = 2.35;
/** Radio de las cuatro columnas grandes. Eran de 0,9 m y se comían la nave: se pidió hacerlas más pequeñas. */
export const RADIO_GIGANTE = 0.55;

/** Columnas: seis sostienen la entreplanta y cuatro grandes llegan al techo. */
export function columnas(): Columna[] {
  const out: Columna[] = [];
  for (const x of [-10.4, -6.5, -2.6, 2.6, 6.5, 10.4]) out.push({ x, z: ZE - 0.45, alto: E - MEDIDAS.grosorForjado, radio: 0.24 });
  // Orden gigante: cuatro columnas que suben hasta la bóveda, bajo los arcos fajones.
  for (const x of [-5.5, 5.5]) for (const z of [2, 6]) out.push({ x, z, alto: alturaBoveda(x) - 0.25, radio: RADIO_GIGANTE, gigante: true });
  return out;
}

export interface Mesa {
  x: number;
  z: number;
  /** Tamaño del tablero en X y en Z. */
  ancho: number;
  largo: number;
  alto: number;
}

export function mesas(): Mesa[] {
  return [
    { x: -8.2, z: 0.3, ancho: 1, largo: 2.6, alto: 0.8 },
    { x: 8.2, z: 0.3, ancho: 1, largo: 2.6, alto: 0.8 },
  ];
}

/** Silla de lectura: asiento cuadrado de este lado, a esta altura, con respaldo. */
export const SILLA = { lado: 0.44, alto: 0.46, respaldo: 0.95 };

/** Sillas de las mesas de lectura: dos a cada lado largo, mirando al tablero. */
export function sillas(): { x: number; z: number; /** +1 o -1: hacia qué lado de X queda la mesa. */ hacia: number }[] {
  const out: { x: number; z: number; hacia: number }[] = [];
  for (const t of mesas()) for (const lado of [-1, 1]) for (const dz of [-0.7, 0.7]) out.push({ x: t.x + lado * (t.ancho / 2 + 0.34), z: t.z + dz, hacia: -lado });
  return out;
}

export interface Asiento {
  /** Centro del asiento, a la altura de su tapa. */
  pos: [number, number, number];
  /** Hacia dónde mira quien se sienta (en planta, X y Z). */
  hacia: [number, number];
  /** Dónde queda de pie quien se levanta (centro de la cápsula). */
  salida: [number, number, number];
  nombre: string;
}

/** Sitios donde uno se puede sentar: sillas de las mesas, banco de la exedra y bancos del cine. */
export function asientos(): Asiento[] {
  const out: Asiento[] = [];
  const DE_PIE = 1;
  for (const s of sillas()) out.push({ pos: [s.x, SILLA.alto, s.z], hacia: [s.hacia, 0], salida: [s.x - s.hacia * 0.75, DE_PIE, s.z], nombre: 'Silla' });
  const [cx, cz] = centroHornacina(EXEDRA);
  const r = EXEDRA.radio - BANCO_EXEDRA.fondo / 2;
  for (const grados of [-62, -22, 22, 62]) {
    const t = (grados * Math.PI) / 180;
    const [dx, dz] = [EXEDRA.lado * Math.cos(t), Math.sin(t)];
    out.push({ pos: [cx + dx * r, BANCO_EXEDRA.alto, cz + dz * r], hacia: [-dx, -dz], salida: [cx + dx * (r - 0.85), DE_PIE, cz + dz * (r - 0.85)], nombre: 'Banco' });
  }
  for (const x of [16.2, 18.4, 20.6]) {
    for (const [za, zb] of [[CINE.z0 + 0.7, CINE.puerta.z0 - 0.1], [CINE.puerta.z1 + 0.1, CINE.z1 - 0.7]] as const) {
      const n = Math.floor((zb - za) / 0.9);
      for (let i = 0; i < n; i++) {
        const z = za + ((i + 0.5) * (zb - za)) / n;
        out.push({ pos: [x + 0.28, 0.5, z], hacia: [1, 0], salida: [x + 1.05, DE_PIE, z], nombre: 'Banco del cine' });
      }
    }
  }
  return out;
}

export function piezasMesas(): { visual: Caja[]; colision: Caja[] } {
  const visual: Caja[] = [];
  const colision: Caja[] = [];
  for (const s of sillas()) {
    const m = SILLA.lado / 2;
    // El respaldo queda del lado contrario a la mesa.
    const xr = s.x - s.hacia * m;
    visual.push(caja([s.x - m, SILLA.alto - 0.05, s.z - m], [s.x + m, SILLA.alto, s.z + m], 'madera'));
    visual.push(caja([Math.min(xr, xr + s.hacia * 0.04), SILLA.alto + 0.18, s.z - m], [Math.max(xr, xr + s.hacia * 0.04), SILLA.respaldo, s.z + m], 'madera'));
    for (const px of [s.x - m, s.x + m - 0.05]) {
      for (const pz of [s.z - m, s.z + m - 0.05]) {
        // Las patas de atrás suben hasta lo alto del respaldo.
        const atras = Math.abs(px + 0.025 - xr) < 0.06;
        visual.push(caja([px, 0, pz], [px + 0.05, atras ? SILLA.respaldo : SILLA.alto - 0.05, pz + 0.05], 'maderaOscura'));
      }
    }
    colision.push(caja([s.x - m, 0, s.z - m], [s.x + m, SILLA.alto, s.z + m], 'madera'));
  }
  for (const t of mesas()) {
    const [x0, x1, z0, z1] = [t.x - t.ancho / 2, t.x + t.ancho / 2, t.z - t.largo / 2, t.z + t.largo / 2];
    visual.push(caja([x0, t.alto - 0.07, z0], [x1, t.alto, z1], 'madera'));
    for (const [px, pz] of [[x0 + 0.06, z0 + 0.06], [x1 - 0.16, z0 + 0.06], [x0 + 0.06, z1 - 0.16], [x1 - 0.16, z1 - 0.16]]) {
      visual.push(caja([px, 0, pz], [px + 0.1, t.alto - 0.07, pz + 0.1], 'maderaOscura'));
    }
    colision.push(caja([x0, 0, z0], [x1, t.alto, z1], 'madera'));
  }
  return { visual, colision };
}

export interface Vela {
  /** Base de la vela. */
  pos: [number, number, number];
  alto: number;
}

export interface PuntoDeLuz {
  pos: [number, number, number];
  intensidad: number;
  distancia: number;
}

/** Lámparas colgantes (aros de bronce con velas) y candelabros de pie. */
export function iluminacion(): { bronce: Caja[]; velas: Vela[]; luces: PuntoDeLuz[]; colision: Caja[] } {
  const bronce: Caja[] = [];
  const velas: Vela[] = [];
  const colision: Caja[] = [];
  const b = (min: [number, number, number], max: [number, number, number]) => caja(min, max, 'barandilla');

  // Grandes lámparas de aro, colgadas de la bóveda con cadenas largas.
  const colgantes: { x: number; y: number; z: number; r: number; n: number; r2?: number; n2?: number; luz: boolean; techo?: number; intensidad?: number; distancia?: number }[] = [
    { x: 0, y: 10.5, z: 4.2, r: 2, n: 18, r2: 1.15, n2: 10, luz: true },
    { x: -8.8, y: 9.4, z: 4, r: 1.2, n: 12, luz: true },
    { x: 8.8, y: 9.4, z: 4, r: 1.2, n: 12, luz: true },
    { x: 0, y: 11.5, z: -6, r: 1.5, n: 14, r2: 0.85, n2: 8, luz: false },
    // Lamparilla de la exedra, colgada de su media cúpula.
    { x: X + P + 0.95, y: 2.45, z: EXEDRA.z, r: 0.38, n: 6, luz: true, techo: EXEDRA.jamba + Math.sqrt(EXEDRA.radio ** 2 - 0.95 ** 2), intensidad: 11, distancia: 9 },
  ];
  for (const l of colgantes) {
    const aros = [{ r: l.r, y: l.y, n: l.n }, ...(l.r2 && l.n2 ? [{ r: l.r2, y: l.y + 0.7, n: l.n2 }] : [])];
    const altoTirante = l.r * 0.9 + (l.r2 ? 0.7 : 0);
    bronce.push(b([l.x - 0.02, l.y + altoTirante, l.z - 0.02], [l.x + 0.02, l.techo ?? alturaBoveda(l.x), l.z + 0.02]));
    bronce.push(b([l.x - 0.09, l.y + altoTirante - 0.06, l.z - 0.09], [l.x + 0.09, l.y + altoTirante + 0.1, l.z + 0.09]));
    for (const aro of aros) {
      const seg = 24;
      const largo = 2 * aro.r * Math.sin(Math.PI / seg) + 0.02;
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        bronce.push({ centro: [l.x + Math.cos(a) * aro.r, aro.y, l.z + Math.sin(a) * aro.r], tamano: [0.06, 0.09, largo], rotY: -a, material: 'barandilla' });
      }
      // Tirantes desde el aro hasta la cadena.
      const sube = l.y + altoTirante - aro.y;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        bronce.push({ centro: [l.x + (Math.cos(a) * aro.r) / 2, aro.y + sube / 2, l.z + (Math.sin(a) * aro.r) / 2], tamano: [0.014, Math.hypot(aro.r, sube), 0.014], rotY: Math.atan2(-Math.cos(a), -Math.sin(a)), rotX: Math.atan2(aro.r, sube), material: 'barandilla' });
      }
      for (let i = 0; i < aro.n; i++) {
        const a = ((i + 0.5) / aro.n) * Math.PI * 2;
        velas.push({ pos: [l.x + Math.cos(a) * aro.r, aro.y + 0.045, l.z + Math.sin(a) * aro.r], alto: 0.2 });
      }
    }
  }

  // Candelabros de pie: fuste, base, plato y tres velas.
  const pies: [number, number, number][] = [
    [-1.95, 0, 4.7], [1.95, 0, 4.7],
    [-10.6, 0, 8.6], [10.6, 0, 8.6],
    [-8.6, 0, -5.2], [8.6, 0, -5.2], [0, 0, -6.2],
    [-9.2, E, -3.0], [9.2, E, -3.0], [-3.4, E, -3.0], [3.4, E, -3.0],
    [13.4, 0, CINE.z0 + 0.7], [13.4, 0, CINE.z1 - 0.7],
    // A los lados de la estatua del ábside.
    [-X - P - 0.8, 0, ABSIDE.z - 2.6], [-X - P - 0.8, 0, ABSIDE.z + 2.6],
  ];
  for (const [x, y, z] of pies) {
    bronce.push(b([x - 0.16, y, z - 0.16], [x + 0.16, y + 0.04, z + 0.16]));
    bronce.push(b([x - 0.025, y, z - 0.025], [x + 0.025, y + 1.45, z + 0.025]));
    bronce.push(b([x - 0.2, y + 1.45, z - 0.03], [x + 0.2, y + 1.48, z + 0.03]));
    bronce.push(b([x - 0.03, y + 1.45, z - 0.2], [x + 0.03, y + 1.48, z + 0.2]));
    velas.push({ pos: [x - 0.17, y + 1.48, z], alto: 0.2 }, { pos: [x + 0.17, y + 1.48, z], alto: 0.2 }, { pos: [x, y + 1.48, z + 0.17], alto: 0.26 });
    colision.push(caja([x - 0.12, y, z - 0.12], [x + 0.12, y + 1.5, z + 0.12], 'barandilla'));
  }
  // Velas sobre las mesas.
  for (const t of mesas()) {
    velas.push({ pos: [t.x - 0.25, t.alto, t.z - t.largo / 2 + 0.3], alto: 0.18 }, { pos: [t.x + 0.2, t.alto, t.z + t.largo / 2 - 0.35], alto: 0.13 });
  }

  velas.push(...capilla().velas);

  // Pocas luces de verdad (son lo caro de dibujar); las llamas son solo decoración.
  const luces: PuntoDeLuz[] = [
    ...colgantes.filter((l) => l.luz).map((l): PuntoDeLuz => ({ pos: [l.x, l.y - 0.4, l.z], intensidad: l.intensidad ?? (l.n + (l.n2 ?? 0)) * 7, distancia: l.distancia ?? 30 })),
    { pos: [-6.5, 2.7, -5.6], intensidad: 18, distancia: 11 },
    { pos: [6.5, 2.7, -5.6], intensidad: 18, distancia: 11 },
    { pos: [0, 2.7, -6.8], intensidad: 12, distancia: 10 },
    { pos: [-6, 6.5, -4.6], intensidad: 14, distancia: 12 },
    { pos: [6, 6.5, -4.6], intensidad: 14, distancia: 12 },
    { pos: [14.2, 2.6, (CINE.z0 + CINE.z1) / 2], intensidad: 7, distancia: 12 },
    { pos: [-X - P - 0.8, 2, ABSIDE.z - 2.6], intensidad: 15, distancia: 11 },
    { pos: [-X - P - 0.8, 2, ABSIDE.z + 2.6], intensidad: 15, distancia: 11 },
    // Capilla: las velas del altar y una luz general para que se vean los cuadros.
    { pos: [CAPILLA.x0 + 1.5, 2.2, (CAPILLA.z0 + CAPILLA.z1) / 2], intensidad: 16, distancia: 10 },
    { pos: [(CAPILLA.x0 + CAPILLA.x1) / 2 + 1, 3.9, (CAPILLA.z0 + CAPILLA.z1) / 2], intensidad: 16, distancia: 10 },
    // Sala de ajedrez: una luz sobre el tablero y otra hacia la puerta.
    { pos: [AJEDREZ.tablero.x, 3.4, AJEDREZ.tablero.z], intensidad: 22, distancia: 10 },
    { pos: [0, 3.6, AJEDREZ.z1 - 1.6], intensidad: 9, distancia: 8 },
  ];
  return { bronce, velas, luces, colision };
}

/** Rollos de papiro sobre las mesas (decoración): centro, largo, radio y giro. */
export function rollos(): { pos: [number, number, number]; largo: number; radio: number; rotY: number }[] {
  const out: { pos: [number, number, number]; largo: number; radio: number; rotY: number }[] = [];
  mesas().forEach((t, k) => {
    // Un montón en pirámide y un par sueltos.
    const z0 = t.z + (k ? -0.4 : 0.35);
    const r = 0.035;
    for (const [dx, dy] of [[-2, 0], [0, 0], [2, 0], [-1, 1.73], [1, 1.73], [0, 3.46]]) {
      out.push({ pos: [t.x + 0.12 + dx * r, t.alto + r + dy * r, z0], largo: 0.34, radio: r, rotY: 0 });
    }
    out.push({ pos: [t.x - 0.2, t.alto + 0.03, t.z + (k ? 0.5 : -0.5)], largo: 0.3, radio: 0.03, rotY: 0.7 });
    out.push({ pos: [t.x + 0.1, t.alto + 0.03, t.z + (k ? 0.85 : -0.85)], largo: 0.32, radio: 0.03, rotY: -0.4 });
  });
  // Los nichos del muro, llenos: rollos apilados con la boca hacia la sala.
  let semilla = 0;
  const azar = () => {
    const v = Math.sin(++semilla * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  for (const n of nichos()) {
    const largo = Math.min(n.fondo - 0.06, 0.34);
    const lz = -n.fondo + 0.03 + largo / 2;
    const rotY = n.muro === 'izquierdo' || n.muro === 'derecho' ? 0 : Math.PI / 2;
    for (let i = 0; i <= n.baldas; i++) {
      const base = (i * n.alto) / (n.baldas + 1) + (i ? 0.02 : 0);
      const r = 0.06 + azar() * 0.02;
      const porFila = Math.floor((n.ancho - 0.08) / (2 * r));
      const filas = 2 + Math.floor(azar() * 2);
      for (let f = 0; f < filas; f++) {
        const cuantos = porFila - f;
        for (let j = 0; j < cuantos; j++) {
          // En la fila de arriba falta alguno: los que se han llevado a leer.
          if (f === filas - 1 && azar() < 0.2) continue;
          const lx = (j - (cuantos - 1) / 2) * 2 * r;
          const pos = enMuro(n.muro, n.a, n.y, [lx, base + r + f * r * 1.732, lz], [lx, base + r + f * r * 1.732, lz], 'madera').centro;
          out.push({ pos, largo: largo * (0.86 + azar() * 0.14), radio: r - 0.003, rotY });
        }
      }
    }
  }
  return out;
}

/** Marco de mármol, cajón del fondo y baldas de cada nicho. Solo se ven: la colisión usa el muro macizo. */
export function cajasNichos(): Caja[] {
  const out: Caja[] = [];
  for (const n of nichos()) {
    const w = n.ancho / 2;
    const c = (min: [number, number, number], max: [number, number, number], mat: Material) => out.push(enMuro(n.muro, n.a, n.y, min, max, mat));
    // Si el nicho es más hondo que el muro, sus paredes siguen por detrás.
    if (n.fondo > P) {
      c([-w - 0.05, -0.05, -n.fondo - 0.05], [w + 0.05, n.alto + 0.05, -n.fondo], 'pared');
      c([-w - 0.05, -0.05, -n.fondo], [-w, n.alto + 0.05, -P], 'pared');
      c([w, -0.05, -n.fondo], [w + 0.05, n.alto + 0.05, -P], 'pared');
      c([-w, -0.05, -n.fondo], [w, 0, -P], 'pared');
      c([-w, n.alto, -n.fondo], [w, n.alto + 0.05, -P], 'pared');
    }
    // Marco: alféizar, dintel y jambas.
    c([-w - 0.14, -0.1, -0.03], [w + 0.14, 0, 0.1], 'peldano');
    c([-w - 0.14, n.alto, -0.03], [w + 0.14, n.alto + 0.13, 0.08], 'peldano');
    c([-w - 0.09, 0, -0.03], [-w, n.alto, 0.05], 'peldano');
    c([w, 0, -0.03], [w + 0.09, n.alto, 0.05], 'peldano');
    for (let i = 1; i <= n.baldas; i++) {
      const y = (i * n.alto) / (n.baldas + 1);
      c([-w, y - 0.02, -n.fondo], [w, y + 0.02, -0.03], 'maderaOscura');
    }
  }
  return out;
}

/** Lo sólido del ábside y de la exedra: muro curvo (a tramos), banco corrido y pedestal de la estatua. */
export function colisionHornacinas(): Caja[] {
  const out: Caja[] = [];
  const arco = (h: Hornacina, radio: number, grosor: number, alto: number, n: number, material: Material) => {
    const [cx, cz] = centroHornacina(h);
    for (let i = 0; i < n; i++) {
      const t = -Math.PI / 2 + ((i + 0.5) / n) * Math.PI;
      out.push({
        centro: [cx + h.lado * Math.cos(t) * radio, alto / 2, cz + Math.sin(t) * radio],
        tamano: [grosor, alto, 2 * (radio + grosor / 2) * Math.tan(Math.PI / (2 * n)) + 0.02],
        // El grosor (eje X de la caja) apunta hacia fuera del semicírculo.
        rotY: Math.atan2(-Math.sin(t), h.lado * Math.cos(t)),
        material,
      });
    }
  };
  // El suelo de cada nicho (el de la nave se acaba en el muro).
  for (const h of [ABSIDE, EXEDRA]) {
    const [cx, cz] = centroHornacina(h);
    const x1 = cx + h.lado * (h.radio + 0.3);
    out.push(caja([Math.min(cx, x1), -0.2, cz - h.radio - 0.3], [Math.max(cx, x1), 0, cz + h.radio + 0.3], 'suelo'));
  }
  arco(ABSIDE, ABSIDE.radio + 0.15, 0.3, 3.2, 12, 'pared');
  arco(EXEDRA, EXEDRA.radio + 0.15, 0.3, 3.2, 8, 'pared');
  arco(EXEDRA, EXEDRA.radio - BANCO_EXEDRA.fondo / 2, BANCO_EXEDRA.fondo, BANCO_EXEDRA.alto, 8, 'peldano');
  const [cx, cz] = centroHornacina(ABSIDE);
  // Pedestal redondo: cuatro cajas cruzadas que juntas hacen un octógono.
  const r = PEDESTAL_ABSIDE.radio + 0.1;
  for (let i = 0; i < 4; i++) out.push({ centro: [cx + ABSIDE.lado * PEDESTAL_ABSIDE.dentro, 1.5, cz], tamano: [2 * r, 3, 2 * r * Math.tan(Math.PI / 8)], rotY: (i * Math.PI) / 4, material: 'peldano' });
  return out;
}

// ---------------------------------------------------------------------------
// Adornos: estatuas, bustos y vasijas (modelos de public/modelos) y ánforas.

export type Modelo = 'gothic_statue' | 'lion_head' | 'marble_bust_01' | 'horse_head' | 'antique_ceramic_vase_01' | 'brass_vase_01' | 'ceramic_pot';

export interface Pieza {
  modelo: Modelo;
  /** Posición de la base. */
  pos: [number, number, number];
  rotY: number;
  /** Altura a la que se escala (m). Sin indicar, tamaño original. */
  alto?: number;
  /** Pieza muy ampliada: usa las texturas de más detalle. */
  detalle?: boolean;
}

export interface Anfora {
  pos: [number, number, number];
  rotY: number;
  alto: number;
}

export function adornos(): { piezas: Pieza[]; anforas: Anfora[]; pedestales: Caja[]; colision: Caja[] } {
  const piezas: Pieza[] = [];
  const pedestales: Caja[] = [];
  const colision: Caja[] = [];
  /** Pedestal de mármol (zócalo, fuste y cornisa) con una pieza encima. */
  const sobrePedestal = (modelo: Modelo, x: number, z: number, rotY: number, altoPedestal: number, lado: number, alto?: number) => {
    pedestales.push(
      { centro: [x, 0.06, z], tamano: [lado + 0.16, 0.12, lado + 0.16], material: 'peldano' },
      { centro: [x, altoPedestal / 2, z], tamano: [lado, altoPedestal - 0.2, lado], material: 'peldano' },
      { centro: [x, altoPedestal - 0.05, z], tamano: [lado + 0.12, 0.1, lado + 0.12], material: 'peldano' },
    );
    piezas.push({ modelo, pos: [x, altoPedestal, z], rotY, alto });
    colision.push({ centro: [x, 1.2, z], tamano: [lado + 0.16, 2.4, lado + 0.16], material: 'peldano' });
  };
  // Dos leones guardan el arranque de la escalera, mirando a quien entra.
  sobrePedestal('lion_head', -3.4, 4.3, 0, 1.15, 0.72, 0.95);
  sobrePedestal('lion_head', 3.4, 4.3, 0, 1.15, 0.72, 0.95);
  // La estatua grande preside el ábside desde su pedestal redondo, mirando a la nave.
  const [ax, az] = centroHornacina(ABSIDE);
  piezas.push({ modelo: 'gothic_statue', pos: [ax + ABSIDE.lado * PEDESTAL_ABSIDE.dentro, PEDESTAL_ABSIDE.alto, az], rotY: (-ABSIDE.lado * Math.PI) / 2, alto: 3.8, detalle: true });
  // Bustos delante de las columnas grandes, mirando al pasillo central. El paso entre
  // columnas queda libre: es el eje que cruza la nave, del ábside al arco del cine.
  sobrePedestal('marble_bust_01', -5.5, 8.1, Math.PI / 2, 1.2, 0.46, 0.72);
  sobrePedestal('marble_bust_01', 5.5, 8.1, -Math.PI / 2, 1.2, 0.46, 0.72);
  // Cabezas de caballo en los laterales.
  sobrePedestal('horse_head', -8.6, 6.6, Math.PI / 2, 1.1, 0.46, 0.62);
  sobrePedestal('horse_head', 8.6, 6.6, -Math.PI / 2, 1.1, 0.46, 0.62);
  // Bustos en la entreplanta, junto a la barandilla.
  const ye = MEDIDAS.alturaEntreplanta;
  for (const x of [-4.6, 4.6]) {
    pedestales.push({ centro: [x, ye + 0.5, -3.1], tamano: [0.46, 1, 0.46], material: 'peldano' }, { centro: [x, ye + 1.03, -3.1], tamano: [0.58, 0.08, 0.58], material: 'peldano' });
    piezas.push({ modelo: 'marble_bust_01', pos: [x, ye + 1.07, -3.1], rotY: Math.PI, alto: 0.72 });
    colision.push({ centro: [x, ye + 1, -3.1], tamano: [0.6, 2, 0.6], material: 'peldano' });
  }
  // Vasijas sobre las mesas de lectura y en el suelo.
  const [m1, m2] = mesas();
  piezas.push(
    { modelo: 'antique_ceramic_vase_01', pos: [m1.x + 0.1, m1.alto, m1.z + 0.95], rotY: 0.6 },
    { modelo: 'brass_vase_01', pos: [m2.x - 0.1, m2.alto, m2.z - 0.95], rotY: 1.9, alto: 0.5 },
    { modelo: 'ceramic_pot', pos: [2.15, 0, 2.15], rotY: 0.4 },
    { modelo: 'ceramic_pot', pos: [-10.7, 0, -1.2], rotY: 2.1 },
  );
  colision.push({ centro: [2.15, 0.3, 2.15], tamano: [0.6, 0.6, 0.6], material: 'peldano' }, { centro: [-10.7, 0.3, -1.2], tamano: [0.6, 0.6, 0.6], material: 'peldano' });
  // Ánforas: en fila a los lados de la escalera y en los rincones.
  const anforas: Anfora[] = [];
  const grupo = (lista: [number, number, number][]) => {
    for (const [x, z, alto] of lista) anforas.push({ pos: [x, 0, z], rotY: (x * 7.3 + z * 3.1) % (Math.PI * 2), alto });
  };
  grupo([
    [-1.75, 1.3, 1.05],
    [-1.8, 0.55, 0.9],
    [-1.7, -0.2, 1.1],
    [-2.25, 0.9, 0.75],
    [1.75, 0.9, 1.1],
    [1.8, 0.1, 0.95],
    [1.72, -0.7, 1.05],
    [-11.25, -9.25, 1.15],
    [11.25, -9.25, 1.15],
    [-11.45, 9.7, 1.1],
    [11.2, 9.25, 1.1],
    [10.9, -1.3, 1],
    [10.5, -0.95, 0.8],
  ]);
  for (const lado of [-1, 1]) colision.push({ centro: [lado * 1.85, 0.5, 0.3], tamano: [0.75, 1, 2.6], material: 'peldano' });
  for (const a of anforas.slice(7)) colision.push({ centro: [a.pos[0], 0.5, a.pos[2]], tamano: [0.5, 1, 0.5], material: 'peldano' });
  return { piezas, anforas, pedestales, colision };
}

// ---------------------------------------------------------------------------
// Piezas modeladas en Blender (scripts/blender/modelar.py → public/modelos/taller).

export type PiezaTaller = 'armario_rollos' | 'esfera_armilar' | 'atril' | 'escalera' | 'capitel';

export interface Colocada {
  modelo: PiezaTaller;
  pos: [number, number, number];
  rotY: number;
  escala?: number;
}

/** Centro del medallón de mármol del suelo, entre la entrada y la escalera. */
export const MEDALLON = { x: 0, z: 6.55, radio: 2.3 };

/** Atril del catálogo de vídeos: en la nave, junto al arco del cine. Quien lo lee mira hacia el cine. */
export const ATRIL_CINE: { pos: [number, number, number]; libro: [number, number, number] } = { pos: [X - 1.15, 0, CINE.puerta.z1 + 0.75], libro: [X - 1.15, 1.15, CINE.puerta.z1 + 0.75] };

export function taller(): { piezas: Colocada[]; cajas: Caja[]; colision: Caja[] } {
  const piezas: Colocada[] = [];
  const cajas: Caja[] = [];
  const colision: Caja[] = [];
  // Armarios de rollos, de espaldas dos a dos, bajo la entreplanta.
  for (const x of [-4.6, 4.6]) {
    piezas.push({ modelo: 'armario_rollos', pos: [x, 0, -6.05], rotY: 0 }, { modelo: 'armario_rollos', pos: [x, 0, -6.55], rotY: Math.PI });
    colision.push({ centro: [x, 1.2, -6.3], tamano: [2.4, 2.4, 1.05], material: 'madera' });
  }
  // Esferas armilares sobre una grada de mármol.
  for (const [x, z] of [
    [-8.6, 8.5],
    [8.6, 8.5],
  ]) {
    cajas.push({ centro: [x, 0.07, z], tamano: [0.95, 0.14, 0.95], material: 'peldano' }, { centro: [x, 0.19, z], tamano: [0.76, 0.1, 0.76], material: 'peldano' });
    piezas.push({ modelo: 'esfera_armilar', pos: [x, 0.24, z], rotY: x < 0 ? 0.5 : -0.9 });
    colision.push({ centro: [x, 1, z], tamano: [0.95, 2, 0.95], material: 'peldano' });
  }
  // Atriles a los lados de la entrada, con el lector mirando hacia el centro.
  for (const lado of [-1, 1]) {
    piezas.push({ modelo: 'atril', pos: [lado * 2.9, 0, 8.1], rotY: (-lado * Math.PI) / 2 });
    colision.push({ centro: [lado * 2.9, 0.7, 8.1], tamano: [0.6, 1.4, 0.7], material: 'madera' });
  }
  // Atril con el catálogo de vídeos, a la entrada del cine.
  piezas.push({ modelo: 'atril', pos: ATRIL_CINE.pos, rotY: -Math.PI / 2 });
  colision.push({ centro: [ATRIL_CINE.pos[0], 0.7, ATRIL_CINE.pos[2]], tamano: [0.7, 1.4, 0.6], material: 'madera' });
  // Escaleras de mano apoyadas en las estanterías (el modelo se inclina hacia -Z).
  piezas.push({ modelo: 'escalera', pos: [-3, 0, -8.96], rotY: 0, escala: 0.8 }, { modelo: 'escalera', pos: [-10.96, 0, -4], rotY: Math.PI / 2, escala: 0.8 }, { modelo: 'escalera', pos: [7, 0, 8.96], rotY: Math.PI, escala: 0.8 });
  colision.push({ centro: [-3, 0.6, -9.2], tamano: [0.6, 1.2, 0.6], material: 'madera' }, { centro: [-11.2, 0.6, -4], tamano: [0.6, 1.2, 0.6], material: 'madera' }, { centro: [7, 0.6, 9.2], tamano: [0.6, 1.2, 0.6], material: 'madera' });
  // Capiteles de palma sobre las cuatro columnas gigantes.
  // El capitel se encoge con el fuste para que siga encajando.
  for (const c of columnas()) {
    if (!c.gigante) continue;
    const escala = c.radio / RADIO_CAPITEL;
    piezas.push({ modelo: 'capitel', pos: [c.x, c.alto - ALTO_CAPITEL * escala, c.z], rotY: 0, escala });
  }
  return { piezas, cajas, colision };
}
