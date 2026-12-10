/**
 * Texturas generadas por código en un canvas: piedra, sillares, madera,
 * mármol, artesonado, tela, cuero de los lomos… Así la biblioteca no depende
 * de imágenes externas ni de licencias. Cada una devuelve el color (`map`) y,
 * si procede, el relieve (`bump`).
 *
 * Las UV de los edificios van en metros (ver `uvEnMetros`), así que `metros`
 * indica cuánto mide en el mundo una repetición de la textura.
 */
import { CanvasTexture, LinearFilter, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';

export interface Par {
  map: CanvasTexture;
  bump?: CanvasTexture;
}

/** Generador pseudoaleatorio con semilla (mulberry32): mismas texturas en cada carga. */
function azar(semilla: number) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lienzo(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}

const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
const gris = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;

function comoTextura(c: HTMLCanvasElement, metros: number, color: boolean): CanvasTexture {
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(1 / metros, 1 / metros);
  t.anisotropy = 8;
  if (color) t.colorSpace = SRGBColorSpace;
  return t;
}

/** Motas de grano: muchos puntos claros y oscuros muy transparentes. */
function grano(ctx: CanvasRenderingContext2D, r: () => number, w: number, h: number, n: number, fuerza: number, tam = 2) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * fuerza})` : `rgba(255,255,255,${r() * fuerza * 0.7})`;
    const s = 1 + r() * tam;
    ctx.fillRect(r() * w, r() * h, s, s);
  }
}

/** Manchas grandes y suaves, para que las superficies no queden uniformes. */
function manchas(ctx: CanvasRenderingContext2D, r: () => number, w: number, h: number, n: number, fuerza: number) {
  for (let i = 0; i < n; i++) {
    const x = r() * w;
    const y = r() * h;
    const rad = 30 + r() * 140;
    // Se repite en los bordes para que la textura siga siendo enlosable.
    for (const dx of [-w, 0, w])
      for (const dy of [-h, 0, h]) {
        const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
        const oscuro = r() < 0.6;
        g.addColorStop(0, oscuro ? `rgba(0,0,0,${fuerza})` : `rgba(255,240,210,${fuerza * 0.6})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
      }
  }
}

/** Suelo de losas de piedra caliza, 4 × 4 m por repetición. */
export function losas(): Par {
  const N = 1024;
  const [c, ctx] = lienzo(N, N);
  const [cb, b] = lienzo(N, N);
  const r = azar(11);
  const lado = N / 4;
  const junta = 3;
  ctx.fillStyle = '#3a3026';
  ctx.fillRect(0, 0, N, N);
  b.fillStyle = gris(60);
  b.fillRect(0, 0, N, N);
  for (let f = 0; f < 4; f++) {
    const desfase = f % 2 ? lado / 2 : 0;
    for (let k = -1; k < 4; k++) {
      const x = k * lado + desfase;
      const y = f * lado;
      const tono = 30 + r() * 10;
      ctx.fillStyle = hsl(tono, 10 + r() * 8, 40 + r() * 10);
      const alto = 170 + r() * 50;
      b.fillStyle = gris(alto);
      for (const dx of [0, N]) {
        ctx.fillRect(x + dx + junta / 2, y + junta / 2, lado - junta, lado - junta);
        b.fillRect(x + dx + junta / 2, y + junta / 2, lado - junta, lado - junta);
      }
    }
  }
  manchas(ctx, r, N, N, 26, 0.16);
  grano(ctx, r, N, N, 26000, 0.2);
  grano(b, r, N, N, 14000, 0.25, 3);
  // Grietas finas.
  for (let i = 0; i < 14; i++) {
    let x = r() * N;
    let y = r() * N;
    ctx.strokeStyle = `rgba(20,14,8,${0.25 + r() * 0.3})`;
    b.strokeStyle = gris(60, 0.8);
    ctx.lineWidth = b.lineWidth = 1;
    ctx.beginPath();
    b.beginPath();
    ctx.moveTo(x, y);
    b.moveTo(x, y);
    for (let k = 0; k < 8; k++) {
      x += (r() - 0.5) * 40;
      y += (r() - 0.5) * 40;
      ctx.lineTo(x, y);
      b.lineTo(x, y);
    }
    ctx.stroke();
    b.stroke();
  }
  return { map: comoTextura(c, 4, true), bump: comoTextura(cb, 4, false) };
}

