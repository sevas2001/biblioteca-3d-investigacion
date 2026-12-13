/**
 * El robot bibliotecario (lo pilota un gato): qué hace y por dónde va, como datos puros.
 *
 * Es autónomo y siempre hace la misma ronda: recorre la planta baja pasando el plumero
 * y colocando libros, entra a la capilla, sube en su ascensor a la entreplanta, la
 * recorre y vuelve a bajar. Todo sale de `estadoRobot(t)`, que depende solo del tiempo.
 */
import { adornos, barandillas, type Caja, capilla, CAPILLA, cierresEscalera, colisionHornacinas, columnas, estructura, HUECO_ASCENSOR, huecos, iluminacion, MEDIDAS, mobiliarioCine, peldanos, piezasMesas, salaAjedrez, taller } from './planos';

/** Media anchura del robot con las ruedas, y lo que mide de alto con la cúpula. */
export const ROBOT = { radio: 0.5, alto: 2.3, velocidad: 0.85, giro: 1.6 };
/** Ascensor del robot: una plataforma que sube pegada al borde de la entreplanta. */
export const ASCENSOR = { x: 5.9, z: -1.3, radio: 0.62, alto: MEDIDAS.alturaEntreplanta, hueco: HUECO_ASCENSOR, segundos: 7 };

export type Tarea = 'plumero' | 'colocar' | 'reverencia';
export type Paso =
  | { tipo: 'ir'; a: [number, number] }
  | { tipo: 'tarea'; tarea: Tarea; mira: [number, number]; segundos: number }
  | { tipo: 'ascensor'; hacia: 0 | 1 };

const ZB = -8.2; // pasillo ante las estanterías del fondo
const ZS = -8.85; // dónde se para ante ellas
const fondo = (x: number, tarea: Tarea): Paso[] => [{ tipo: 'ir', a: [x, ZB] }, { tipo: 'ir', a: [x, ZS] }, { tipo: 'tarea', tarea, mira: [0, -1], segundos: 6 }, { tipo: 'ir', a: [x, ZB] }];

/** La ronda completa. Empieza y acaba en el mismo punto de la planta baja. */
export const RONDA: Paso[] = [
  { tipo: 'ir', a: [-4.4, 7.1] },
  { tipo: 'ir', a: [-4.4, 3.3] },
  { tipo: 'ir', a: [-3.5, 1.6] },
  { tipo: 'ir', a: [-3.5, -1.4] },
  { tipo: 'ir', a: [-4.5, -2.5] },
  { tipo: 'ir', a: [-4.5, -4.4] },
  { tipo: 'ir', a: [-9.6, -4.4] },
  // Visita a la capilla: entra, saluda al altar y sale.
  { tipo: 'ir', a: [-10.2, -6] },
  { tipo: 'ir', a: [CAPILLA.x0 + 3.6, -6] },
  { tipo: 'tarea', tarea: 'reverencia', mira: [-1, 0], segundos: 5 },
  { tipo: 'ir', a: [-10.2, -6] },
  { tipo: 'ir', a: [-9.6, ZB] },
  ...fondo(-8, 'plumero'),
  // (En x = 0 está la puerta de la sala de ajedrez.)
  ...fondo(2, 'colocar'),
  ...fondo(6, 'plumero'),
  { tipo: 'ir', a: [9.4, ZB] },
  { tipo: 'ir', a: [9.4, -4.4] },
  { tipo: 'ir', a: [4.5, -4.4] },
  { tipo: 'ir', a: [4.5, -0.2] },
  { tipo: 'ir', a: [ASCENSOR.x, -0.2] },
  { tipo: 'ir', a: [ASCENSOR.x, ASCENSOR.z] },
  { tipo: 'ascensor', hacia: 1 },
  // Entreplanta.
  { tipo: 'ir', a: [ASCENSOR.x, -3.9] },
  ...fondo(6, 'colocar'),
  ...fondo(-2, 'plumero'),
  ...fondo(-8, 'colocar'),
  { tipo: 'ir', a: [-8, -5] },
  { tipo: 'ir', a: [ASCENSOR.x, -5] },
  { tipo: 'ir', a: [ASCENSOR.x, ASCENSOR.z] },
  { tipo: 'ascensor', hacia: 0 },
  // Vuelta al punto de salida por el otro lado de la nave.
  { tipo: 'ir', a: [ASCENSOR.x, -0.2] },
  { tipo: 'ir', a: [4.4, 0.2] },
  { tipo: 'ir', a: [4.4, 3.3] },
  { tipo: 'ir', a: [4.4, 7.1] },
];

