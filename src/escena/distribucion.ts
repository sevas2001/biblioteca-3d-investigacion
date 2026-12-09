/**
 * Coloca los elementos del catálogo como libros en los huecos de estantería.
 * Función pura: mismo catálogo → misma biblioteca.
 *
 * Reglas:
 * - Se agrupa por fuente y primera subcarpeta ("Apuntes", "Fotos"...).
 * - Cada grupo empieza en una estantería nueva, con un rótulo, y los grupos
 *   se reparten entre planta baja y entreplanta.
 * - Dentro del grupo, orden por subcarpeta y luego por nombre.
 * - Se llena de la balda de arriba a la de abajo, de izquierda a derecha.
 * - Si no caben empezando cada grupo en estantería nueva, se colocan seguidos.
 * - Lo que no cabe queda fuera de la escena (sigue en la lista).
 */
import type { Catalogo, Elemento } from '../catalogo/esquema';
import { aMundo, baseBalda, type Hueco, MEDIDAS } from './planos';

export interface Libro {
  /** Índice en catalogo.elementos. */
  indice: number;
  posicion: [number, number, number];
  rotY: number;
  /** [grosor, alto, fondo] */
  escala: [number, number, number];
}

export interface Grupo {
  clave: string;
  titulo: string;
  /** Índices de elementos del grupo, en orden. */
  indices: number[];
  /** Hueco (estantería) donde empieza; -1 si no entró. */
  primerHueco: number;
  /** Huecos que ocupa (para rótulos o el minimapa futuro). */
  huecos: number[];
}

export interface Distribucion {
  libros: Libro[];
  grupos: Grupo[];
  /** Índices de elementos que no caben en la escena. */
  fuera: number[];
  /** Hueco que ocupa cada elemento colocado (índice de elemento → hueco). */
  huecoDe: Map<number, number>;
  modo: 'grupo-por-estanteria' | 'seguido';
}

const HOLGURA = 0.004;

/** Número pseudoaleatorio estable en [0, 1) a partir de un texto. */
export function azarDe(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 2 ** 32;
}

export function medidasLibro(e: Pick<Elemento, 'id' | 'tamano'>): [number, number, number] {
  const grosor = 0.02 + 0.006 * Math.log10(Math.max(0, e.tamano) + 10);
  const r = azarDe(e.id);
  const alto = 0.24 + r * 0.09;
  const fondo = 0.17 + ((r * 7) % 1) * 0.05;
  return [Math.min(grosor, 0.09), alto, fondo];
}

export function claveGrupo(catalogo: Catalogo, e: Elemento): { clave: string; titulo: string } {
  const fuente = catalogo.fuentes.find((f) => f.id === e.fuente);
  const nombreFuente = fuente?.nombre ?? 'Sin fuente';
  const primera = e.carpeta ? e.carpeta.split('/')[0] : '';
  const varias = catalogo.fuentes.length > 1;
  const titulo = primera ? (varias ? `${nombreFuente} / ${primera}` : primera) : varias ? nombreFuente : `${nombreFuente} (raíz)`;
  return { clave: `${e.fuente}|${primera}`, titulo };
}

export function agrupar(catalogo: Catalogo): Grupo[] {
  const mapa = new Map<string, Grupo>();
  catalogo.elementos.forEach((e, i) => {
    const { clave, titulo } = claveGrupo(catalogo, e);
    let g = mapa.get(clave);
    if (!g) mapa.set(clave, (g = { clave, titulo, indices: [], primerHueco: -1, huecos: [] }));
    g.indices.push(i);
  });
  const grupos = [...mapa.values()];
  const cmp = new Intl.Collator('es', { numeric: true, sensitivity: 'base' }).compare;
  for (const g of grupos) {
    g.indices.sort((a, b) => {
      const ea = catalogo.elementos[a];
      const eb = catalogo.elementos[b];
      return cmp(ea.carpeta, eb.carpeta) || cmp(ea.nombre, eb.nombre);
    });
  }
  grupos.sort((a, b) => cmp(a.titulo, b.titulo));
  return grupos;
}

