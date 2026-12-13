/**
 * Sala compartida: la conexión con el servidor local para saber quién más está en la biblioteca
 * y compartir la partida de ajedrez. Sin servidor (página estática) no hace nada.
 */
import { create } from 'zustand';
import { enlazarRemoto, type Movimiento, type Orden, useAjedrez } from '../ajedrez/partida';

export interface Companero {
  id: string;
  nombre: string;
  invitado: boolean;
}

export interface Red {
  activa: boolean;
  escuchando: boolean;
  puerto: number;
  direcciones: string[];
  conmutable: boolean;
}

interface EstadoSala {
  conectada: boolean;
  yo: Companero | null;
  /** Los demás (yo no estoy en la lista). */
  otros: Companero[];
  /** Soy un invitado en la biblioteca de otra persona. */
  invitado: boolean;
  /** Solo para el dueño: cómo está la red local. */
  red: Red | null;
}

export const useSala = create<EstadoSala>(() => ({ conectada: false, yo: null, otros: [], invitado: false, red: null }));

/** Última posición conocida de cada uno: [x, y, z, giro]. Se lee en cada fotograma, por eso no va en el estado. */
export const posiciones = new Map<string, number[]>();

const CLAVE_NOMBRE = 'biblioteca.nombre';
export function nombreGuardado(): string {
  try {
    return localStorage.getItem(CLAVE_NOMBRE) ?? '';
  } catch {
    return '';
  }
}

// crypto.randomUUID no existe al entrar por http desde otro equipo; getRandomValues sí.
const id = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function mandar(ruta: string, cuerpo: Record<string, unknown>): Promise<Response | null> {
  try {
    return await fetch(`/api/sala/${ruta}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...cuerpo }) });
  } catch {
    return null;
  }
}

/** Las órdenes del ajedrez van de una en una, en el orden en que se dieron. */
let cola: Promise<unknown> = Promise.resolve();
let pendientes = 0;
/** Lo último que ha dicho el servidor mientras aún había órdenes mías de camino. */
let aplazada: Movimiento[] | null = null;
function ordenAjedrez(orden: Orden) {
  pendientes++;
  cola = cola.then(async () => {
    const r = await mandar('ajedrez', orden);
    // Si el servidor no la acepta (alguien movió antes), manda la partida como está.
    if (r && r.status === 409) aplazada = ((await r.json()) as { jugadas: Movimiento[] }).jugadas;
    if (--pendientes === 0 && aplazada) {
      useAjedrez.getState().cargar(aplazada);
      aplazada = null;
    }
  });
}
/** La partida que llega del servidor: se aplica ya, o al terminar de mandar lo mío para no deshacerlo a medias. */
function recibirPartida(jugadas: Movimiento[]) {
  if (pendientes) aplazada = jugadas;
  else useAjedrez.getState().cargar(jugadas);
}

function recibirJugadores(lista: (Companero & { p: number[]; giro: number })[]) {
  const vivos = new Set(lista.map((j) => j.id));
  for (const k of posiciones.keys()) if (!vivos.has(k)) posiciones.delete(k);
  for (const j of lista) if (!posiciones.has(j.id)) posiciones.set(j.id, [...j.p, j.giro]);
  const yo = lista.find((j) => j.id === id);
  useSala.setState({ otros: lista.filter((j) => j.id !== id).map(({ id, nombre, invitado }) => ({ id, nombre, invitado })), ...(yo ? { yo: { id, nombre: yo.nombre, invitado: yo.invitado } } : {}) });
}

let fuente: EventSource | null = null;

/** Abre la conexión (una sola vez). */
export function conectarSala() {
  if (fuente || typeof EventSource === 'undefined') return;
  void leerRed();
  fuente = new EventSource(`/api/sala/eventos?id=${id}&nombre=${encodeURIComponent(nombreGuardado())}`);
  let abierta = false;
  fuente.onopen = () => (abierta = true);
  fuente.onerror = () => {
    useSala.setState({ conectada: false });
    // Sin servidor local no hay sala: se deja de intentar y el ajedrez se juega solo en esta página.
    if (!abierta) {
      fuente?.close();
      enlazarRemoto(null);
    }
  };
  const dato = <T,>(e: Event) => JSON.parse((e as MessageEvent<string>).data) as T;
  fuente.addEventListener('hola', (e) => {
    const d = dato<{ yo: Companero; jugadores: (Companero & { p: number[]; giro: number })[]; ajedrez: { jugadas: Movimiento[] } }>(e);
    useSala.setState({ conectada: true, yo: d.yo, invitado: d.yo.invitado });
    recibirJugadores(d.jugadores);
    recibirPartida(d.ajedrez.jugadas);
    enlazarRemoto(ordenAjedrez);
  });
  fuente.addEventListener('jugadores', (e) => recibirJugadores(dato(e)));
  fuente.addEventListener('pos', (e) => {
    for (const [k, v] of Object.entries(dato<Record<string, number[]>>(e))) if (k !== id) posiciones.set(k, v);
  });
  fuente.addEventListener('ajedrez', (e) => recibirPartida(dato<{ jugadas: Movimiento[] }>(e).jugadas));
}

let ultima = '';
let enVuelo = false;
/** Cuenta al servidor dónde estoy (como mucho una petición a la vez, y solo si me he movido). */
export function enviarPosicion(p: [number, number, number], giro: number) {
  if (!useSala.getState().conectada || enVuelo) return;
  const cuerpo = { p: p.map((v) => +v.toFixed(2)), giro: +giro.toFixed(2) };
  const firma = JSON.stringify(cuerpo);
  if (firma === ultima) return;
  ultima = firma;
  enVuelo = true;
  void mandar('posicion', cuerpo).finally(() => (enVuelo = false));
}

export async function cambiarNombre(nombre: string): Promise<boolean> {
  try {
    localStorage.setItem(CLAVE_NOMBRE, nombre);
  } catch {
    /* sin almacenamiento: el nombre dura lo que dure la página */
  }
  return (await mandar('nombre', { nombre }))?.ok ?? false;
}

/** Pregunta al servidor si soy el dueño o un invitado y cómo está la red local. */
export async function leerRed() {
  try {
    const r = await fetch('/api/yo', { cache: 'no-store' });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return;
    const d = (await r.json()) as { invitado: boolean; red?: Red };
    useSala.setState({ invitado: d.invitado, red: d.red ?? null });
  } catch {
    /* sin servidor */
  }
}

/** Abre o cierra la biblioteca a la red local. El servidor se reinicia y la página se recarga sola. */
export async function ponerRed(activa: boolean): Promise<string | null> {
  try {
    const r = await fetch('/api/red', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ activa }) });
    const d = (await r.json()) as { error?: string; reiniciando?: boolean };
    if (!r.ok) return d.error ?? 'No se pudo cambiar.';
    // Mientras el servidor se reinicia no contesta: se le da un momento antes de volver a preguntar.
    await new Promise((ok) => setTimeout(ok, d.reiniciando ? 2500 : 0));
    await leerRed();
    return null;
  } catch {
    return 'No se pudo hablar con el servidor.';
  }
}
