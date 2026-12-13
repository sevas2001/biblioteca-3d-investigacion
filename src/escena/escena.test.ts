import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Catalogo, Elemento } from '../catalogo/esquema';
import { validarCatalogo } from '../catalogo/esquema';
import { accionesPara, resolverTipo } from '../catalogo/tiposArchivo';
import { ANCHO_BALDA, baldaApuntada, claveHueco, type Colocacion, distribuir, medidasLibro } from './distribucion';
import { aMundo, baseBalda, ABSIDE, type Caja, cajasNichos, centroHornacina, colisionHornacinas, estructura, EXEDRA, alturaEscaleraEn, huecos, MEDIDAS, nichos, peldanos, rampa, rollos, ALTO_CAPITEL, asientos, CAPILLA, marcosCapilla, columnas, mobiliarioCine, piezasMesas, sillas, RADIO_CAPITEL, taller } from './planos';

const ejemplo = JSON.parse(readFileSync(new URL('../../public/catalogo-ejemplo.json', import.meta.url), 'utf8')) as Catalogo;

function catalogoFalso(n: number, carpetas = ['A', 'B', 'C']): Catalogo {
  const elementos: Elemento[] = Array.from({ length: n }, (_, i) => ({
    id: i.toString(16).padStart(16, '0'),
    fuente: 'f',
    tipo: 'archivo',
    nombre: `a${i}.txt`,
    extension: 'txt',
    rutaRelativa: `${carpetas[i % carpetas.length]}/a${i}.txt`,
    carpeta: carpetas[i % carpetas.length],
    tamano: 1000 * (i + 1),
    modificado: '2026-01-01T00:00:00.000Z',
  }));
  return { version: 1, generado: '', fuentes: [{ id: 'f', tipo: 'carpeta', nombre: 'raiz' }], elementos };
}

describe('edificio', () => {
  const hs = huecos();
  it('tiene huecos en las dos plantas y dentro de la sala', () => {
    expect(hs.filter((h) => h.planta === 0).length).toBeGreaterThanOrEqual(29);
    expect(hs.filter((h) => h.planta === 1).length).toBeGreaterThan(10);
    for (const h of hs) {
      expect(Math.abs(h.x)).toBeLessThanOrEqual(MEDIDAS.anchoX / 2);
      expect(Math.abs(h.z)).toBeLessThanOrEqual(MEDIDAS.fondoZ / 2);
      if (h.planta === 1) expect(h.z).toBeLessThan(MEDIDAS.bordeEntreplantaZ);
    }
  });
  it('los huecos no se solapan', () => {
    const anchoMedio = MEDIDAS.estanteria.ancho / 2;
    for (let i = 0; i < hs.length; i++)
      for (let j = i + 1; j < hs.length; j++) {
        const a = hs[i];
        const b = hs[j];
        if (a.planta !== b.planta) continue;
        const caja = (h: typeof a) => {
          const giro = Math.abs(Math.sin(h.rotY)) > 0.5;
          const ex = giro ? MEDIDAS.estanteria.fondo / 2 : anchoMedio;
          const ez = giro ? anchoMedio : MEDIDAS.estanteria.fondo / 2;
          return [h.x - ex, h.x + ex, h.z - ez, h.z + ez];
        };
        const [ax0, ax1, az0, az1] = caja(a);
        const [bx0, bx1, bz0, bz1] = caja(b);
        const solapa = ax0 < bx1 - 1e-6 && bx0 < ax1 - 1e-6 && az0 < bz1 - 1e-6 && bz0 < az1 - 1e-6;
        expect(solapa, `${i} y ${j}`).toBe(false);
      }
  });
  it('el último peldaño queda a ras de la entreplanta y la rampa sigue la escalera', () => {
    const ps = peldanos();
    const ultimo = ps[ps.length - 1];
    expect(ultimo.centro[1] + ultimo.tamano[1] / 2).toBeCloseTo(MEDIDAS.alturaEntreplanta);
    expect(alturaEscaleraEn(MEDIDAS.escalera.inicioZ)).toBe(0);
    expect(alturaEscaleraEn(MEDIDAS.bordeEntreplantaZ)).toBeCloseTo(MEDIDAS.alturaEntreplanta);
    const r = rampa();
    expect(r.rotX!).toBeGreaterThan(0);
    expect(r.rotX!).toBeLessThan(1); // por debajo de maxSlope por defecto de BVHEcctrl (1 rad)
  });
});

