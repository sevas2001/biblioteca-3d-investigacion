/**
 * Reglas del ajedrez, completas y sin dependencias: movimientos legales, jaque,
 * mate, ahogado, enroque, captura al paso, coronación y tablas (50 movimientos,
 * triple repetición y material insuficiente).
 *
 * Casillas: índice 0 = a8 … 7 = h8 … 56 = a1 … 63 = h1 (fila 0 es la octava).
 * Piezas: letra en mayúscula las blancas (P N B R Q K) y en minúscula las negras.
 */

export type Color = 'b' | 'n';
export type Pieza = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K' | 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Corona = 'Q' | 'R' | 'B' | 'N';

export interface Posicion {
  tablero: (Pieza | null)[];
  turno: Color;
  /** Derechos de enroque: K y Q de las blancas, k y q de las negras. */
  enroque: string;
  /** Casilla donde se puede capturar al paso, si la hay. */
  alPaso: number | null;
  /** Medios movimientos desde la última captura o movimiento de peón. */
  reloj50: number;
  numero: number;
}

export interface Jugada {
  de: number;
  a: number;
  pieza: Pieza;
  captura?: Pieza;
  corona?: Corona;
  enroque?: 'corto' | 'largo';
  alPaso?: boolean;
}

export const colorDe = (p: Pieza): Color => (p === p.toUpperCase() ? 'b' : 'n');
export const fila = (c: number) => c >> 3;
export const columna = (c: number) => c & 7;
export const nombreCasilla = (c: number) => 'abcdefgh'[columna(c)] + (8 - fila(c));
export const casilla = (nombre: string) => 'abcdefgh'.indexOf(nombre[0]) + (8 - Number(nombre[1])) * 8;

export const FEN_INICIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function desdeFen(fen: string): Posicion {
  const [piezas, turno, enroque, alPaso, reloj, numero] = fen.trim().split(/\s+/);
  const tablero: (Pieza | null)[] = [];
  for (const ch of piezas.replace(/\//g, '')) {
    if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) tablero.push(null);
    else tablero.push(ch as Pieza);
  }
  if (tablero.length !== 64) throw new Error('FEN no válido');
  return { tablero, turno: turno === 'b' ? 'n' : 'b', enroque: enroque === '-' ? '' : enroque, alPaso: alPaso && alPaso !== '-' ? casilla(alPaso) : null, reloj50: Number(reloj ?? 0), numero: Number(numero ?? 1) };
}

export function aFen(p: Posicion): string {
  let s = '';
  for (let f = 0; f < 8; f++) {
    let vacias = 0;
    for (let c = 0; c < 8; c++) {
      const x = p.tablero[f * 8 + c];
      if (!x) vacias++;
      else {
        if (vacias) s += vacias;
        vacias = 0;
        s += x;
      }
    }
    if (vacias) s += vacias;
    if (f < 7) s += '/';
  }
  return `${s} ${p.turno === 'b' ? 'w' : 'b'} ${p.enroque || '-'} ${p.alPaso === null ? '-' : nombreCasilla(p.alPaso)} ${p.reloj50} ${p.numero}`;
}

export const inicial = (): Posicion => desdeFen(FEN_INICIAL);

const CABALLO = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const REY = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const RECTAS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIAGONALES = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const dentro = (f: number, c: number) => f >= 0 && f < 8 && c >= 0 && c < 8;

/** ¿Ataca el bando `por` la casilla `c`? */
export function atacada(t: (Pieza | null)[], c: number, por: Color): boolean {
  const [f0, c0] = [fila(c), columna(c)];
  const es = (f: number, k: number, tipos: string) => {
    if (!dentro(f, k)) return false;
    const p = t[f * 8 + k];
    return !!p && colorDe(p) === por && tipos.includes(p.toUpperCase());
  };
  // Peones: atacan en diagonal hacia delante (las blancas suben, fila menor).
  const df = por === 'b' ? 1 : -1;
  if (es(f0 + df, c0 - 1, 'P') || es(f0 + df, c0 + 1, 'P')) return true;
  for (const [a, b] of CABALLO) if (es(f0 + a, c0 + b, 'N')) return true;
  for (const [a, b] of REY) if (es(f0 + a, c0 + b, 'K')) return true;
  for (const [dirs, tipos] of [[RECTAS, 'RQ'], [DIAGONALES, 'BQ']] as const) {
    for (const [a, b] of dirs) {
      let [f, k] = [f0 + a, c0 + b];
      while (dentro(f, k)) {
        const p = t[f * 8 + k];
        if (p) {
          if (colorDe(p) === por && tipos.includes(p.toUpperCase())) return true;
          break;
        }
        f += a;
        k += b;
      }
    }
  }
  return false;
}