export interface Tramo {
  t0: number;
  t1: number;
  tipo: 'girar' | 'andar' | 'tarea' | 'ascensor';
  desde: [number, number];
  hasta: [number, number];
  rumbo0: number;
  rumbo1: number;
  planta: 0 | 1;
  tarea?: Tarea;
  hacia?: 0 | 1;
}

/** Hacia dónde mira quien va en la dirección (dx, dz): el frente del modelo es +Z. */
export const rumboDe = (dx: number, dz: number) => Math.atan2(dx, dz);
const corto = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** La ronda convertida en tramos con su horario. */
export function horario(ronda: Paso[] = RONDA): { tramos: Tramo[]; total: number } {
  const irs = ronda.filter((p): p is Extract<Paso, { tipo: 'ir' }> => p.tipo === 'ir');
  let pos: [number, number] = irs[irs.length - 1].a;
  let rumbo = rumboDe(irs[0].a[0] - pos[0], irs[0].a[1] - pos[1]);
  let planta: 0 | 1 = 0;
  let t = 0;
  const tramos: Tramo[] = [];
  const girar = (a: number) => {
    const d = corto(a - rumbo);
    if (Math.abs(d) > 0.02) {
      const dur = Math.abs(d) / ROBOT.giro;
      tramos.push({ t0: t, t1: t + dur, tipo: 'girar', desde: pos, hasta: pos, rumbo0: rumbo, rumbo1: rumbo + d, planta });
      t += dur;
    }
    rumbo = corto(a);
  };
  for (const p of ronda) {
    if (p.tipo === 'ir') {
      const [dx, dz] = [p.a[0] - pos[0], p.a[1] - pos[1]];
      const largo = Math.hypot(dx, dz);
      if (largo < 1e-6) continue;
      girar(rumboDe(dx, dz));
      tramos.push({ t0: t, t1: t + largo / ROBOT.velocidad, tipo: 'andar', desde: pos, hasta: p.a, rumbo0: rumbo, rumbo1: rumbo, planta });
      t += largo / ROBOT.velocidad;
      pos = p.a;
    } else if (p.tipo === 'tarea') {
      girar(rumboDe(p.mira[0], p.mira[1]));
      tramos.push({ t0: t, t1: t + p.segundos, tipo: 'tarea', desde: pos, hasta: pos, rumbo0: rumbo, rumbo1: rumbo, planta, tarea: p.tarea });
      t += p.segundos;
    } else {
      // En el ascensor mira hacia la entreplanta.
      girar(rumboDe(0, -1));
      tramos.push({ t0: t, t1: t + ASCENSOR.segundos, tipo: 'ascensor', desde: pos, hasta: pos, rumbo0: rumbo, rumbo1: rumbo, planta, hacia: p.hacia });
      t += ASCENSOR.segundos;
      planta = p.hacia;
    }
  }
  return { tramos, total: t };
}

export interface EstadoRobot {
  x: number;
  y: number;
  z: number;
  rumbo: number;
  /** Metros recorridos desde el principio de la ronda (para girar las ruedas). */
  recorrido: number;
  tramo: Tramo;
  /** Avance dentro del tramo, de 0 a 1. */
  avance: number;
  /** Altura de la plataforma del ascensor. */
  ascensor: number;
}

const suave = (u: number) => u * u * (3 - 2 * u);
const HORARIO = horario();
/** Metros acumulados al empezar cada tramo. */
const METROS = (() => {
  let m = 0;
  return HORARIO.tramos.map((tr) => {
    const antes = m;
    m += Math.hypot(tr.hasta[0] - tr.desde[0], tr.hasta[1] - tr.desde[1]);
    return antes;
  });
})();

