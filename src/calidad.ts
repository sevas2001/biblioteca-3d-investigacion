/**
 * Calidad gráfica. «alta» añade sombras de la luz que llevas y resplandor
 * (más trabajo para la gráfica); «baja» es lo mínimo para que vaya fluido.
 * Se elige en la portada (se guarda en el navegador) o con `?calidad=alta|baja`.
 * Se lee una vez al cargar: cambiarla recarga la página.
 */
import { esIntegrada } from './grafica';

export type Calidad = 'alta' | 'baja';
const CLAVE = 'biblioteca.calidad';

/**
 * Qué gráfica está usando el navegador para esta página. En un portátil con
 * dos (una integrada y una dedicada), el navegador suele quedarse con la
 * integrada, que es mucho más lenta, aunque la página pida la potente.
 */
function detectarGrafica(): { nombre: string; integrada: boolean } {
  let nombre = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' });
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    if (gl && ext) nombre = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    /* sin WebGL: se queda vacío */
  }
  // «ANGLE (Intel, Intel(R) UHD Graphics (0x00009BC4) Direct3D11 …)» → «Intel(R) UHD Graphics»
  const corto = nombre
    .replace(/^ANGLE \([^,]*, /, '')
    .replace(/ \(0x[0-9A-Fa-f]+\).*$/, '')
    .replace(/ Direct3D.*$| OpenGL.*$|, .*$|\)$/, '')
    .trim();
  return { nombre: corto, integrada: esIntegrada(corto) };
}

export const GRAFICA = detectarGrafica();

/** `?res=fija` desactiva la resolución que se ajusta sola (para medir). */
export const RESOLUCION_FIJA = new URLSearchParams(location.search).get('res') === 'fija';

function leer(): Calidad {
  const url = new URLSearchParams(location.search).get('calidad');
  if (url === 'alta' || url === 'baja') return url;
  try {
    const g = localStorage.getItem(CLAVE);
    if (g === 'alta' || g === 'baja') return g;
  } catch {
    /* sin almacenamiento */
  }
  // Sin elección guardada: con una gráfica integrada se empieza en «baja».
  return GRAFICA.integrada ? 'baja' : 'alta';
}

export const CALIDAD: Calidad = leer();
export const ALTA = CALIDAD === 'alta';

export function cambiarCalidad(c: Calidad) {
  try {
    localStorage.setItem(CLAVE, c);
  } catch {
    /* sin almacenamiento */
  }
  const u = new URL(location.href);
  u.searchParams.delete('calidad');
  location.href = u.toString();
}
