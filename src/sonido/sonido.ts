/**
 * Sonidos de la biblioteca: pasos según el suelo, abrir y cerrar un libro,
 * pasar página, dejar un libro en su balda, el crepitar de las velas y el eco
 * de una sala grande.
 *
 * Pasos y libros son grabaciones (public/sonidos, CC0; ver su LICENCIA.md).
 * Mientras se cargan, o si el navegador no sabe leerlas, suena la versión
 * sintetizada con Web Audio, que es también la que hace las velas y el eco.
 *
 * El navegador solo deja sonar tras un gesto del usuario: `despertar()` se
 * llama desde clics y teclas.
 */
const CLAVE = 'biblioteca.sonido';

export type Superficie = 'piedra' | 'madera' | 'marmol';

interface Ajustes {
  volumen: number;
  silencio: boolean;
}

let ajustes: Ajustes = { volumen: 0.7, silencio: false };
try {
  ajustes = { ...ajustes, ...(JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Partial<Ajustes>) };
} catch {
  /* ajustes por defecto */
}

let ctx: AudioContext | null = null;
let general: GainNode;
let seco: GainNode;
let eco: GainNode;
let ruido: AudioBuffer;
let velas: GainNode | null = null;
const oyentes = new Set<() => void>();

const nivel = () => (ajustes.silencio ? 0 : ajustes.volumen);

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(ajustes));
  } catch {
    /* sin almacenamiento: no pasa nada */
  }
  if (ctx) general.gain.setTargetAtTime(nivel(), ctx.currentTime, 0.05);
  oyentes.forEach((f) => f());
}

export const leerAjustes = (): Ajustes => ajustes;
export function suscribir(f: () => void) {
  oyentes.add(f);
  return () => void oyentes.delete(f);
}
export function ponerVolumenEfectos(v: number) {
  ajustes = { ...ajustes, volumen: Math.max(0, Math.min(1, v)) };
  guardar();
}
export function alternarSilencioEfectos() {
  ajustes = { ...ajustes, silencio: !ajustes.silencio };
  guardar();
}

/** Respuesta al impulso de una sala de piedra: ruido que se apaga en unos 2,4 s. */
function impulso(c: AudioContext): AudioBuffer {
  const n = Math.floor(c.sampleRate * 2.4);
  const b = c.createBuffer(2, n, c.sampleRate);
  for (let canal = 0; canal < 2; canal++) {
    const d = b.getChannelData(canal);
    let suave = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      // Se filtra un poco para que el eco sea oscuro, no un siseo.
      suave += (Math.random() * 2 - 1 - suave) * (0.55 - 0.4 * t);
      d[i] = suave * Math.pow(1 - t, 3.2);
    }
  }
  return b;
}

/** Crea (una sola vez) el contexto de audio. Devuelve null si el navegador no lo permite. */
export function despertar(): AudioContext | null {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    return ctx;
  }
  try {
    const c = new AudioContext();
    general = c.createGain();
    general.gain.value = nivel();
    general.connect(c.destination);
    seco = c.createGain();
    seco.connect(general);
    const sala = c.createConvolver();
    sala.buffer = impulso(c);
    eco = c.createGain();
    eco.gain.value = 0.5;
    eco.connect(sala);
    sala.connect(general);
    ruido = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = ruido.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    ctx = c;
    cargarMuestras(c);
    Object.assign(window, { __sonido: { contexto: c, cuenta: () => cuenta, muestras: () => Object.keys(muestras) } });
    return c;
  } catch {
    return null;
  }
}

/** Cuántos sonidos se han lanzado, por tipo (para las pruebas). */
const cuenta: Record<string, number> = {};
const anotar = (tipo: string) => (cuenta[tipo] = (cuenta[tipo] ?? 0) + 1);

// ---------------------------------------------------------------------------
// Grabaciones.

