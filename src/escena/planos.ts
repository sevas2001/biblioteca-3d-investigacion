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

/** Estructura fija: suelos, paredes, techo y forjado de la entreplanta. */
export function estructura(): Caja[] {
  return [
    caja([-X - P, -0.2, -Z - P], [X + P, 0, Z + P], 'suelo'),
    caja([-X, E - MEDIDAS.grosorForjado, -Z], [X, E, ZE], 'tarima'),
    caja([-X - P, 0, -Z - P], [X + P, HM, -Z], 'pared'),
    caja([-X - P, 0, Z], [X + P, HM, Z + P], 'pared'),
    caja([-X - P, 0, -Z], [-X, HM, Z], 'pared'),
    // Pared derecha, con el arco de entrada a la sala de cine.
    caja([X, 0, -Z], [X + P, HM, CINE.puerta.z0], 'pared'),
    caja([X, 0, CINE.puerta.z1], [X + P, HM, Z], 'pared'),
    caja([X, CINE.puerta.alto, CINE.puerta.z0], [X + P, HM, CINE.puerta.z1], 'pared'),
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
  for (const z of fila(-Z + 0.5, Z - 0.5)) {
    // El arco de la sala de cine ocupa el sitio de una estantería.
    if (z + est.ancho / 2 > CINE.puerta.z0 + 1e-6 && z - est.ancho / 2 < CINE.puerta.z1 - 1e-6) continue;
    out.push({ x: X - m, y: 0, z, rotY: -Math.PI / 2, planta: 0, pared: 'derecha' });
  }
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
}

/** Columnas: seis sostienen la entreplanta y cuatro grandes llegan al techo. */
export function columnas(): Columna[] {
  const out: Columna[] = [];
  for (const x of [-10.4, -6.5, -2.6, 2.6, 6.5, 10.4]) out.push({ x, z: ZE - 0.45, alto: E - MEDIDAS.grosorForjado, radio: 0.24 });
  // Orden gigante: cuatro columnas que suben hasta la bóveda, bajo los arcos fajones.
  for (const x of [-5.5, 5.5]) for (const z of [2, 6]) out.push({ x, z, alto: alturaBoveda(x) - 0.25, radio: 0.9 });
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
    { x: -8.4, z: 4.6, ancho: 1, largo: 2.6, alto: 0.8 },
    { x: 8.2, z: 0.3, ancho: 1, largo: 2.6, alto: 0.8 },
  ];
}

export function piezasMesas(): { visual: Caja[]; colision: Caja[] } {
  const visual: Caja[] = [];
  const colision: Caja[] = [];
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
  const colgantes: { x: number; y: number; z: number; r: number; n: number; r2?: number; n2?: number; luz: boolean }[] = [
    { x: 0, y: 10.5, z: 4.2, r: 2, n: 18, r2: 1.15, n2: 10, luz: true },
    { x: -8.8, y: 9.4, z: 4, r: 1.2, n: 12, luz: true },
    { x: 8.8, y: 9.4, z: 4, r: 1.2, n: 12, luz: true },
    { x: 0, y: 11.5, z: -6, r: 1.5, n: 14, r2: 0.85, n2: 8, luz: false },
  ];
  for (const l of colgantes) {
    const aros = [{ r: l.r, y: l.y, n: l.n }, ...(l.r2 && l.n2 ? [{ r: l.r2, y: l.y + 0.7, n: l.n2 }] : [])];
    const altoTirante = l.r * 0.9 + (l.r2 ? 0.7 : 0);
    bronce.push(b([l.x - 0.02, l.y + altoTirante, l.z - 0.02], [l.x + 0.02, alturaBoveda(l.x), l.z + 0.02]));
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

  // Pocas luces de verdad (son lo caro de dibujar); las llamas son solo decoración.
  const luces: PuntoDeLuz[] = [
    ...colgantes.filter((l) => l.luz).map((l): PuntoDeLuz => ({ pos: [l.x, l.y - 0.4, l.z], intensidad: (l.n + (l.n2 ?? 0)) * 7, distancia: 30 })),
    { pos: [-6.5, 2.7, -5.6], intensidad: 18, distancia: 11 },
    { pos: [6.5, 2.7, -5.6], intensidad: 18, distancia: 11 },
    { pos: [0, 2.7, -6.8], intensidad: 12, distancia: 10 },
    { pos: [-6, 6.5, -4.6], intensidad: 14, distancia: 12 },
    { pos: [6, 6.5, -4.6], intensidad: 14, distancia: 12 },
    { pos: [14.2, 2.6, (CINE.z0 + CINE.z1) / 2], intensidad: 7, distancia: 12 },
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
  return out;
}

// ---------------------------------------------------------------------------
// Adornos: estatuas, bustos y vasijas (modelos de public/modelos) y ánforas.

export type Modelo = 'gothic_statue' | 'marble_bust_01' | 'horse_head' | 'antique_ceramic_vase_01' | 'brass_vase_01' | 'ceramic_pot';

export interface Pieza {
  modelo: Modelo;
  /** Posición de la base. */
  pos: [number, number, number];
  rotY: number;
  /** Altura a la que se escala (m). Sin indicar, tamaño original. */
  alto?: number;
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
  // Dos estatuas guardan el arranque de la escalera, mirando a quien entra.
  sobrePedestal('gothic_statue', -3.4, 4.3, 0, 0.5, 0.95);
  sobrePedestal('gothic_statue', 3.4, 4.3, 0, 0.5, 0.95);
  // Bustos entre las columnas grandes, mirando al pasillo central.
  sobrePedestal('marble_bust_01', -5.5, 4.1, Math.PI / 2, 1.2, 0.46, 0.72);
  sobrePedestal('marble_bust_01', 5.5, 4.1, -Math.PI / 2, 1.2, 0.46, 0.72);
  // Cabezas de caballo en los laterales.
  sobrePedestal('horse_head', -8.6, 1.2, Math.PI / 2, 1.1, 0.46, 0.62);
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
    [-11.2, 9.25, 1.1],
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
    [-8.6, 7.3],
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
  // Escaleras de mano apoyadas en las estanterías (el modelo se inclina hacia -Z).
  piezas.push({ modelo: 'escalera', pos: [-3, 0, -8.96], rotY: 0, escala: 0.8 }, { modelo: 'escalera', pos: [-10.96, 0, 1], rotY: Math.PI / 2, escala: 0.8 }, { modelo: 'escalera', pos: [7, 0, 8.96], rotY: Math.PI, escala: 0.8 });
  colision.push({ centro: [-3, 0.6, -9.2], tamano: [0.6, 1.2, 0.6], material: 'madera' }, { centro: [-11.2, 0.6, 1], tamano: [0.6, 1.2, 0.6], material: 'madera' }, { centro: [7, 0.6, 9.2], tamano: [0.6, 1.2, 0.6], material: 'madera' });
  // Capiteles de palma sobre las cuatro columnas gigantes.
  for (const c of columnas()) if (c.radio >= 0.8) piezas.push({ modelo: 'capitel', pos: [c.x, c.alto - 2.35, c.z], rotY: 0 });
  return { piezas, cajas, colision };
}