/** Muro de sillares de arenisca a soga, 4 × 4 m por repetición. */
export function sillares(): Par {
  const N = 1024;
  const [c, ctx] = lienzo(N, N);
  const [cb, b] = lienzo(N, N);
  const r = azar(23);
  const ancho = N / 4;
  const alto = N / 8;
  const junta = 3;
  ctx.fillStyle = '#5a4a36';
  ctx.fillRect(0, 0, N, N);
  b.fillStyle = gris(110);
  b.fillRect(0, 0, N, N);
  for (let f = 0; f < 8; f++) {
    const desfase = f % 2 ? ancho / 2 : 0;
    for (let k = -1; k < 4; k++) {
      const x = k * ancho + desfase;
      const y = f * alto;
      ctx.fillStyle = hsl(33 + r() * 8, 28 + r() * 10, 40 + r() * 11);
      b.fillStyle = gris(175 + r() * 60);
      for (const dx of [0, N]) {
        ctx.fillRect(x + dx + junta / 2, y + junta / 2, ancho - junta, alto - junta);
        b.fillRect(x + dx + junta / 2, y + junta / 2, ancho - junta, alto - junta);
      }
    }
  }
  manchas(ctx, r, N, N, 30, 0.18);
  grano(ctx, r, N, N, 30000, 0.22);
  grano(b, r, N, N, 20000, 0.3, 3);
  return { map: comoTextura(c, 4, true), bump: comoTextura(cb, 4, false) };
}

/** Madera con veta, 1,5 m por repetición. `tono` y `luz` cambian la especie. */
export function madera(semilla: number, tono = 24, luz = 17): Par {
  const N = 512;
  const [c, ctx] = lienzo(N, N);
  const [cb, b] = lienzo(N, N);
  const r = azar(semilla);
  ctx.fillStyle = hsl(tono, 42, luz);
  ctx.fillRect(0, 0, N, N);
  b.fillStyle = gris(128);
  b.fillRect(0, 0, N, N);
  // Vetas a lo largo de X: líneas onduladas que cruzan toda la textura.
  for (let i = 0; i < 150; i++) {
    const y0 = r() * N;
    const amp = 1 + r() * 5;
    const fase = r() * 6.28;
    const claro = r() < 0.4;
    ctx.strokeStyle = claro ? hsl(tono + 4, 45, luz + 9, 0.25 + r() * 0.25) : hsl(tono - 4, 40, luz - 9, 0.3 + r() * 0.4);
    b.strokeStyle = gris(claro ? 160 : 80, 0.5);
    ctx.lineWidth = b.lineWidth = 0.6 + r() * 1.8;
    ctx.beginPath();
    b.beginPath();
    for (let x = 0; x <= N; x += 16) {
      const y = y0 + Math.sin((x / N) * Math.PI * 2 + fase) * amp;
      if (x === 0) (ctx.moveTo(x, y), b.moveTo(x, y));
      else (ctx.lineTo(x, y), b.lineTo(x, y));
    }
    ctx.stroke();
    b.stroke();
  }
  grano(ctx, r, N, N, 6000, 0.16);
  return { map: comoTextura(c, 1.5, true), bump: comoTextura(cb, 1.5, false) };
}

