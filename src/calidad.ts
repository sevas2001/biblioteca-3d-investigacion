/**
 * Calidad gráfica. «alta» añade sombras de la luz que llevas y resplandor
 * (más trabajo para la gráfica); «baja» es lo mínimo para que vaya fluido.
 * Se elige en la portada (se guarda en el navegador) o con `?calidad=alta|baja`.
 * Se lee una vez al cargar: cambiarla recarga la página.
 */
export type Calidad = 'alta' | 'baja';
const CLAVE = 'biblioteca.calidad';

function leer(): Calidad {
  const url = new URLSearchParams(location.search).get('calidad');
  if (url === 'alta' || url === 'baja') return url;
  try {
    const g = localStorage.getItem(CLAVE);
    if (g === 'alta' || g === 'baja') return g;
  } catch {
    /* sin almacenamiento */
  }
  return 'alta';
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