describe('ábside, exedra y nichos', () => {
  /** ¿Hay alguna caja (sin girar) de ese material que contenga el punto? */
  const dentro = (cajas: Caja[], p: [number, number, number], material = 'pared') =>
    cajas.some((c) => c.material === material && !c.rotY && !c.rotX && c.centro.every((v, i) => Math.abs(p[i] - v) < c.tamano[i] / 2 - 1e-6));
  const X = MEDIDAS.anchoX / 2;

  it('los arcos del ábside y de la exedra atraviesan el muro, con y sin nichos', () => {
    for (const cajas of [estructura(), estructura(false)]) {
      expect(dentro(cajas, [-X - 0.15, 1.5, ABSIDE.z])).toBe(false);
      expect(dentro(cajas, [-X - 0.15, ABSIDE.jamba + ABSIDE.radio - 0.2, ABSIDE.z + ABSIDE.radio - 0.2])).toBe(false);
      expect(dentro(cajas, [X + 0.1, 1, EXEDRA.z])).toBe(false);
      expect(dentro(cajas, [X + 0.28, 1, EXEDRA.z])).toBe(false);
      // El muro sigue entero justo al lado y por encima.
      expect(dentro(cajas, [-X - 0.15, 1.5, ABSIDE.z + ABSIDE.radio + 0.2])).toBe(true);
      expect(dentro(cajas, [-X - 0.15, ABSIDE.jamba + ABSIDE.radio + 0.3, ABSIDE.z])).toBe(true);
    }
  });
  it('ninguna estantería tapa un arco ni un nicho a ras de suelo', () => {
    const medio = MEDIDAS.estanteria.ancho / 2;
    const bajos = nichos().filter((n) => n.y < MEDIDAS.estanteria.alto);
    expect(bajos.length).toBeGreaterThan(0);
    for (const h of huecos().filter((h) => h.planta === 0)) {
      if (h.pared === 'izquierda') {
        expect(h.z + medio <= ABSIDE.z - ABSIDE.radio + 1e-6 || h.z - medio >= ABSIDE.z + ABSIDE.radio - 1e-6).toBe(true);
        for (const n of bajos.filter((n) => n.muro === 'izquierdo')) expect(h.z + medio <= n.a - n.ancho / 2 + 1e-6 || h.z - medio >= n.a + n.ancho / 2 - 1e-6).toBe(true);
      }
      if (h.pared === 'derecha') expect(h.z + medio <= EXEDRA.z - EXEDRA.radio + 1e-6 || h.z - medio >= EXEDRA.z + EXEDRA.radio - 1e-6).toBe(true);
    }
  });
  it('los nichos calan el muro que se ve pero no el que colisiona, y no asoman al cine', () => {
    const visto = estructura();
    const solido = estructura(false);
    for (const n of nichos()) {
      const y = n.y + n.alto / 2;
      const p: [number, number, number] = n.muro === 'izquierdo' ? [-X - 0.1, y, n.a] : n.muro === 'derecho' ? [X + 0.1, y, n.a] : [n.a, y, MEDIDAS.fondoZ / 2 + 0.1];
      expect(dentro(visto, p), `${n.muro} ${n.a}`).toBe(false);
      expect(dentro(solido, p), `${n.muro} ${n.a}`).toBe(true);
      if (n.muro === 'derecho') {
        expect(n.fondo).toBeLessThan(MEDIDAS.pared);
        // La hoja exterior del muro sigue cerrada detrás del nicho.
        expect(dentro(visto, [X + MEDIDAS.pared - 0.02, y, n.a])).toBe(true);
      }
    }
    expect(cajasNichos().length).toBeGreaterThan(nichos().length * 4);
  });
  it('los nichos están llenos de rollos y todos quedan dentro de su nicho', () => {
    const lista = rollos();
    for (const n of nichos()) {
      const suyos = lista.filter((r) => {
        const [x, y, z] = r.pos;
        const a = n.muro === 'entrada' ? x : z;
        const hondo = n.muro === 'izquierdo' ? -X - x : n.muro === 'derecho' ? x - X : z - MEDIDAS.fondoZ / 2;
        return Math.abs(a - n.a) < n.ancho / 2 && y > n.y && y < n.y + n.alto && hondo > 0 && hondo < n.fondo;
      });
      expect(suyos.length, `${n.muro} ${n.a}`).toBeGreaterThan(10);
      for (const r of suyos) expect(Math.abs((n.muro === 'entrada' ? r.pos[0] : r.pos[2]) - n.a) + r.radio).toBeLessThanOrEqual(n.ancho / 2 + 1e-6);
    }
  });
  it('el ábside y la exedra tienen suelo, muro curvo y sus muebles como obstáculos', () => {
    const c = colisionHornacinas();
    for (const h of [ABSIDE, EXEDRA]) {
      const [cx, cz] = centroHornacina(h);
      expect(dentro(c, [cx + h.lado * h.radio * 0.5, -0.1, cz], 'suelo')).toBe(true);
      // Tramos del muro curvo: su centro queda justo por fuera del radio.
      const tramos = c.filter((k) => k.material === 'pared' && Math.abs(Math.hypot(k.centro[0] - cx, k.centro[2] - cz) - (h.radio + 0.15)) < 1e-6);
      expect(tramos.length).toBeGreaterThanOrEqual(8);
      for (const k of tramos) expect((k.centro[0] - cx) * h.lado).toBeGreaterThan(0);
    }
    expect(c.filter((k) => k.material === 'peldano').length).toBeGreaterThanOrEqual(12);
  });
});

