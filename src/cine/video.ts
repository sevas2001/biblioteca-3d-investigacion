/**
 * El proyector: un único elemento <video> oculto. La pantalla del cine lo
 * muestra con una THREE.VideoTexture (ver escena/Cine.tsx).
 *
 * Hay dos fuentes: archivos locales (/api/archivo/:id) y películas de un
 * servidor Jellyfin (/api/jellyfin/video/:id, ver servidor/jellyfin.ts). De
 * Jellyfin se pide primero el archivo original; si el navegador no sabe
 * leerlo, se pide una vez la versión que convierte el propio servidor.
 */
import type { Pelicula } from './jellyfin';
import { resolverTipo } from '../catalogo/tiposArchivo';
import { useEstado } from '../estado';

let video: HTMLVideoElement | null = null;

const MENSAJES: Record<number, string> = {
  1: 'Se canceló la carga.',
  2: 'Falló la lectura del archivo.',
  3: 'El navegador no pudo decodificar el vídeo.',
  4: 'El navegador no admite este formato o códec. Suelen funcionar MP4 (H.264) y WebM.',
};

const cine = (cambio: Partial<ReturnType<typeof useEstado.getState>['cine']>) => useEstado.setState((s) => ({ cine: { ...s.cine, ...cambio } }));

export function obtenerVideo(): HTMLVideoElement {
  if (video) return video;
  const v = document.createElement('video');
  v.playsInline = true;
  v.preload = 'auto';
  v.style.display = 'none';
  v.setAttribute('aria-hidden', 'true');
  document.body.appendChild(v);
  v.addEventListener('playing', () => cine({ estado: 'reproduciendo', error: undefined }));
  v.addEventListener('pause', () => {
    if (useEstado.getState().cine.estado === 'reproduciendo') cine({ estado: v.ended ? 'terminado' : 'pausa' });
  });
  v.addEventListener('ended', () => cine({ estado: 'terminado' }));
  v.addEventListener('waiting', () => {
    if (useEstado.getState().cine.estado === 'reproduciendo') cine({ estado: 'cargando' });
  });
  v.addEventListener('loadedmetadata', () => cine({ duracion: v.duration, proporcion: v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 16 / 9 }));
  v.addEventListener('error', () => {
    if (!v.getAttribute('src')) return;
    const codigo = v.error?.code ?? 0;
    const j = useEstado.getState().cine.jellyfin;
    // Formato que el navegador no entiende: segundo intento con el vídeo convertido por Jellyfin.
    if (j && !j.convertida && (codigo === 3 || codigo === 4)) {
      cine({ jellyfin: { ...j, convertida: true }, estado: 'cargando', error: undefined });
      v.src = `/api/jellyfin/video/${j.id}?convertir=1`;
      void v.play().catch(() => {});
      return;
    }
    cine({ estado: 'error', error: j && codigo === 4 ? 'No se pudo reproducir: ni el archivo original ni la versión convertida por Jellyfin.' : (MENSAJES[codigo] ?? 'No se pudo reproducir.') });
  });
  video = v;
  return v;
}

/** Vídeos del catálogo que el navegador puede intentar reproducir. */
export function videosDelCatalogo(): number[] {
  const c = useEstado.getState().catalogo;
  if (!c) return [];
  const out: number[] = [];
  c.elementos.forEach((e, i) => {
    if (resolverTipo(e.extension).vista === 'video') out.push(i);
  });
  return out;
}

/** Pone una dirección en el proyector y arranca. */
function arrancar(src: string) {
  const v = obtenerVideo();
  v.src = src;
  v.muted = useEstado.getState().cine.silencio;
  v.play().catch((e: unknown) => {
    // AbortError: se cambió de vídeo antes de empezar; no es un fallo.
    if (e instanceof DOMException && e.name === 'AbortError') return;
    if (e instanceof DOMException && e.name === 'NotAllowedError') cine({ estado: 'pausa', error: 'El navegador pide un clic para empezar: pulsa Reanudar.' });
    // Los errores de formato llegan por el evento "error".
  });
}

/** Empieza a proyectar un elemento del catálogo. Debe llamarse desde un clic o una tecla. */
export function proyectar(indice: number) {
  const s = useEstado.getState();
  const el = s.catalogo?.elementos[indice];
  if (!el || s.origen === 'ejemplo') return;
  cine({ indice, jellyfin: null, estado: 'cargando', error: undefined, duracion: 0 });
  arrancar(`/api/archivo/${el.id}`);
}

/** Proyecta el vídeo que acaba de llegar (el del aviso). Debe llamarse desde un clic o una tecla. */
export function proyectarNuevo() {
  const s = useEstado.getState();
  const indice = s.videoNuevo ? (s.catalogo?.elementos.findIndex((e) => e.id === s.videoNuevo!.id) ?? -1) : -1;
  useEstado.setState({ videoNuevo: undefined });
  if (indice >= 0) proyectar(indice);
}

/** Empieza a proyectar una película del servidor Jellyfin conectado. Debe llamarse desde un clic o una tecla. */
export function proyectarJellyfin(p: Pelicula) {
  cine({ indice: null, jellyfin: { id: p.id, nombre: p.nombre, convertida: false }, estado: 'cargando', error: undefined, duracion: 0 });
  arrancar(`/api/jellyfin/video/${p.id}`);
}

export function alternarPausa() {
  const v = obtenerVideo();
  if (!v.getAttribute('src')) return;
  if (v.paused || v.ended) {
    if (v.ended) v.currentTime = 0;
    void v.play().catch(() => {});
  } else v.pause();
}

export function saltar(segundos: number) {
  const v = obtenerVideo();
  if (!v.getAttribute('src') || !Number.isFinite(v.duration)) return;
  v.currentTime = Math.max(0, Math.min(v.duration - 0.1, v.currentTime + segundos));
}

export function irA(segundo: number) {
  const v = obtenerVideo();
  if (v.getAttribute('src') && Number.isFinite(v.duration)) v.currentTime = Math.max(0, Math.min(v.duration, segundo));
}

export function detener() {
  if (!video) return;
  video.pause();
  video.removeAttribute('src');
  video.load();
  cine({ indice: null, jellyfin: null, estado: 'vacio', error: undefined, duracion: 0 });
}

export function ponerVolumen(volumen: number) {
  cine({ volumen: Math.max(0, Math.min(1, volumen)) });
}

export function alternarSilencio() {
  const silencio = !useEstado.getState().cine.silencio;
  cine({ silencio });
  if (video) video.muted = silencio;
}

export function tiempoLegible(s: number): string {
  if (!Number.isFinite(s) || s < 0) return '0:00';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const seg = Math.floor(s % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(seg).padStart(2, '0')}` : `${m}:${String(seg).padStart(2, '0')}`;
}