/** Tarima de tablones para la entreplanta, 2 × 2 m. */
export function tarima(): Par {
  const N = 512;
  const [c, ctx] = lienzo(N, N);
  const [cb, b] = lienzo(N, N);
  const r = azar(31);
  const tablas = 8;
  const alto = N / tablas;
  for (let f = 0; f < tablas; f++) {
    const corte = r() * N;
    for (const [x0, x1] of [[0, corte], [corte, N]]) {
      ctx.fillStyle = hsl(22 + r() * 8, 40 + r() * 8, 15 + r() * 7);
      ctx.fillRect(x0, f * alto, x1 - x0, alto);
      b.fillStyle = gris(150 + r() * 40);
      b.fillRect(x0, f * alto, x1 - x0, alto);
    }
    for (let i = 0; i < 16; i++) {
      ctx.strokeStyle = `rgba(0,0,0,${0.1 + r() * 0.2})`;
      ctx.lineWidth = 0.6 + r();
      const y = f * alto + r() * alto;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(N, y + (r() - 0.5) * 4);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    b.fillStyle = gris(20);
    ctx.fillRect(0, f * alto, N, 2);
    b.fillRect(0, f * alto, N, 3);
    ctx.fillRect(corte, f * alto, 2, alto);
    b.fillRect(corte, f * alto, 3, alto);
  }
  grano(ctx, r, N, N, 5000, 0.15);
  return { map: comoTextura(c, 2, true), bump: comoTextura(cb, 2, false) };
}

/** Techo artesonado: casetones de madera con roseta dorada, 2 × 2 m. */
export function artesonado(): Par {
  const N = 512;
  const [c, ctx] = lienzo(N, N);
  const [cb, b] = lienzo(N, N);
  const r = azar(47);
  const viga = 56;
  ctx.fillStyle = hsl(24, 40, 13);
  ctx.fillRect(0, 0, N, N);
  b.fillStyle = gris(235);
  b.fillRect(0, 0, N, N);
  // Casetón rehundido en tres escalones.
  for (let k = 0; k < 3; k++) {
    const m = viga / 2 + k * 22;
    ctx.fillStyle = hsl(22, 38, 10 - k * 2);
    ctx.fillRect(m, m, N - 2 * m, N - 2 * m);
    b.fillStyle = gris(170 - k * 60);
    b.fillRect(m, m, N - 2 * m, N - 2 * m);
    ctx.strokeStyle = hsl(40, 50, 26, 0.5);
    ctx.lineWidth = 2;
    ctx.strokeRect(m + 1, m + 1, N - 2 * m - 2, N - 2 * m - 2);
  }
  // Roseta.
  ctx.translate(N / 2, N / 2);
  b.translate(N / 2, N / 2);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    b.rotate(Math.PI / 4);
    ctx.fillStyle = hsl(38, 45, 20);
    b.fillStyle = gris(150);
    ctx.beginPath();
    ctx.ellipse(0, 30, 9, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    b.beginPath();
    b.ellipse(0, 30, 9, 24, 0, 0, Math.PI * 2);
    b.fill();
  }
  ctx.fillStyle = hsl(40, 55, 30);
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  b.setTransform(1, 0, 0, 1, 0, 0);
  grano(ctx, r, N, N, 7000, 0.2);
  return { map: comoTextura(c, 2, true), bump: comoTextura(cb, 2, false) };
}

/** Mármol crema veteado, 2 × 2 m. Para escalera y columnas. */
export function marmol(): Par {
  const N = 512;
  const [c, ctx] = lienzo(N, N);
  const r = azar(59);
  ctx.fillStyle = '#b9aa8e';
  ctx.fillRect(0, 0, N, N);
  manchas(ctx, r, N, N, 30, 0.12);
  for (let i = 0; i < 26; i++) {
    let x = r() * N;
    let y = r() * N;
    ctx.strokeStyle = `rgba(${70 + r() * 40},${55 + r() * 30},${40 + r() * 20},${0.12 + r() * 0.3})`;
    ctx.lineWidth = 0.6 + r() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 10; k++) {
      x += 14 + r() * 46;
      y += (r() - 0.5) * 60;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  grano(ctx, r, N, N, 9000, 0.12);
  return { map: comoTextura(c, 2, true) };
}

/** Relieve de estrías para el fuste de las columnas (se repite alrededor). */
export function estrias(repeticiones: number): CanvasTexture {
  const [c, ctx] = lienzo(64, 4);
  const g = ctx.createLinearGradient(0, 0, 64, 0);
  g.addColorStop(0, gris(255));
  g.addColorStop(0.18, gris(210));
  g.addColorStop(0.5, gris(20));
  g.addColorStop(0.82, gris(210));
  g.addColorStop(1, gris(255));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 4);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(repeticiones, 1);
  return t;
}

/** Terciopelo granate con pliegues verticales, 1 m por repetición. */
export function tela(): Par {
  const N = 256;
  const [c, ctx] = lienzo(N, N);
  const [cb, b] = lienzo(N, N);
  const r = azar(71);
  const pliegues = 5;
  for (let i = 0; i < pliegues; i++) {
    const x = (i * N) / pliegues;
    const w = N / pliegues;
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#2a0507');
    g.addColorStop(0.5, '#7a1218');
    g.addColorStop(1, '#2a0507');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w + 1, N);
    const gb = b.createLinearGradient(x, 0, x + w, 0);
    gb.addColorStop(0, gris(10));
    gb.addColorStop(0.5, gris(250));
    gb.addColorStop(1, gris(10));
    b.fillStyle = gb;
    b.fillRect(x, 0, w + 1, N);
  }
  grano(ctx, r, N, N, 5000, 0.14, 1);
  return { map: comoTextura(c, 1, true), bump: comoTextura(cb, 1, false) };
}