export const rival = (c: Color): Color => (c === 'b' ? 'n' : 'b');
export const reyDe = (t: (Pieza | null)[], c: Color) => t.indexOf(c === 'b' ? 'K' : 'k');
export const enJaque = (p: Posicion, c: Color = p.turno) => atacada(p.tablero, reyDe(p.tablero, c), rival(c));

/** Movimientos sin comprobar si dejan al rey propio en jaque. */
function candidatas(p: Posicion): Jugada[] {
  const { tablero: t, turno } = p;
  const out: Jugada[] = [];
  const poner = (de: number, a: number, pieza: Pieza, extra: Partial<Jugada> = {}) => {
    const captura = extra.alPaso ? (turno === 'b' ? 'p' : 'P') : (t[a] ?? undefined);
    // El peón que llega al final corona: una jugada por cada pieza posible.
    if (pieza.toUpperCase() === 'P' && (fila(a) === 0 || fila(a) === 7)) for (const corona of ['Q', 'R', 'B', 'N'] as Corona[]) out.push({ de, a, pieza, captura, corona });
    else out.push({ de, a, pieza, captura, ...extra });
  };
  for (let de = 0; de < 64; de++) {
    const pieza = t[de];
    if (!pieza || colorDe(pieza) !== turno) continue;
    const [f0, c0] = [fila(de), columna(de)];
    const tipo = pieza.toUpperCase();
    if (tipo === 'P') {
      const df = turno === 'b' ? -1 : 1;
      const salida = turno === 'b' ? 6 : 1;
      if (dentro(f0 + df, c0) && !t[(f0 + df) * 8 + c0]) {
        poner(de, (f0 + df) * 8 + c0, pieza);
        if (f0 === salida && !t[(f0 + 2 * df) * 8 + c0]) poner(de, (f0 + 2 * df) * 8 + c0, pieza);
      }
      for (const dc of [-1, 1]) {
        if (!dentro(f0 + df, c0 + dc)) continue;
        const a = (f0 + df) * 8 + c0 + dc;
        const x = t[a];
        if (x && colorDe(x) !== turno) poner(de, a, pieza);
        else if (!x && a === p.alPaso) poner(de, a, pieza, { alPaso: true });
      }
    } else if (tipo === 'N' || tipo === 'K') {
      for (const [a, b] of tipo === 'N' ? CABALLO : REY) {
        if (!dentro(f0 + a, c0 + b)) continue;
        const d = (f0 + a) * 8 + c0 + b;
        const x = t[d];
        if (!x || colorDe(x) !== turno) poner(de, d, pieza);
      }
      if (tipo === 'K') {
        // Enroque: rey y torre sin mover, casillas libres y el rey no pasa por jaque.
        const base = turno === 'b' ? 56 : 0;
        const [corto, largo] = turno === 'b' ? ['K', 'Q'] : ['k', 'q'];
        const torre = turno === 'b' ? 'R' : 'r';
        const otro = rival(turno);
        if (de === base + 4 && !atacada(t, de, otro)) {
          if (p.enroque.includes(corto) && t[base + 7] === torre && !t[base + 5] && !t[base + 6] && !atacada(t, base + 5, otro) && !atacada(t, base + 6, otro)) poner(de, base + 6, pieza, { enroque: 'corto' });
          if (p.enroque.includes(largo) && t[base] === torre && !t[base + 1] && !t[base + 2] && !t[base + 3] && !atacada(t, base + 3, otro) && !atacada(t, base + 2, otro)) poner(de, base + 2, pieza, { enroque: 'largo' });
        }
      }
    } else {
      const dirs = tipo === 'R' ? RECTAS : tipo === 'B' ? DIAGONALES : [...RECTAS, ...DIAGONALES];
      for (const [a, b] of dirs) {
        let [f, k] = [f0 + a, c0 + b];
        while (dentro(f, k)) {
          const x = t[f * 8 + k];
          if (!x) poner(de, f * 8 + k, pieza);
          else {
            if (colorDe(x) !== turno) poner(de, f * 8 + k, pieza);
            break;
          }
          f += a;
          k += b;
        }
      }
    }
  }
  return out;
}

