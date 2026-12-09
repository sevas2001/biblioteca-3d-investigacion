import { useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Color, Euler, type InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { resolverTipo } from '../catalogo/tiposArchivo';
import { useEstado } from '../estado';
import { azarDe } from './distribucion';

const RESALTE = new Color('#fff3b0');

/** Color base de un libro: el de su categoría con un poco de variación. */
export function colorLibro(extension: string, id: string, destino = new Color()): Color {
  const base = destino.set(resolverTipo(extension).info.color);
  const v = 0.82 + azarDe(id + 'c') * 0.36;
  return base.multiplyScalar(v);
}

/** Todos los libros en un único InstancedMesh: una draw call para miles de archivos. */
export function Libros() {
  const catalogo = useEstado((s) => s.catalogo);
  const distribucion = useEstado((s) => s.distribucion);
  const mirando = useEstado((s) => s.mirando);
  const malla = useRef<InstancedMesh>(null);
  const geometria = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const libros = distribucion?.libros ?? [];
  /** Índice de elemento → índice de instancia. */
  const instanciaDe = useMemo(() => new Map(libros.map((l, i) => [l.indice, i])), [libros]);
  const anterior = useRef<number | null>(null);

  useLayoutEffect(() => {
    const m = malla.current;
    if (!m || !catalogo) return;
    const mtx = new Matrix4();
    const q = new Quaternion();
    const e = new Euler();
    const p = new Vector3();
    const s = new Vector3();
    const c = new Color();
    libros.forEach((l, i) => {
      e.set(0, l.rotY, 0);
      q.setFromEuler(e);
      mtx.compose(p.set(...l.posicion), q, s.set(...l.escala));
      m.setMatrixAt(i, mtx);
      const el = catalogo.elementos[l.indice];
      m.setColorAt(i, colorLibro(el.extension, el.id, c));
    });
    m.count = libros.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    // Sin esto el raycast usa la esfera de la caja unidad y no acierta ningún libro.
    m.computeBoundingSphere();
    m.computeBoundingBox();
    m.userData.indiceDeInstancia = libros.map((l) => l.indice);
    useEstado.setState({ mallaLibros: m });
    return () => useEstado.setState({ mallaLibros: null });
  }, [catalogo, libros]);

  // Resalta el libro al que apunta la retícula.
  useLayoutEffect(() => {
    const m = malla.current;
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
    <instancedMesh ref={malla} args={[geometria, undefined, libros.length]} frustumCulled={false}>
      <meshStandardMaterial roughness={0.75} />
    </instancedMesh>
  );
}