describe('distribución', () => {
  it('coloca todo el catálogo de ejemplo y es determinista', () => {
    const d1 = distribuir(ejemplo, huecos());
    const d2 = distribuir(ejemplo, huecos());
    expect(d1.fuera).toEqual([]);
    expect(d1.libros.length).toBe(ejemplo.elementos.length);
    expect(d1.modo).toBe('grupo-por-estanteria');
    expect(JSON.stringify(d1.libros)).toBe(JSON.stringify(d2.libros));
  });
  it('reparte los grupos entre las dos plantas', () => {
    const hs = huecos();
    const d = distribuir(ejemplo, hs);
    const plantas = new Set(d.grupos.map((g) => hs[g.primerHueco].planta));
    expect(plantas).toEqual(new Set([0, 1]));
  });
  it('cada grupo empieza en una estantería distinta', () => {
    const d = distribuir(ejemplo, huecos());
    const primeros = d.grupos.map((g) => g.primerHueco);
    expect(new Set(primeros).size).toBe(primeros.length);
  });
  it('los libros de una misma balda no se solapan', () => {
    const d = distribuir(catalogoFalso(900), huecos());
    const porBalda = new Map<string, { x: number; z: number; g: number; rot: number }[]>();
    for (const l of d.libros) {
      const k = `${d.huecoDe.get(l.indice)}|${l.posicion[1].toFixed(2)}`;
      // sin altura exacta: agrupamos por hueco y por la balda aproximada (base)
      const base = (l.posicion[1] - l.escala[1] / 2).toFixed(3);
      const clave = `${k.split('|')[0]}|${base}`;
      if (!porBalda.has(clave)) porBalda.set(clave, []);
      porBalda.get(clave)!.push({ x: l.posicion[0], z: l.posicion[2], g: l.escala[0], rot: l.rotY });
    }
    for (const lista of porBalda.values()) {
      const eje = Math.abs(Math.sin(lista[0].rot)) > 0.5 ? 'z' : 'x';
      const orden = lista.map((b) => ({ c: b[eje], g: b.g })).sort((a, b) => a.c - b.c);
      for (let i = 1; i < orden.length; i++) {
        expect(orden[i].c - orden[i - 1].c).toBeGreaterThanOrEqual((orden[i].g + orden[i - 1].g) / 2 - 1e-9);
      }
    }
  });
  it('si no caben por grupos, pasa a modo seguido; lo que sobra queda fuera', () => {
    const pocos = huecos().slice(0, 2);
    const d = distribuir(catalogoFalso(2000, ['A', 'B', 'C', 'D', 'E']), pocos);
    expect(d.modo).toBe('seguido');
    expect(d.fuera.length).toBeGreaterThan(0);
    expect(d.libros.length + d.fuera.length).toBe(2000);
  });
  it('caben al menos 3000 archivos', () => {
    const d = distribuir(catalogoFalso(3000, Array.from({ length: 20 }, (_, i) => `c${i}`)), huecos());
    expect(d.fuera.length).toBe(0);
  });
  it('el grosor del libro crece con el tamaño del archivo y está acotado', () => {
    const [a] = medidasLibro({ id: 'x', tamano: 1e3 });
    const [b] = medidasLibro({ id: 'x', tamano: 1e9 });
    expect(b).toBeGreaterThan(a);
    expect(b).toBeLessThanOrEqual(0.09);
  });
});