/** Aplica una jugada (que debe ser legal) y devuelve la posición nueva. */
export function mover(p: Posicion, j: Jugada): Posicion {
  const t = p.tablero.slice();
  const blanco = p.turno === 'b';
  t[j.de] = null;
  t[j.a] = j.corona ? ((blanco ? j.corona : j.corona.toLowerCase()) as Pieza) : j.pieza;
  if (j.alPaso) t[j.a + (blanco ? 8 : -8)] = null;
  if (j.enroque) {
    const base = blanco ? 56 : 0;
    const [de, a] = j.enroque === 'corto' ? [base + 7, base + 5] : [base, base + 3];
    t[a] = t[de];
    t[de] = null;
  }
  // Se pierde el derecho a enrocar al mover el rey o una torre, o si capturan la torre.
  let enroque = p.enroque;
  const quitar = (s: string) => (enroque = enroque.replace(new RegExp(`[${s}]`, 'g'), ''));
  if (j.pieza === 'K') quitar('KQ');
  if (j.pieza === 'k') quitar('kq');
  for (const c of [j.de, j.a]) {
    if (c === 63) quitar('K');
    if (c === 56) quitar('Q');
    if (c === 7) quitar('k');
    if (c === 0) quitar('q');
  }
  const peon = j.pieza.toUpperCase() === 'P';
  return {
    tablero: t,
    turno: rival(p.turno),
    enroque,
    alPaso: peon && Math.abs(j.a - j.de) === 16 ? (j.a + j.de) / 2 : null,
    reloj50: peon || j.captura ? 0 : p.reloj50 + 1,
    numero: p.numero + (blanco ? 0 : 1),
  };
}

/** Todas las jugadas legales de quien tiene el turno. */
export function legales(p: Posicion): Jugada[] {
  return candidatas(p).filter((j) => !enJaque(mover(p, j), p.turno));
}

export const legalesDesde = (p: Posicion, de: number) => legales(p).filter((j) => j.de === de);

/** Clave de la posición para contar repeticiones (lo que cuenta según el reglamento). */
export const clave = (p: Posicion) => aFen(p).split(' ').slice(0, 4).join(' ');

function materialInsuficiente(t: (Pieza | null)[]): boolean {
  const resto: { p: string; c: number }[] = [];
  t.forEach((x, i) => x && x.toUpperCase() !== 'K' && resto.push({ p: x.toUpperCase(), c: i }));
  if (resto.length === 0) return true;
  if (resto.length === 1) return resto[0].p === 'B' || resto[0].p === 'N';
  // Solo alfiles, todos sobre casillas del mismo color.
  return resto.every((r) => r.p === 'B') && new Set(resto.map((r) => (fila(r.c) + columna(r.c)) % 2)).size === 1;
}

export type Final = 'mate' | 'ahogado' | 'repeticion' | '50 movimientos' | 'material insuficiente';

/** Cómo ha acabado la partida, o null si sigue. `anteriores` son las claves de las posiciones ya vistas. */
export function final(p: Posicion, anteriores: string[] = []): Final | null {
  if (legales(p).length === 0) return enJaque(p) ? 'mate' : 'ahogado';
  if (materialInsuficiente(p.tablero)) return 'material insuficiente';
  if (p.reloj50 >= 100) return '50 movimientos';
  const k = clave(p);
  if (anteriores.filter((a) => a === k).length >= 3) return 'repeticion';
  return null;
}

const LETRA: Record<string, string> = { K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' };

/** Notación algebraica en español (R rey, D dama, T torre, A alfil, C caballo). */
export function notacion(p: Posicion, j: Jugada): string {
  const despues = mover(p, j);
  const sufijo = legales(despues).length === 0 ? (enJaque(despues) ? '#' : '') : enJaque(despues) ? '+' : '';
  if (j.enroque) return (j.enroque === 'corto' ? 'O-O' : 'O-O-O') + sufijo;
  const tipo = j.pieza.toUpperCase();
  const a = nombreCasilla(j.a);
  if (tipo === 'P') return (j.captura ? 'abcdefgh'[columna(j.de)] + 'x' : '') + a + (j.corona ? '=' + LETRA[j.corona] : '') + sufijo;
  // Si otra pieza igual puede ir a la misma casilla, se dice de cuál se trata.
  const otras = legales(p).filter((o) => o.pieza === j.pieza && o.a === j.a && o.de !== j.de);
  let cual = '';
  if (otras.length) {
    if (!otras.some((o) => columna(o.de) === columna(j.de))) cual = 'abcdefgh'[columna(j.de)];
    else if (!otras.some((o) => fila(o.de) === fila(j.de))) cual = String(8 - fila(j.de));
    else cual = nombreCasilla(j.de);
  }
  return LETRA[tipo] + cual + (j.captura ? 'x' : '') + a + sufijo;
}

/** Cuenta las hojas del árbol de jugadas a cierta profundidad (para comprobar las reglas). */
export function perft(p: Posicion, n: number): number {
  if (n === 0) return 1;
  const js = legales(p);
  if (n === 1) return js.length;
  let total = 0;
  for (const j of js) total += perft(mover(p, j), n - 1);
  return total;
}
