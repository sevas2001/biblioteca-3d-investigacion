import { describe, expect, it } from 'vitest';
import { aFen, casilla, clave, desdeFen, enJaque, FEN_INICIAL, final, inicial, type Jugada, legales, mover, notacion, perft, type Posicion } from './reglas';

/** Juega una lista de jugadas dadas como «e2e4» o «e7e8Q». */
function jugar(p: Posicion, lista: string): Posicion {
  for (const s of lista.split(' ').filter(Boolean)) {
    const j = legales(p).find((x) => x.de === casilla(s.slice(0, 2)) && x.a === casilla(s.slice(2, 4)) && (x.corona ?? '') === s.slice(4));
    if (!j) throw new Error(`jugada ilegal: ${s}`);
    p = mover(p, j);
  }
  return p;
}
const busca = (p: Posicion, s: string): Jugada | undefined => legales(p).find((x) => x.de === casilla(s.slice(0, 2)) && x.a === casilla(s.slice(2, 4)));

describe('reglas del ajedrez', () => {
  it('cuenta bien las jugadas desde la posición inicial (perft)', () => {
    const p = inicial();
    expect(perft(p, 1)).toBe(20);
    expect(perft(p, 2)).toBe(400);
    expect(perft(p, 3)).toBe(8902);
    expect(perft(p, 4)).toBe(197281);
  });
  it('cuenta bien una posición con enroques, capturas al paso y coronaciones (perft)', () => {
    const p = desdeFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
    expect(perft(p, 1)).toBe(48);
    expect(perft(p, 2)).toBe(2039);
    expect(perft(p, 3)).toBe(97862);
    const q = desdeFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1');
    expect(perft(q, 1)).toBe(14);
    expect(perft(q, 2)).toBe(191);
    expect(perft(q, 3)).toBe(2812);
    expect(perft(q, 4)).toBe(43238);
  });
  it('lee y escribe FEN sin cambiarlo', () => {
    expect(aFen(inicial())).toBe(FEN_INICIAL);
    expect(aFen(jugar(inicial(), 'e2e4'))).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
  });
  it('mate del pastor y mate del loco', () => {
    const pastor = jugar(inicial(), 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7');
    expect(final(pastor)).toBe('mate');
    const loco = jugar(inicial(), 'f2f3 e7e5 g2g4');
    expect(notacion(loco, busca(loco, 'd8h4')!)).toBe('Dh4#');
    expect(final(jugar(loco, 'd8h4'))).toBe('mate');
  });
  it('enroque: mueve también la torre, y no se puede con jaque de por medio', () => {
    const p = desdeFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    const corto = mover(p, busca(p, 'e1g1')!);
    expect(corto.tablero[casilla('f1')]).toBe('R');
    expect(corto.tablero[casilla('h1')]).toBeNull();
    expect(corto.enroque).toBe('kq');
    expect(notacion(p, busca(p, 'e1c1')!)).toBe('O-O-O');
    // Una torre negra en f8 vigila f1: no hay enroque corto, sí largo.
    const q = desdeFen('r3kr2/8/8/8/8/8/8/R3K2R w KQq - 0 1');
    expect(busca(q, 'e1g1')).toBeUndefined();
    expect(busca(q, 'e1c1')).toBeDefined();
  });
  it('captura al paso: solo en la jugada siguiente', () => {
    const p = jugar(inicial(), 'e2e4 a7a6 e4e5 d7d5');
    const j = busca(p, 'e5d6')!;
    expect(j.alPaso).toBe(true);
    expect(mover(p, j).tablero[casilla('d5')]).toBeNull();
    expect(busca(jugar(p, 'a2a3 a6a5'), 'e5d6')).toBeUndefined();
  });
  it('coronación: se puede elegir pieza', () => {
    const p = desdeFen('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    const opciones = legales(p).filter((j) => j.de === casilla('a7'));
    expect(opciones.map((j) => j.corona).sort()).toEqual(['B', 'N', 'Q', 'R']);
    expect(mover(p, opciones.find((j) => j.corona === 'N')!).tablero[casilla('a8')]).toBe('N');
    expect(notacion(p, opciones.find((j) => j.corona === 'Q')!)).toBe('a8=D');
  });
  it('ahogado, material insuficiente, 50 movimientos y triple repetición', () => {
    expect(final(desdeFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'))).toBe('ahogado');
    expect(final(desdeFen('8/8/4k3/8/8/3BK3/8/8 w - - 0 1'))).toBe('material insuficiente');
    expect(final(desdeFen('8/8/4k3/8/8/3RK3/8/8 w - - 0 1'))).toBeNull();
    expect(final(desdeFen('8/8/4k3/8/8/3RK3/8/8 w - - 100 80'))).toBe('50 movimientos');
    let p = inicial();
    const vistas = [clave(p)];
    for (const s of 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8'.split(' ')) {
      p = jugar(p, s);
      vistas.push(clave(p));
    }
    expect(final(p, vistas)).toBe('repeticion');
  });
  it('una pieza clavada no puede dejar al rey en jaque', () => {
    const p = desdeFen('4r1k1/8/8/8/8/8/4N3/4K3 w - - 0 1');
    expect(legales(p).some((j) => j.de === casilla('e2'))).toBe(false);
    expect(enJaque(p)).toBe(false);
  });
});