describe('libros colocados a mano', () => {
  const hs = huecos();
  const c = catalogoFalso(600);
  const destino = hs.findIndex((h) => h.planta === 1 && h.pared === 'derecha');
  const sitio = (balda: number, orden: number) => ({ hueco: claveHueco(hs[destino]), balda, orden });
  /** Posición de un libro en el sistema de su estantería: [x a lo largo de la balda, base]. */
  const local = (d: ReturnType<typeof distribuir>, indice: number) => {
    const l = d.libros.find((x) => x.indice === indice)!;
    const h = hs[d.huecoDe.get(indice)!];
    const [ox, , oz] = aMundo(h, 0, 0, 0);
    const [ux, , uz] = aMundo(h, 1, 0, 0);
    return { x: (l.posicion[0] - ox) * (ux - ox) + (l.posicion[2] - oz) * (uz - oz), base: l.posicion[1] - h.y - l.escala[1] / 2, grosor: l.escala[0] };
  };

  it('la clave de una estantería es única', () => {
    expect(new Set(hs.map(claveHueco)).size).toBe(hs.length);
  });
  it('el libro va a la balda elegida, a la izquierda, y por orden de llegada', () => {
    const manual: Colocacion = { [c.elementos[10].id]: sitio(2, 5), [c.elementos[400].id]: sitio(2, 1), [c.elementos[77].id]: sitio(0, 9) };
    const d = distribuir(c, hs, manual);
    expect(d.fuera).toEqual([]);
    expect([...d.aMano].sort((a, b) => a - b)).toEqual([10, 77, 400]);
    for (const i of [10, 77, 400]) expect(d.huecoDe.get(i)).toBe(destino);
    const [a, b, abajo] = [local(d, 400), local(d, 10), local(d, 77)];
    expect(a.base).toBeCloseTo(baseBalda(2));
    expect(abajo.base).toBeCloseTo(baseBalda(0));
    // El que llegó antes (orden 1) está pegado al lateral izquierdo; el otro, a continuación.
    expect(a.x - a.grosor / 2).toBeCloseTo(-MEDIDAS.estanteria.ancho / 2 + MEDIDAS.estanteria.lateral + 0.01);
    expect(b.x - b.grosor / 2).toBeGreaterThanOrEqual(a.x + a.grosor / 2);
    expect(b.x - b.grosor / 2).toBeLessThan(a.x + a.grosor / 2 + 0.01);
  });
  it('el reparto automático rodea a los colocados a mano sin pisarlos', () => {
    // La estantería de destino es una que el reparto también usa.
    const libre = distribuir(c, hs);
    const usado = libre.huecoDe.get(0)!;
    const manual: Colocacion = {};
    for (const i of [500, 501, 502, 503]) manual[c.elementos[i].id] = { hueco: claveHueco(hs[usado]), balda: MEDIDAS.estanteria.baldas - 1, orden: i };
    const d = distribuir(c, hs, manual);
    expect(d.libros.length).toBe(600);
    const enBalda = d.libros.filter((l) => d.huecoDe.get(l.indice) === usado).map((l) => local(d, l.indice)).filter((p) => Math.abs(p.base - baseBalda(MEDIDAS.estanteria.baldas - 1)) < 1e-6).sort((p, q) => p.x - q.x);
    expect(enBalda.length).toBeGreaterThan(4);
    for (let i = 1; i < enBalda.length; i++) expect(enBalda[i].x - enBalda[i - 1].x).toBeGreaterThanOrEqual((enBalda[i].grosor + enBalda[i - 1].grosor) / 2 - 1e-9);
    const ultimo = enBalda[enBalda.length - 1];
    expect(ultimo.x + ultimo.grosor / 2).toBeLessThanOrEqual(-MEDIDAS.estanteria.ancho / 2 + MEDIDAS.estanteria.lateral + 0.01 + ANCHO_BALDA + 1e-9);
  });
  it('un sitio que ya no existe o una balda llena no cuentan: el libro vuelve al reparto', () => {
    const d1 = distribuir(c, hs, { [c.elementos[3].id]: { hueco: '0|fondo|99.0', balda: 1, orden: 1 }, [c.elementos[4].id]: sitio(99, 1), [c.elementos[5].id]: sitio(1.5, 1) });
    expect(d1.aMano.size).toBe(0);
    expect(JSON.stringify(d1.libros)).toBe(JSON.stringify(distribuir(c, hs).libros));
    const lleno: Colocacion = {};
    c.elementos.slice(0, 200).forEach((e, i) => (lleno[e.id] = sitio(4, i)));
    const d2 = distribuir(c, hs, lleno);
    expect(d2.aMano.size).toBeGreaterThan(10);
    expect(d2.aMano.size).toBeLessThan(200);
    expect(d2.libros.length).toBe(600);
  });
  it('la retícula elige la balda que tiene delante y no las de su espalda', () => {
    const h = hs[destino];
    const e = MEDIDAS.estanteria;
    // A un metro del frente, a la altura del centro de la balda 3, mirando al mueble.
    const yBalda = h.y + (baseBalda(3) + baseBalda(4)) / 2;
    const ojo = aMundo(h, 0.3, 0, e.fondo / 2 + 1);
    const hacia = aMundo(h, 0.3, 0, e.fondo / 2);
    const dir: [number, number, number] = [hacia[0] - ojo[0], 0, hacia[2] - ojo[2]];
    const r = baldaApuntada([ojo[0], yBalda, ojo[2]], dir, hs, 3.5);
    expect(r).toMatchObject({ hueco: destino, balda: 3 });
    expect(r!.distancia).toBeCloseTo(1);
    expect(baldaApuntada([ojo[0], yBalda, ojo[2]], [-dir[0], 0, -dir[2]], hs, 3.5)?.hueco).not.toBe(destino);
    expect(baldaApuntada([ojo[0], yBalda, ojo[2]], dir, hs, 0.5)).toBeNull();
    // Por encima del mueble no hay balda.
    expect(baldaApuntada([ojo[0], h.y + e.alto + 0.3, ojo[2]], dir, hs, 3.5)).toBeNull();
  });
});

