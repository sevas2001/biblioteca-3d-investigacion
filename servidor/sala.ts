/**
 * Sala compartida: quién está en la biblioteca, dónde, y la partida de ajedrez común.
 *
 * - GET  /api/sala/eventos?id=…  → avisos en directo (Server-Sent Events): «hola» al entrar (quién soy,
 *                                  quién hay y cómo va la partida), «jugadores» cuando alguien entra, sale o
 *                                  cambia de nombre, «pos» con las posiciones que han cambiado y «ajedrez»
 *                                  con la lista de jugadas.
 * - POST /api/sala/posicion      → { id, p: [x, y, z], giro }.
 * - POST /api/sala/nombre        → { id, nombre }.
 * - POST /api/sala/ajedrez       → { id, n, accion: 'jugada' | 'deshacer' | 'nueva', de?, a?, corona? }.
 *                                  `n` es cuántas jugadas cree el cliente que hay: si no coincide, alguien
 *                                  se le adelantó y se le devuelve la partida como está (409).
 *
 * El servidor es quien decide: comprueba cada jugada con las mismas reglas que usa la página.
 * Nada de esto se guarda en disco; al parar el servidor la partida se pierde.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { clave, final, inicial, legalesDesde, mover, type Corona, type Posicion } from '../src/ajedrez/reglas.ts';

export interface Movimiento {
  de: number;
  a: number;
  corona?: Corona;
}

interface Jugador {
  id: string;
  nombre: string;
  invitado: boolean;
  direccion: string;
  res: ServerResponse;
  p: [number, number, number];
  giro: number;
  movido: boolean;
}

const ID = /^[0-9a-f]{16}$/;
const MAX_JUGADORES = 12;
const CADA = 100;

class ErrorSala extends Error {
  constructor(
    readonly codigo: number,
    mensaje: string,
    readonly dato?: unknown,
  ) {
    super(mensaje);
  }
}

/** Un nombre corto y sin caracteres raros, o cadena vacía si no vale. */
export function nombreLimpio(dato: unknown): string {
  if (typeof dato !== 'string') return '';
  return dato.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16);
}

interface Ayudas {
  enviarJson: (res: ServerResponse, codigo: number, dato: unknown) => void;
  leerCuerpo: (req: IncomingMessage) => Promise<Record<string, unknown>>;
}

