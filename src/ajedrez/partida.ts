/** La partida en curso de la sala de ajedrez: posición, historial y lo que el jugador tiene seleccionado. */
import { create } from 'zustand';
import { clave, colorDe, type Corona, final, type Final, inicial, type Jugada, legalesDesde, mover, notacion, type Posicion } from './reglas';

interface Paso {
  antes: Posicion;
  jugada: Jugada;
  texto: string;
}

interface EstadoAjedrez {
  posicion: Posicion;
  pasos: Paso[];
  /** Casilla a la que apunta la retícula. */
  casilla: number | null;
  seleccion: number | null;
  destinos: Jugada[];
  /** Peón que ha llegado al final y espera a que se elija pieza. */
  corona: { de: number; a: number } | null;
  final: Final | null;
  /** Aviso de «pulsa otra vez para empezar de nuevo». */
  confirmarNueva: boolean;
  pulsar: () => boolean;
  coronar: (c: Corona) => void;
  deshacer: () => void;
  nueva: () => void;
}

const vistas = (pasos: Paso[], p: Posicion) => [...pasos.map((x) => clave(x.antes)), clave(p)];

export const useAjedrez = create<EstadoAjedrez>((set, get) => {
  const jugar = (j: Jugada) => {
    const s = get();
    const posicion = mover(s.posicion, j);
    const pasos = [...s.pasos, { antes: s.posicion, jugada: j, texto: notacion(s.posicion, j) }];
    set({ posicion, pasos, seleccion: null, destinos: [], corona: null, final: final(posicion, vistas(pasos, posicion)), confirmarNueva: false });
  };
  return {
    posicion: inicial(),
    pasos: [],
    casilla: null,
    seleccion: null,
    destinos: [],
    corona: null,
    final: null,
    confirmarNueva: false,
    pulsar: () => {
      const s = get();
      if (s.casilla === null) return false;
      if (s.final || s.corona) return true;
      const c = s.casilla;
      const hacia = s.destinos.filter((j) => j.a === c);
      if (s.seleccion !== null && hacia.length) {
        // Coronación: hay una jugada por pieza posible; se pregunta cuál.
        if (hacia[0].corona) set({ corona: { de: hacia[0].de, a: c } });
        else jugar(hacia[0]);
        return true;
      }
      const pieza = s.posicion.tablero[c];
      if (pieza && colorDe(pieza) === s.posicion.turno && c !== s.seleccion) set({ seleccion: c, destinos: legalesDesde(s.posicion, c) });
      else set({ seleccion: null, destinos: [] });
      return true;
    },
    coronar: (c) => {
      const s = get();
      if (!s.corona) return;
      const j = s.destinos.find((x) => x.a === s.corona!.a && x.corona === c);
      if (j) jugar(j);
    },
    deshacer: () => {
      const s = get();
      if (s.corona) return set({ corona: null });
      const ultimo = s.pasos[s.pasos.length - 1];
      if (!ultimo) return;
      set({ posicion: ultimo.antes, pasos: s.pasos.slice(0, -1), seleccion: null, destinos: [], final: null, confirmarNueva: false });
    },
    nueva: () => {
      const s = get();
      // Con una partida empezada y sin acabar, hay que pedirlo dos veces.
      if (s.pasos.length && !s.final && !s.confirmarNueva) return set({ confirmarNueva: true });
      set({ posicion: inicial(), pasos: [], seleccion: null, destinos: [], corona: null, final: null, confirmarNueva: false });
    },
  };
});

export const NOMBRE_PIEZA: Record<string, string> = { P: 'peón', N: 'caballo', B: 'alfil', R: 'torre', Q: 'dama', K: 'rey' };
export const BANDO = { b: 'blancas', n: 'negras' } as const;

/** Frase con cómo va la partida. */
export function situacion(s: Pick<EstadoAjedrez, 'posicion' | 'final'>): string {
  const turno = BANDO[s.posicion.turno];
  if (s.final === 'mate') return `Jaque mate: ganan las ${BANDO[s.posicion.turno === 'b' ? 'n' : 'b']}`;
  if (s.final === 'ahogado') return 'Tablas: rey ahogado';
  if (s.final === 'repeticion') return 'Tablas: triple repetición';
  if (s.final === '50 movimientos') return 'Tablas: 50 movimientos sin capturas ni peones';
  if (s.final === 'material insuficiente') return 'Tablas: no queda material para dar mate';
  return `Juegan las ${turno}`;
}
