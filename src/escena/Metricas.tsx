import { useFrame, useThree } from '@react-three/fiber';
import { characterStatus } from 'bvhecctrl';
import { useRef } from 'react';
import { useEstado } from '../estado';

export interface Medida {
  fps: number;
  msMedio: number;
  msPeor: number;
  draws: number;
  triangulos: number;
  geometrias: number;
  texturas: number;
  programas: number;
  libros: number;
  posicion: [number, number, number];
  enSuelo: boolean;
}

/**
 * Mide cada fotograma y publica la medida 4 veces por segundo en
 * `window.__metricas` y en el panel (F3). Escribe en el DOM directamente
 * para no provocar renders de React.
 */
export function Metricas() {
  const gl = useThree((s) => s.gl);
  const acum = useRef({ t: 0, n: 0, peor: 0 });
  useFrame((_, delta) => {
    const a = acum.current;
    a.t += delta;
    a.n++;
    a.peor = Math.max(a.peor, delta);
    if (a.t < 0.25) return;
    const info = gl.info;
    const p = characterStatus.position;
    const medida: Medida = {
      fps: Math.round(a.n / a.t),
      msMedio: +((a.t / a.n) * 1000).toFixed(1),
      msPeor: +(a.peor * 1000).toFixed(1),
      // gl.info se reinicia al empezar cada render: aquí leemos el del fotograma anterior.
      draws: info.render.calls,
      triangulos: info.render.triangles,
      geometrias: info.memory.geometries,
      texturas: info.memory.textures,
      programas: info.programs?.length ?? 0,
      libros: useEstado.getState().distribucion?.libros.length ?? 0,
      posicion: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)],
      enSuelo: characterStatus.isOnGround,
    };
    Object.assign(window, { __metricas: medida });
    const el = document.getElementById('metricas');
    if (el && useEstado.getState().metricasVisibles) {
      el.textContent = [
        `fps       ${medida.fps}`,
        `ms medio  ${medida.msMedio}`,
        `ms peor   ${medida.msPeor}`,
        `draws     ${medida.draws}`,
        `triáng.   ${(medida.triangulos / 1000).toFixed(1)} k`,
        `geoms     ${medida.geometrias}`,
        `texturas  ${medida.texturas}`,
        `programas ${medida.programas}`,
        `libros    ${medida.libros}`,
        `pos       ${medida.posicion.join(', ')}`,
        `en suelo  ${medida.enSuelo ? 'sí' : 'no'}`,
        '',
        'F3 oculta',
      ].join('\n');
    }
    a.t = 0;
    a.n = 0;
    a.peor = 0;
  });
  return null;
}