/** Cursor que recorre las baldas de una lista de huecos colocando libros. */
class Cursor {
  private pos = 0;
  balda: number = MEDIDAS.estanteria.baldas - 1;
  x = 0; // avance dentro de la balda, desde el lateral izquierdo
  private readonly util = MEDIDAS.estanteria.ancho - 2 * MEDIDAS.estanteria.lateral - 0.02;
  /** @param huecos índices globales de los huecos que recorre, en orden. */
  constructor(readonly huecos: number[]) {}

  private get fresco() {
    return this.x === 0 && this.balda === MEDIDAS.estanteria.baldas - 1;
  }
  get agotado() {
    return this.pos >= this.huecos.length;
  }
  /** Fracción de estanterías ya empezadas. */
  get ocupacion() {
    return this.huecos.length ? (this.pos + (this.fresco ? 0 : 1)) / this.huecos.length : 1;
  }
  nuevaEstanteria() {
    if (this.fresco) return;
    this.pos++;
    this.balda = MEDIDAS.estanteria.baldas - 1;
    this.x = 0;
  }
  /** Devuelve [hueco global, balda, x izquierda] para un libro de ese grosor, o null si no queda sitio. */
  colocar(grosor: number): [number, number, number] | null {
    while (!this.agotado) {
      if (this.x + grosor <= this.util) {
        const r: [number, number, number] = [this.huecos[this.pos], this.balda, this.x];
        this.x += grosor + HOLGURA;
        return r;
      }
      this.x = 0;
      if (this.balda > 0) this.balda--;
      else {
        this.pos++;
        this.balda = MEDIDAS.estanteria.baldas - 1;
      }
    }
    return null;
  }
}

/**
 * Reparte los grupos entre las dos plantas: cada grupo nuevo va a la planta
 * con menos ocupación relativa (empate: planta baja). Así la entreplanta
 * también tiene libros aunque el catálogo sea pequeño. Si una planta se
 * llena a mitad de grupo, el grupo sigue en la otra.
 */
export function distribuir(catalogo: Catalogo, huecos: Hueco[]): Distribucion {
  const indicesDePlanta = (p: 0 | 1) => huecos.map((h, i) => (h.planta === p ? i : -1)).filter((i) => i >= 0);
  const intento = (porEstanteria: boolean) => {
    const grupos = agrupar(catalogo);
    const zonas = [new Cursor(indicesDePlanta(0)), new Cursor(indicesDePlanta(1))].filter((c) => c.huecos.length);
    const libros: Libro[] = [];
    const fuera: number[] = [];
    const huecoDe = new Map<number, number>();
    const e = MEDIDAS.estanteria;
    const izquierda = -e.ancho / 2 + e.lateral + 0.01;
    const elegirZona = () => {
      const libres = zonas.filter((z) => !z.agotado);
      if (!libres.length) return null;
      // En modo seguido se llena en orden (primero la planta baja) para no dejar huecos.
      if (!porEstanteria) return libres[0];
      return libres.reduce((a, b) => (b.ocupacion < a.ocupacion - 1e-9 ? b : a));
    };
    for (const g of grupos) {
      let zona = elegirZona();
      if (porEstanteria) zona?.nuevaEstanteria();
      for (const i of g.indices) {
        const el = catalogo.elementos[i];
        const [grosor, alto, fondo] = medidasLibro(el);
        let sitio = zona?.colocar(grosor) ?? null;
        while (!sitio && zona) {
          zona = elegirZona();
          if (zona && porEstanteria) zona.nuevaEstanteria();
          sitio = zona?.colocar(grosor) ?? null;
        }
        if (!sitio) {
          fuera.push(i);
          continue;
        }
        const [hi, balda, x] = sitio;
        if (g.primerHueco < 0) g.primerHueco = hi;
        if (!g.huecos.includes(hi)) g.huecos.push(hi);
        const h = huecos[hi];
        const lx = izquierda + x + grosor / 2;
        const ly = baseBalda(balda) + alto / 2;
        const lz = e.fondo / 2 - 0.015 - fondo / 2;
        libros.push({ indice: i, posicion: aMundo(h, lx, ly, lz), rotY: h.rotY, escala: [grosor, alto, fondo] });
        huecoDe.set(i, hi);
      }
    }
    return { libros, grupos, fuera, huecoDe };
  };

  const porGrupo = intento(true);
  if (porGrupo.fuera.length === 0) return { ...porGrupo, modo: 'grupo-por-estanteria' };
  const seguido = intento(false);
  return { ...seguido, modo: 'seguido' };
}
