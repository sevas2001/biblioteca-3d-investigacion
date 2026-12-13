import { describe, expect, it } from 'vitest';
import { barandillas, CAPILLA } from './planos';
import { ASCENSOR, distanciaACaja, DURACION_RONDA, estadoRobot, horario, obstaculos, ROBOT } from './ronda';

describe('ronda del robot', () => {
  const { tramos, total } = horario();
  it('es un circuito cerrado: acaba donde empieza, en la planta baja', () => {
    const [a, b] = [estadoRobot(0), estadoRobot(total - 1e-6)];
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.01);
    expect(a.y).toBe(0);
    expect(b.y).toBeCloseTo(0, 6);
    expect(DURACION_RONDA).toBeGreaterThan(120);
    for (let i = 1; i < tramos.length; i++) {
      expect(tramos[i].t0).toBeCloseTo(tramos[i - 1].t1, 9);
      expect(tramos[i].desde).toEqual(tramos[i - 1].hasta);
    }
  });
  it('no atraviesa nada: guarda distancia con todo lo sólido en cada paso', () => {
    const solidos = obstaculos();
    const choques: string[] = [];
    for (const tr of tramos) {
      if (tr.tipo !== 'andar') continue;
      const largo = Math.hypot(tr.hasta[0] - tr.desde[0], tr.hasta[1] - tr.desde[1]);
      const y = tr.planta * ASCENSOR.alto;
      for (let d = 0; d <= largo; d += 0.1) {
        const [x, z] = [tr.desde[0] + ((tr.hasta[0] - tr.desde[0]) * d) / largo, tr.desde[1] + ((tr.hasta[1] - tr.desde[1]) * d) / largo];
        for (const c of solidos) {
          // De cintura para arriba: lo que le llega al cuerpo. El suelo que pisa no cuenta.
          if (distanciaACaja(c, x, z, y + 0.25, y + ROBOT.alto) < ROBOT.radio) choques.push(`(${x.toFixed(1)}, ${z.toFixed(1)}) planta ${tr.planta} con ${c.material} en ${c.centro.map((v) => v.toFixed(1))}`);
        }
      }
    }
    expect([...new Set(choques)]).toEqual([]);
  });
  it('sube y baja en el ascensor, y arriba hay suelo y hueco en la barandilla', () => {
    const sube = tramos.find((t) => t.tipo === 'ascensor' && t.hacia === 1)!;
    const baja = tramos.find((t) => t.tipo === 'ascensor' && t.hacia === 0)!;
    expect(sube.t1).toBeLessThan(baja.t0);
    expect(estadoRobot(sube.t0 + 0.001).y).toBeLessThan(0.01);
    expect(estadoRobot(sube.t1 - 0.001).y).toBeCloseTo(ASCENSOR.alto, 2);
    expect(estadoRobot((sube.t1 + baja.t0) / 2).y).toBe(ASCENSOR.alto);
    // La barandilla del borde deja paso a la plataforma.
    for (const c of barandillas().colision.filter((c) => !c.rotX)) {
      expect(c.centro[0] + c.tamano[0] / 2 <= ASCENSOR.hueco[0] + 1e-6 || c.centro[0] - c.tamano[0] / 2 >= ASCENSOR.hueco[1] - 1e-6).toBe(true);
    }
    expect(ASCENSOR.hueco[0]).toBeLessThan(ASCENSOR.x - ROBOT.radio);
    expect(ASCENSOR.hueco[1]).toBeGreaterThan(ASCENSOR.x + ROBOT.radio);
  });
  it('trabaja: pasa el plumero, coloca libros y visita la capilla', () => {
    const tareas = tramos.filter((t) => t.tipo === 'tarea');
    expect(new Set(tareas.map((t) => t.tarea))).toEqual(new Set(['plumero', 'colocar', 'reverencia']));
    expect(tareas.some((t) => t.planta === 1)).toBe(true);
    const visita = tareas.find((t) => t.tarea === 'reverencia')!;
    expect(visita.desde[0]).toBeGreaterThan(CAPILLA.x0);
    expect(visita.desde[0]).toBeLessThan(CAPILLA.x1);
  });
});