/** Familias de grabaciones y cuántas variantes hay de cada una (archivos public/sonidos/<familia>_<n>.ogg). */
export const GRABACIONES = {
  paso_piedra: [0, 1, 2, 3, 4],
  paso_madera: [0, 1, 2, 3, 4],
  crujido: [1, 2, 3],
  pagina: [1, 2, 3],
  libro_dejar: [1, 2, 3],
  libro_abrir: [null],
  libro_cerrar: [null],
  toque: [null],
} as const;
type Familia = keyof typeof GRABACIONES;

/** Nombre de archivo de cada variante. */
export const archivosDe = (f: Familia): string[] => GRABACIONES[f].map((n) => (n === null ? `${f}.ogg` : `${f}_${n}.ogg`));

/** Volumen de cada archivo para que todas las variantes suenen parejas (las grabaciones vienen a niveles distintos). */
const NIVEL: Record<string, number> = { 'libro_abrir.ogg': 2.2, 'pagina_1.ogg': 0.55, 'pagina_2.ogg': 1.5, 'pagina_3.ogg': 1, 'toque.ogg': 1.2 };

const muestras: Record<string, AudioBuffer> = {};
const ultima: Partial<Record<Familia, number>> = {};

function cargarMuestras(c: AudioContext) {
  for (const f of Object.keys(GRABACIONES) as Familia[])
    for (const archivo of archivosDe(f))
      void fetch(`/sonidos/${archivo}`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => c.decodeAudioData(b))
        .then((b) => (muestras[archivo] = b))
        .catch(() => {
          /* sin esa grabación suena la versión sintetizada */
        });
}

interface Toma {
  vol: number;
  /** Velocidad de reproducción (1 = como se grabó); cambia también el tono. */
  tono?: number;
  cuando?: number;
  mandarAEco?: number;
}

/** Reproduce una variante al azar de la familia (nunca la misma dos veces seguidas). Devuelve false si aún no hay grabación. */
function grabacion(c: AudioContext, familia: Familia, o: Toma): boolean {
  const listas = archivosDe(familia).filter((a) => muestras[a]);
  if (!listas.length) return false;
  let i = Math.floor(Math.random() * listas.length);
  if (listas.length > 1 && i === ultima[familia]) i = (i + 1) % listas.length;
  ultima[familia] = i;
  const t = c.currentTime + (o.cuando ?? 0);
  const src = c.createBufferSource();
  src.buffer = muestras[listas[i]];
  src.playbackRate.value = o.tono ?? 1;
  const g = c.createGain();
  g.gain.value = o.vol * (NIVEL[listas[i]] ?? 1);
  src.connect(g);
  g.connect(seco);
  if (o.mandarAEco) {
    const e = c.createGain();
    e.gain.value = o.mandarAEco;
    g.connect(e).connect(eco);
  }
  src.start(t);
  return true;
}

interface Soplo {
  tipo: BiquadFilterType;
  f0: number;
  f1?: number;
  q?: number;
  dur: number;
  vol: number;
  ataque?: number;
  cuando?: number;
  mandarAEco?: number;
}

/** Un golpe de ruido filtrado con envolvente: la base de pasos, hojas y chasquidos. */
function soplo(c: AudioContext, o: Soplo) {
  const t = c.currentTime + (o.cuando ?? 0);
  const src = c.createBufferSource();
  src.buffer = ruido;
  src.loop = true;
  src.loopStart = Math.random() * 1.5;
  const f = c.createBiquadFilter();
  f.type = o.tipo;
  f.Q.value = o.q ?? 1;
  f.frequency.setValueAtTime(o.f0, t);
  if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.vol, t + (o.ataque ?? 0.004));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(f).connect(g);
  g.connect(seco);
  if (o.mandarAEco) {
    const e = c.createGain();
    e.gain.value = o.mandarAEco;
    g.connect(e).connect(eco);
  }
  src.start(t, Math.random() * 1.5);
  src.stop(t + o.dur + 0.05);
}

