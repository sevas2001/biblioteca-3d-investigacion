import { useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Color, Euler, InstancedBufferAttribute, type InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { resolverTipo } from '../catalogo/tiposArchivo';
import { ALTA } from '../calidad';
import { useEstado } from '../estado';
import { azarDe } from './distribucion';
import { luzFijaEnShader } from './luzFija';
import { type Mate, mate } from './materiales';
import { lomos, VARIANTES_LOMO } from './texturas';

const RESALTE = new Color('#ffe9a6');

/** Color del cuero de un libro: el de su categoría con un poco de variación. */
export function colorLibro(extension: string, id: string, destino = new Color()): Color {
  const base = destino.set(resolverTipo(extension).info.color);
  const v = 0.8 + azarDe(id + 'c') * 0.4;
  return base.multiplyScalar(v);
}

/**
 * Material de las tapas: cuero teñido por el color de cada libro, con nervios
 * en relieve y filetes dorados. Cada instancia elige uno de los lomos del
 * atlas con el atributo `aLomo` (un pequeño parche del shader estándar).
 */
export function materialTapas(): Mate {
  const t = lomos();
  // Cuero encerado: brilla un poco al acercar el farol.
  const m = mate({ map: t.map, bumpMap: t.bump, bumpScale: 2.5, emissiveMap: t.dorado, emissive: '#ffffff', emissiveIntensity: 0.32 }, { rugosidad: 0.5 });
  m.onBeforeCompile = (shader) => {
    luzFijaEnShader(shader);
    const ancho = (1 / VARIANTES_LOMO).toFixed(4);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', 'attribute float aLomo;\n#include <common>')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        #ifdef USE_MAP
          vMapUv.x = (vMapUv.x + aLomo) * ${ancho};
        #endif
        #ifdef USE_BUMPMAP
          vBumpMapUv.x = (vBumpMapUv.x + aLomo) * ${ancho};
        #endif
        #ifdef USE_EMISSIVEMAP
          vEmissiveMapUv.x = (vEmissiveMapUv.x + aLomo) * ${ancho};
        #endif`,
      );
  };
  return m;
}

/**
 * Todos los libros en dos InstancedMesh (tapas y bloque de páginas): dos draw
 * calls para miles de archivos.
 */
export function Libros() {
  const catalogo = useEstado((s) => s.catalogo);
  const distribucion = useEstado((s) => s.distribucion);
  const mirando = useEstado((s) => s.mirando);
  const llevando = useEstado((s) => s.llevando);
  const tapas = useRef<InstancedMesh>(null);
  const paginas = useRef<InstancedMesh>(null);
  const libros = distribucion?.libros ?? [];
  const geometria = useMemo(() => {
    const g = new BoxGeometry(1, 1, 1);
    g.setAttribute('aLomo', new InstancedBufferAttribute(new Float32Array(Math.max(1, libros.length)), 1));
    return g;
  }, [libros.length]);
  const geometriaPaginas = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const material = useMemo(materialTapas, []);
  const materialPaginas = useMemo(() => mate({ color: '#d8c9a3' }, { rugosidad: 0.95 }), []);
  /** Índice de elemento → índice de instancia. */
  const instanciaDe = useMemo(() => new Map(libros.map((l, i) => [l.indice, i])), [libros]);
  const anterior = useRef<number | null>(null);

  useLayoutEffect(() => {
    const m = tapas.current;
    const pg = paginas.current;
    if (!m || !pg || !catalogo) return;
    const mtx = new Matrix4();
    const q = new Quaternion();
    const e = new Euler();
    const p = new Vector3();
    const s = new Vector3();
    const c = new Color();
    const lomo = geometria.getAttribute('aLomo') as InstancedBufferAttribute;
    libros.forEach((l, i) => {
      const el = catalogo.elementos[l.indice];
      e.set(0, l.rotY, 0);
      q.setFromEuler(e);
      // El libro que se lleva en la mano deja su hueco en el estante.
      const oculto = l.indice === llevando;
      mtx.compose(p.set(...l.posicion), q, oculto ? s.set(0, 0, 0) : s.set(...l.escala));
      m.setMatrixAt(i, mtx);
      m.setColorAt(i, colorLibro(el.extension, el.id, c));
      lomo.setX(i, Math.floor(azarDe(el.id + 'l') * VARIANTES_LOMO));
      // Bloque de páginas: más estrecho que las tapas y 3 mm más alto, para que asome por arriba.
      mtx.compose(p.set(l.posicion[0], l.posicion[1] + 0.0015, l.posicion[2]), q, oculto ? s.set(0, 0, 0) : s.set(l.escala[0] * 0.7, l.escala[1] + 0.003, l.escala[2] * 0.96));
      pg.setMatrixAt(i, mtx);
    });
    lomo.needsUpdate = true;
    for (const x of [m, pg]) {
      x.count = libros.length;
      x.instanceMatrix.needsUpdate = true;
      x.computeBoundingSphere();
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    // Sin esto el raycast usa la esfera de la caja unidad y no acierta ningún libro.
    m.computeBoundingBox();
    m.userData.indiceDeInstancia = libros.map((l) => l.indice);
    anterior.current = null;
    useEstado.setState({ mallaLibros: m });
    return () => useEstado.setState({ mallaLibros: null });
  }, [catalogo, libros, geometria, llevando]);

  // Resalta el libro al que apunta la retícula.
  useLayoutEffect(() => {
    const m = tapas.current;
    if (!m || !catalogo || !m.instanceColor) return;
    const c = new Color();
    if (anterior.current !== null) {
      const i = instanciaDe.get(anterior.current);
      const el = catalogo.elementos[anterior.current];
      if (i !== undefined && el) m.setColorAt(i, colorLibro(el.extension, el.id, c));
    }
    if (mirando !== null) {
      const i = instanciaDe.get(mirando);
      if (i !== undefined) m.setColorAt(i, RESALTE);
    }
    anterior.current = mirando;
    m.instanceColor.needsUpdate = true;
  }, [mirando, catalogo, instanciaDe]);

  if (!libros.length) return null;
  return (
    <>
      <instancedMesh key={`t${libros.length}`} ref={tapas} args={[geometria, material, libros.length]} frustumCulled={false} castShadow={ALTA} receiveShadow={ALTA} />
      <instancedMesh key={`p${libros.length}`} ref={paginas} args={[geometriaPaginas, materialPaginas, libros.length]} frustumCulled={false} />
    </>
  );
}