/** Dónde está y qué hace el robot a los `t` segundos de ronda. */
export function estadoRobot(t: number): EstadoRobot {
  const { tramos, total } = HORARIO;
  const tt = ((t % total) + total) % total;
  let i = tramos.findIndex((tr) => tt < tr.t1);
  if (i < 0) i = tramos.length - 1;
  const tr = tramos[i];
  const u = Math.min(1, Math.max(0, (tt - tr.t0) / (tr.t1 - tr.t0)));
  const largo = Math.hypot(tr.hasta[0] - tr.desde[0], tr.hasta[1] - tr.desde[1]);
  let y = tr.planta * ASCENSOR.alto;
  // La plataforma espera al robot en la planta donde lo dejó la última vez.
  let ascensor = y;
  if (tr.tipo === 'ascensor') {
    const s = suave(u);
    y = ASCENSOR.alto * (tr.hacia === 1 ? s : 1 - s);
    ascensor = y;
  }
  return {
    x: tr.desde[0] + (tr.hasta[0] - tr.desde[0]) * u,
    y,
    z: tr.desde[1] + (tr.hasta[1] - tr.desde[1]) * u,
    rumbo: tr.rumbo0 + (tr.rumbo1 - tr.rumbo0) * (tr.tipo === 'girar' ? suave(u) : u),
    recorrido: METROS[i] + largo * u,
    tramo: tr,
    avance: u,
    ascensor,
  };
}

export const DURACION_RONDA = HORARIO.total;

/** Guías del ascensor (lo que se ve y lo que choca). La plataforma se mueve aparte. */
export function ascensor(): { visual: Caja[]; colision: Caja[] } {
  const a = ASCENSOR;
  const visual: Caja[] = [];
  const colision: Caja[] = [];
  for (const lado of [-1, 1]) {
    const x = a.x + lado * (a.radio + 0.1);
    const poste: Caja = { centro: [x, (a.alto + 1.3) / 2, a.z - 0.5], tamano: [0.09, a.alto + 1.3, 0.09], material: 'barandilla' };
    visual.push(poste, { centro: [x, 0.04, a.z - 0.5], tamano: [0.3, 0.08, 0.3], material: 'peldano' });
    colision.push(poste);
  }
  visual.push({ centro: [a.x, a.alto + 1.3, a.z - 0.5], tamano: [2 * a.radio + 0.3, 0.09, 0.09], material: 'barandilla' });
  return { visual, colision };
}

/** Todo lo sólido del edificio, para comprobar que la ronda no atraviesa nada. */
export function obstaculos(): Caja[] {
  const e = MEDIDAS.estanteria;
  return [
    ...estructura(false),
    ...colisionHornacinas(),
    ...peldanos(),
    ...cierresEscalera(),
    ...barandillas().colision,
    ...huecos().map((h): Caja => ({ centro: [h.x, h.y + e.alto / 2, h.z], tamano: [e.ancho, e.alto, e.fondo], rotY: h.rotY, material: 'madera' })),
    ...columnas().map((c): Caja => ({ centro: [c.x, c.alto / 2, c.z], tamano: [c.radio * 1.9, c.alto, c.radio * 1.9], material: 'peldano' })),
    ...mobiliarioCine().colision,
    ...capilla().colision,
    ...salaAjedrez().colision,
    ...piezasMesas().colision,
    ...iluminacion().colision,
    ...adornos().colision,
    ...taller().colision,
    ...ascensor().colision,
  ];
}

/** Distancia en planta de un punto a una caja (0 si está dentro), solo si coinciden en altura. */
export function distanciaACaja(c: Caja, x: number, z: number, y0: number, y1: number): number {
  if (c.rotX) return Infinity; // las barandillas inclinadas de la escalera no están en la ronda
  if (c.centro[1] + c.tamano[1] / 2 <= y0 || c.centro[1] - c.tamano[1] / 2 >= y1) return Infinity;
  const r = c.rotY ?? 0;
  const [dx, dz] = [x - c.centro[0], z - c.centro[2]];
  const lx = Math.abs(dx * Math.cos(r) - dz * Math.sin(r)) - c.tamano[0] / 2;
  const lz = Math.abs(dx * Math.sin(r) + dz * Math.cos(r)) - c.tamano[2] / 2;
  return Math.hypot(Math.max(lx, 0), Math.max(lz, 0));
}