/** Un golpe grave (seno que cae): el cuerpo de un paso o de un libro. */
function golpe(c: AudioContext, f0: number, f1: number, dur: number, vol: number, cuando = 0, mandarAEco = 0.5) {
  const t = c.currentTime + cuando;
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(seco);
  const e = c.createGain();
  e.gain.value = mandarAEco;
  g.connect(e).connect(eco);
  o.start(t);
  o.stop(t + dur + 0.05);
}

const varia = (v: number, cuanto = 0.15) => v * (1 - cuanto + Math.random() * cuanto * 2);

/** Un paso. `fuerza` > 1 para correr o caer de un salto. */
export function paso(superficie: Superficie, fuerza = 1) {
  const c = ctx;
  if (!c || c.state !== 'running') return;
  anotar(`paso:${superficie}`);
  const v = 0.5 * fuerza;
  // Grabado: tarima para la galería; piedra para la nave y, algo más agudo y con más eco, para el mármol.
  const marmol = superficie === 'marmol';
  const grabado =
    superficie === 'madera'
      ? grabacion(c, 'paso_madera', { vol: v * 0.75, tono: varia(1, 0.07), mandarAEco: 0.3 })
      : grabacion(c, 'paso_piedra', { vol: v * 0.7, tono: varia(marmol ? 1.14 : 0.94, 0.06), mandarAEco: marmol ? 0.85 : 0.65 });
  if (grabado) {
    anotar('grabado');
    // La tarima cruje de vez en cuando.
    if (superficie === 'madera' && Math.random() < 0.14) grabacion(c, 'crujido', { vol: v * 0.3, tono: varia(1, 0.12), cuando: 0.06, mandarAEco: 0.25 });
    return;
  }
  if (superficie === 'madera') {
    // Tarima: golpe hueco y un crujido de vez en cuando.
    golpe(c, varia(150), 70, 0.16, v * 0.9, 0, 0.35);
    soplo(c, { tipo: 'bandpass', f0: varia(520), q: 2.2, dur: 0.09, vol: v * 0.5, mandarAEco: 0.3 });
    if (Math.random() < 0.18) soplo(c, { tipo: 'bandpass', f0: varia(900, 0.3), f1: varia(1500, 0.3), q: 14, dur: 0.22, vol: v * 0.12, cuando: 0.05 });
  } else {
    // Piedra y mármol: tacón seco y arenilla; el mármol, algo más brillante.
    const brillo = superficie === 'marmol' ? 1.5 : 1;
    golpe(c, varia(110), 55, 0.08, v * 0.55, 0, 0.6);
    soplo(c, { tipo: 'bandpass', f0: varia(1700 * brillo), q: 1.1, dur: 0.055, vol: v * 0.55, mandarAEco: 0.7 });
    soplo(c, { tipo: 'highpass', f0: varia(3500), dur: 0.11, vol: v * 0.1, ataque: 0.02, cuando: 0.03 });
  }
}

/** Abrir un libro: se saca del estante, cruje el cuero y se despliegan las hojas. */
export function libroAbrir() {
  const c = despertar();
  if (!c) return;
  anotar('abrir');
  if (grabacion(c, 'libro_abrir', { vol: 0.7, mandarAEco: 0.35 })) {
    // Tras abrirlo, las hojas se asientan.
    grabacion(c, 'pagina', { vol: 0.3, tono: varia(1.05, 0.05), cuando: 0.16, mandarAEco: 0.25 });
    return;
  }
  soplo(c, { tipo: 'bandpass', f0: 500, f1: 1300, q: 0.8, dur: 0.16, vol: 0.22, ataque: 0.05 });
  golpe(c, 130, 60, 0.14, 0.4, 0.14);
  soplo(c, { tipo: 'bandpass', f0: 700, f1: 1100, q: 16, dur: 0.2, vol: 0.06, cuando: 0.2 });
  soplo(c, { tipo: 'highpass', f0: 1800, f1: 4200, dur: 0.3, vol: 0.16, ataque: 0.09, cuando: 0.24, mandarAEco: 0.3 });
}