export function crearSala({ enviarJson, leerCuerpo }: Ayudas) {
  const jugadores = new Map<string, Jugador>();
  let invitados = 0;
  let reloj: ReturnType<typeof setInterval> | null = null;
  // La partida: la lista de jugadas y la posición tras cada una.
  let jugadas: Movimiento[] = [];
  let posiciones: Posicion[] = [inicial()];

  const publico = (j: Jugador) => ({ id: j.id, nombre: j.nombre, invitado: j.invitado, p: j.p, giro: j.giro });
  const lista = () => [...jugadores.values()].map(publico);
  const enviar = (j: Jugador, evento: string, dato: unknown) => j.res.write(`event: ${evento}\ndata: ${JSON.stringify(dato)}\n\n`);
  const atodos = (evento: string, dato: unknown) => jugadores.forEach((j) => enviar(j, evento, dato));

  function latido() {
    const cambios: Record<string, number[]> = {};
    let hay = false;
    for (const j of jugadores.values()) {
      if (!j.movido) continue;
      j.movido = false;
      hay = true;
      cambios[j.id] = [...j.p, j.giro];
    }
    if (hay) atodos('pos', cambios);
  }

  function entrar(req: IncomingMessage, res: ServerResponse, url: URL, invitado: boolean) {
    const id = url.searchParams.get('id') ?? '';
    if (!ID.test(id)) throw new ErrorSala(400, 'Falta el identificador.');
    const anterior = jugadores.get(id);
    if (!anterior && jugadores.size >= MAX_JUGADORES) throw new ErrorSala(503, 'La biblioteca está llena.');
    const direccion = req.socket.remoteAddress ?? '';
    if (anterior && anterior.direccion !== direccion) throw new ErrorSala(403, 'Ese identificador es de otra persona.');
    anterior?.res.end();
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    const nombre = nombreLimpio(url.searchParams.get('nombre')) || anterior?.nombre || (invitado ? `Invitado ${++invitados}` : 'Anfitrión');
    const yo: Jugador = { id, nombre, invitado, direccion, res, p: anterior?.p ?? [0, 1.55, 9], giro: anterior?.giro ?? 0, movido: false };
    jugadores.set(id, yo);
    enviar(yo, 'hola', { yo: { id, nombre, invitado }, jugadores: lista(), ajedrez: { jugadas } });
    atodos('jugadores', lista());
    reloj ??= setInterval(latido, CADA);
    reloj.unref?.();
    req.on('close', () => {
      // Si se ha vuelto a conectar con el mismo id, este cierre es el de la conexión vieja.
      if (jugadores.get(id)?.res !== res) return;
      jugadores.delete(id);
      atodos('jugadores', lista());
      if (!jugadores.size && reloj) {
        clearInterval(reloj);
        reloj = null;
      }
    });
  }

  function quien(req: IncomingMessage, cuerpo: Record<string, unknown>): Jugador {
    const j = typeof cuerpo.id === 'string' ? jugadores.get(cuerpo.id) : undefined;
    if (!j || j.direccion !== (req.socket.remoteAddress ?? '')) throw new ErrorSala(403, 'No estás en la sala.');
    return j;
  }

  const casilla = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 64;

  function ajedrez(cuerpo: Record<string, unknown>) {
    if (cuerpo.n !== jugadas.length) throw new ErrorSala(409, 'La partida ha cambiado.', { jugadas });
    const actual = posiciones[posiciones.length - 1];
    if (cuerpo.accion === 'nueva') {
      jugadas = [];
      posiciones = [inicial()];
    } else if (cuerpo.accion === 'deshacer') {
      if (!jugadas.length) throw new ErrorSala(409, 'No hay nada que deshacer.', { jugadas });
      jugadas = jugadas.slice(0, -1);
      posiciones = posiciones.slice(0, -1);
    } else if (cuerpo.accion === 'jugada') {
      const { de, a } = cuerpo;
      const corona = cuerpo.corona === undefined || cuerpo.corona === null ? undefined : cuerpo.corona;
      if (!casilla(de) || !casilla(a)) throw new ErrorSala(400, 'Jugada mal escrita.');
      if (final(actual, posiciones.map(clave))) throw new ErrorSala(409, 'La partida ha terminado.', { jugadas });
      const j = legalesDesde(actual, de).find((x) => x.a === a && x.corona === corona);
      if (!j) throw new ErrorSala(409, 'Esa jugada no es legal.', { jugadas });
      jugadas = [...jugadas, corona ? { de, a, corona: j.corona } : { de, a }];
      posiciones = [...posiciones, mover(actual, j)];
    } else throw new ErrorSala(400, 'Acción desconocida.');
    atodos('ajedrez', { jugadas });
    return { jugadas };
  }

  return {
    /** Atiende una ruta /api/sala… Devuelve false si la ruta no es suya. */
    async manejar(req: IncomingMessage, res: ServerResponse, url: URL, propia: boolean, invitado: boolean): Promise<boolean> {
      const p = url.pathname;
      if (!p.startsWith('/api/sala/')) return false;
      try {
        if (p === '/api/sala/eventos' && req.method === 'GET') return entrar(req, res, url, invitado), true;
        if (req.method !== 'POST') throw new ErrorSala(405, 'Método no permitido.');
        if (!propia) throw new ErrorSala(403, 'Petición no permitida.');
        const cuerpo = await leerCuerpo(req);
        const j = quien(req, cuerpo);
        if (p === '/api/sala/posicion') {
          const pos = cuerpo.p;
          if (!Array.isArray(pos) || pos.length !== 3 || !pos.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 500) || typeof cuerpo.giro !== 'number' || !Number.isFinite(cuerpo.giro)) throw new ErrorSala(400, 'Posición mal escrita.');
          j.p = [pos[0], pos[1], pos[2]] as [number, number, number];
          j.giro = cuerpo.giro;
          j.movido = true;
          return enviarJson(res, 200, {}), true;
        }
        if (p === '/api/sala/nombre') {
          const nombre = nombreLimpio(cuerpo.nombre);
          if (!nombre) throw new ErrorSala(400, 'Ese nombre no vale.');
          j.nombre = nombre;
          atodos('jugadores', lista());
          return enviarJson(res, 200, { nombre }), true;
        }
        if (p === '/api/sala/ajedrez') return enviarJson(res, 200, ajedrez(cuerpo)), true;
        throw new ErrorSala(404, 'Ruta desconocida.');
      } catch (e) {
        if (!(e instanceof ErrorSala)) throw e;
        enviarJson(res, e.codigo, { error: e.message, ...(e.dato as object | undefined) });
        return true;
      }
    },
    cerrar() {
      if (reloj) clearInterval(reloj);
      reloj = null;
      for (const j of jugadores.values()) j.res.end();
      jugadores.clear();
    },
  };
}