describe('catálogo y tipos', () => {
  it('el catálogo de ejemplo es válido', () => {
    expect(validarCatalogo(ejemplo)).toEqual([]);
  });
  it('detecta ids repetidos y fuentes desconocidas', () => {
    const c = catalogoFalso(3);
    c.elementos[1].id = c.elementos[0].id;
    c.elementos[2].fuente = 'otra';
    const errores = validarCatalogo(c);
    expect(errores.some((e) => e.includes('repetido'))).toBe(true);
    expect(errores.some((e) => e.includes('fuente desconocida'))).toBe(true);
  });
  it('resuelve tipos conocidos y desconocidos', () => {
    expect(resolverTipo('PDF').vista).toBe('pdf');
    expect(resolverTipo('.md').categoria).toBe('texto');
    expect(resolverTipo('xyz').conocido).toBe(false);
  });
  it('no ofrece descargar ejecutables ni ver formatos sin vista previa', () => {
    const exe = accionesPara(resolverTipo('exe')).map((a) => a.id);
    expect(exe).not.toContain('descargar');
    expect(exe).not.toContain('ver');
    expect(accionesPara(resolverTipo('mp4')).map((a) => a.id)).toContain('ver');
  });
});

describe('columnas grandes', () => {
  it('son más delgadas que el capitel original y dejan libre el pasillo central', () => {
    const grandes = columnas().filter((c) => c.gigante);
    expect(grandes).toHaveLength(4);
    for (const c of grandes) {
      expect(c.radio).toBeLessThan(RADIO_CAPITEL);
      expect(Math.abs(c.x) - c.radio * 1.55).toBeGreaterThan(4);
    }
  });
  it('cada una lleva su capitel encogido a su medida, rematando justo arriba', () => {
    const capiteles = taller().piezas.filter((p) => p.modelo === 'capitel');
    const grandes = columnas().filter((c) => c.gigante);
    expect(capiteles).toHaveLength(grandes.length);
    for (const c of grandes) {
      const suyo = capiteles.find((p) => p.pos[0] === c.x && p.pos[2] === c.z)!;
      expect(suyo.escala).toBeCloseTo(c.radio / RADIO_CAPITEL, 6);
      expect(suyo.pos[1] + ALTO_CAPITEL * suyo.escala!).toBeCloseTo(c.alto, 6);
    }
  });
});