/** Cerrar un libro: las hojas caen y las tapas dan un golpe sordo. */
export function libroCerrar() {
  const c = despertar();
  if (!c) return;
  anotar('cerrar');
  if (grabacion(c, 'libro_cerrar', { vol: 0.5, tono: varia(0.95, 0.04), mandarAEco: 0.6 })) return;
  soplo(c, { tipo: 'highpass', f0: 3000, f1: 1500, dur: 0.1, vol: 0.12, ataque: 0.03 });
  golpe(c, 170, 55, 0.2, 0.6, 0.07, 0.7);
  soplo(c, { tipo: 'lowpass', f0: 1400, f1: 300, dur: 0.09, vol: 0.4, cuando: 0.07, mandarAEco: 0.6 });
}

/** Pasar página: dos roces de papel seguidos. */
export function pagina() {
  const c = despertar();
  if (!c) return;
  anotar('pagina');
  if (grabacion(c, 'pagina', { vol: 0.6, tono: varia(1, 0.08), mandarAEco: 0.25 })) return;
  soplo(c, { tipo: 'bandpass', f0: 2400, f1: 5200, q: 0.7, dur: 0.17, vol: 0.2, ataque: 0.06 });
  soplo(c, { tipo: 'highpass', f0: 4500, f1: 2500, dur: 0.12, vol: 0.15, ataque: 0.02, cuando: 0.15 });
  soplo(c, { tipo: 'bandpass', f0: 900, q: 1.5, dur: 0.05, vol: 0.1, cuando: 0.25 });
}

/** Dejar un libro en una balda: el golpe sordo contra la madera. */
export function libroDejar() {
  const c = despertar();
  if (!c) return;
  anotar('dejar');
  if (grabacion(c, 'libro_dejar', { vol: 0.5, tono: varia(0.95, 0.06), mandarAEco: 0.55 })) return;
  golpe(c, 170, 55, 0.2, 0.6, 0, 0.7);
  soplo(c, { tipo: 'lowpass', f0: 1400, f1: 300, dur: 0.09, vol: 0.4, mandarAEco: 0.6 });
}

/** Un toque leve, para ventanas y botones de la sala. */
export function toque() {
  const c = despertar();
  if (!c) return;
  anotar('toque');
  if (grabacion(c, 'toque', { vol: 0.35, mandarAEco: 0.5 })) return;
  golpe(c, 320, 180, 0.07, 0.18, 0, 0.5);
}

/**
 * Crepitar de las velas: chasquidos al azar cuyo volumen depende de lo cerca
 * que haya una llama (0–1). Se llama en cada fotograma.
 */
let proximoChasquido = 0;
export function ambiente(cercania: number, activo: boolean) {
  const c = ctx;
  if (!c || c.state !== 'running') return;
  if (!velas) {
    // Fondo: el aire de una sala grande, casi imperceptible.
    velas = c.createGain();
    velas.gain.value = 0;
    const src = c.createBufferSource();
    src.buffer = ruido;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 160;
    src.connect(f).connect(velas).connect(general);
    src.start();
  }
  velas.gain.setTargetAtTime(activo ? 0.05 : 0, c.currentTime, 0.4);
  if (!activo || c.currentTime < proximoChasquido) return;
  proximoChasquido = c.currentTime + 0.04 + Math.random() * 0.5;
  const v = 0.02 + 0.2 * cercania * cercania;
  soplo(c, { tipo: 'bandpass', f0: 1500 + Math.random() * 5000, q: 5, dur: 0.012 + Math.random() * 0.02, vol: v * (0.3 + Math.random() * 0.7), ataque: 0.001 });
}