/** Papiro: crema con fibras cruzadas. */
export function papiro(): CanvasTexture {
  const N = 128;
  const [c, ctx] = lienzo(N, N);
  const r = azar(83);
  ctx.fillStyle = '#c9b381';
  ctx.fillRect(0, 0, N, N);
  for (let i = 0; i < 260; i++) {
    ctx.strokeStyle = `rgba(${90 + r() * 50},${70 + r() * 30},30,${0.08 + r() * 0.18})`;
    ctx.lineWidth = 0.5 + r();
    ctx.beginPath();
    if (r() < 0.5) (ctx.moveTo(0, r() * N), ctx.lineTo(N, r() * N));
    else {
      const x = r() * N;
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (r() - 0.5) * 6, N);
    }
    ctx.stroke();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

/** Número de lomos distintos en el atlas de libros. */
export const VARIANTES_LOMO = 4;

/**
 * Atlas con varios lomos de cuero. `map` es gris claro (lo tiñe el color de
 * cada libro), `dorado` son los filetes y adornos de pan de oro (se suma como
 * luz propia, así el oro no se tiñe y brilla un poco en la penumbra).
 */
export function lomos(): { map: CanvasTexture; bump: CanvasTexture; dorado: CanvasTexture } {
  const W = 128;
  const H = 256;
  const [c, ctx] = lienzo(W * VARIANTES_LOMO, H);
  const [cb, b] = lienzo(W * VARIANTES_LOMO, H);
  const [cd, d] = lienzo(W * VARIANTES_LOMO, H);
  const r = azar(97);
  d.fillStyle = '#000';
  d.fillRect(0, 0, cd.width, H);
  for (let v = 0; v < VARIANTES_LOMO; v++) {
    const x0 = v * W;
    // Cuero: más oscuro hacia los cantos, para que el lomo parezca curvo.
    const g = ctx.createLinearGradient(x0, 0, x0 + W, 0);
    g.addColorStop(0, gris(120));
    g.addColorStop(0.3, gris(215));
    g.addColorStop(0.7, gris(205));
    g.addColorStop(1, gris(105));
    ctx.fillStyle = g;
    ctx.fillRect(x0, 0, W, H);
    const gb = b.createLinearGradient(x0, 0, x0 + W, 0);
    gb.addColorStop(0, gris(40));
    gb.addColorStop(0.5, gris(150));
    gb.addColorStop(1, gris(40));
    b.fillStyle = gb;
    b.fillRect(x0, 0, W, H);
    // Nervios (bandas en relieve) con filete dorado encima y debajo.
    const nervios = 3 + (v % 3);
    const oro = '#b8892c';
    for (let i = 0; i < nervios; i++) {
      const y = 26 + (i * (H - 52)) / (nervios - 1) - 5;
      ctx.fillStyle = gris(150);
      ctx.fillRect(x0, y, W, 10);
      b.fillStyle = gris(255);
      b.fillRect(x0, y, W, 10);
      d.fillStyle = oro;
      d.fillRect(x0 + 6, y - 4, W - 12, 2);
      d.fillRect(x0 + 6, y + 12, W - 12, 2);
      ctx.fillStyle = gris(70);
      ctx.fillRect(x0 + 6, y - 4, W - 12, 2);
      ctx.fillRect(x0 + 6, y + 12, W - 12, 2);
    }
    // Tejuelo: recuadro con "título" (rayas) entre dos nervios.
    const ty = 26 + (H - 52) / (nervios - 1) + 12;
    const th = Math.min(44, (H - 52) / (nervios - 1) - 24);
    if (v !== 2) {
      ctx.fillStyle = gris(v === 1 ? 60 : 110);
      ctx.fillRect(x0 + 12, ty, W - 24, th);
      d.strokeStyle = oro;
      d.lineWidth = 2;
      d.strokeRect(x0 + 13, ty + 1, W - 26, th - 2);
      d.fillStyle = oro;
      for (let k = 0; k < 3 && 10 + k * 11 < th - 8; k++) d.fillRect(x0 + 24 + r() * 10, ty + 9 + k * 11, W - 48 - r() * 20, 4);
    } else {
      // Variante con rombo dorado en lugar de tejuelo.
      d.fillStyle = oro;
      d.save();
      d.translate(x0 + W / 2, ty + th / 2);
      d.rotate(Math.PI / 4);
      d.fillRect(-11, -11, 22, 22);
      d.restore();
    }
    // Desgaste.
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * 0.2})` : `rgba(255,255,255,${r() * 0.12})`;
      ctx.fillRect(x0 + r() * W, r() * H, 1 + r() * 2, 1 + r() * 3);
    }
  }
  const hacer = (lz: HTMLCanvasElement, color: boolean) => {
    const t = new CanvasTexture(lz);
    if (color) t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    // Sin mipmaps: evita que un lomo se mezcle con el vecino del atlas a distancia.
    t.generateMipmaps = false;
    t.minFilter = LinearFilter;
    return t;
  };
  return { map: hacer(c, true), bump: hacer(cb, false), dorado: hacer(cd, true) };
}

/** Halo suave para las llamas. */
export function halo(): Texture {
  const [c, ctx] = lienzo(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,225,160,1)');
  g.addColorStop(0.25, 'rgba(255,170,70,0.55)');
  g.addColorStop(0.6, 'rgba(255,120,30,0.14)');
  g.addColorStop(1, 'rgba(255,100,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Imagen de la pantalla del cine cuando no se proyecta nada. */
export function pantallaEnEspera(): CanvasTexture {
  const [c, ctx] = lienzo(1024, 576);
  const g = ctx.createRadialGradient(512, 288, 40, 512, 288, 620);
  g.addColorStop(0, '#3a2a18');
  g.addColorStop(1, '#0c0805');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 576);
  ctx.strokeStyle = '#b8892c';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 968, 520);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8d3a0';
  ctx.font = '600 64px Georgia, serif';
  ctx.fillText('SALA DE PROYECCIÓN', 512, 262);
  ctx.fillStyle = '#b8892c';
  ctx.font = '30px Georgia, serif';
  ctx.fillText('Apunta a la pantalla y pulsa E para elegir un vídeo', 512, 330);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Terracota de ánfora: barro rojizo con franjas oscuras y una greca. u = contorno, v = altura. */
export function terracota(): CanvasTexture {
  const W = 512;
  const H = 256;
  const [c, ctx] = lienzo(W, H);
  const r = azar(311);
  ctx.fillStyle = '#9c5a36';
  ctx.fillRect(0, 0, W, H);
  grano(ctx, r, W, H, 2600, 0.12, 3);
  const oscuro = '#2a1710';
  // El canvas tiene la v invertida: y = 0 es la boca.
  const franja = (y: number, h: number) => {
    ctx.fillStyle = oscuro;
    ctx.fillRect(0, y, W, h);
  };
  franja(0, 14);
  franja(52, 5);
  franja(96, 5);
  franja(150, 4);
  franja(232, 24);
  // Greca entre las dos franjas del hombro.
  ctx.strokeStyle = oscuro;
  ctx.lineWidth = 3;
  const paso = W / 16;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const x = i * paso;
    ctx.moveTo(x, 90);
    ctx.lineTo(x, 64);
    ctx.lineTo(x + paso * 0.7, 64);
    ctx.lineTo(x + paso * 0.7, 82);
    ctx.lineTo(x + paso * 0.35, 82);
    ctx.lineTo(x + paso * 0.35, 73);
  }
  ctx.stroke();
  // Lengüetas en la panza.
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = i % 2 ? oscuro : '#6e3a22';
    ctx.beginPath();
    ctx.ellipse((i + 0.5) * (W / 24), 162, W / 70, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  grano(ctx, r, W, H, 900, 0.08, 4);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