describe('asientos', () => {
  const solidos = [...piezasMesas().colision, ...mobiliarioCine().colision];
  const enCaja = (c: Caja, p: [number, number, number], margen = 0) => p.every((v, i) => Math.abs(v - c.centro[i]) < c.tamano[i] / 2 + margen);
  it('hay sillas en las mesas, y bancos en la exedra y el cine', () => {
    expect(sillas()).toHaveLength(8);
    const nombres = new Set(asientos().map((a) => a.nombre));
    expect(nombres).toEqual(new Set(['Silla', 'Banco', 'Banco del cine']));
  });
  it('al levantarse se queda de pie en un sitio libre, cerca del asiento', () => {
    for (const a of asientos()) {
      expect(Math.hypot(a.salida[0] - a.pos[0], a.salida[2] - a.pos[2]), a.nombre).toBeLessThan(1.2);
      // La cápsula tiene 0,3 m de radio: no puede quedar metida en un mueble.
      for (const c of solidos) expect(enCaja(c, [a.salida[0], c.centro[1], a.salida[2]], 0.3), `${a.nombre} en ${a.pos}`).toBe(false);
      expect(Math.hypot(...a.hacia)).toBeCloseTo(1, 6);
    }
  });
});

describe('capilla del altar', () => {
  it('la puerta se abre donde no hay estantería y deja paso', () => {
    const { z0, z1 } = CAPILLA.puerta;
    for (const h of huecos().filter((h) => h.pared === 'izquierda' && h.planta === 0)) expect(h.z + 1 <= z0 + 1e-6 || h.z - 1 >= z1 - 1e-6, `estantería en z=${h.z}`).toBe(true);
    const muros = estructura(false).filter((c) => c.material === 'pared');
    const tapado = (p: [number, number, number]) => muros.some((c) => p.every((v, i) => Math.abs(v - c.centro[i]) < c.tamano[i] / 2));
    expect(tapado([-MEDIDAS.anchoX / 2 - 0.15, 1.5, (z0 + z1) / 2])).toBe(false);
    expect(tapado([-MEDIDAS.anchoX / 2 - 0.15, 1.5, z0 - 0.5])).toBe(true);
  });
  it('tiene sitio para más de cincuenta cuadros, todos dentro de la sala y sin pisarse', () => {
    const ms = marcosCapilla();
    expect(ms.length).toBeGreaterThanOrEqual(53);
    for (const m of ms) {
      expect(m.pos[0]).toBeGreaterThan(CAPILLA.x0);
      expect(m.pos[0]).toBeLessThan(CAPILLA.x1);
      expect(m.pos[2]).toBeGreaterThan(CAPILLA.z0);
      expect(m.pos[2]).toBeLessThan(CAPILLA.z1);
    }
    for (let i = 1; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) if (ms[i].rotY === ms[j].rotY && Math.abs(ms[i].pos[1] - ms[j].pos[1]) < 0.5) expect(Math.hypot(ms[i].pos[0] - ms[j].pos[0], ms[i].pos[2] - ms[j].pos[2])).toBeGreaterThan(0.6);
  });
});
