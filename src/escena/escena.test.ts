import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Catalogo, Elemento } from '../catalogo/esquema';
import { validarCatalogo } from '../catalogo/esquema';
import { accionesPara, resolverTipo } from '../catalogo/tiposArchivo';
import { distribuir, medidasLibro } from './distribucion';
import { ABSIDE, type Caja, cajasNichos, centroHornacina, colisionHornacinas, estructura, EXEDRA, alturaEscaleraEn, huecos, MEDIDAS, nichos, peldanos, rampa, rollos } from './planos';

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
    expect(hs.filter((h) => h.planta === 0).length).toBeGreaterThan(30);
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
