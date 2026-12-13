import { useEffect, useMemo, useRef, useState } from 'react';
import { alternarPausa, alternarSilencio, detener, irA, obtenerVideo, ponerVolumen, proyectar, saltar, tiempoLegible, videosDelCatalogo } from '../cine/video';
import { Miniatura } from './Miniatura';
import { useEstado } from '../estado';
import { CarteleraJellyfin } from './CarteleraJellyfin';
import { tamanoLegible } from './formato';

const ESTADO: Record<string, string> = {
  vacio: 'Sin proyección',
  cargando: 'Cargando…',
  reproduciendo: 'Proyectando',
  pausa: 'En pausa',
  terminado: 'Terminado',
  error: 'Error',
};

/** Ventana del cine: elegir vídeo y manejar la proyección. */
export function Cartelera() {
  const catalogo = useEstado((s) => s.catalogo);
  const origen = useEstado((s) => s.origen);
  const cine = useEstado((s) => s.cine);
  const [texto, setTexto] = useState('');
  const [tiempo, setTiempo] = useState(0);
  const dialogo = useRef<HTMLDivElement>(null);
  const nuevos = useEstado((s) => s.videosNuevos);
  // Los vídeos que acaban de llegar van los primeros, el más reciente arriba.
  const videos = useMemo(() => {
    const todos = videosDelCatalogo();
    const puesto = (i: number) => {
      const p = nuevos.indexOf(catalogo?.elementos[i].id ?? '');
      return p < 0 ? Infinity : p;
    };
    return todos.sort((a, b) => puesto(a) - puesto(b) || a - b);
  }, [catalogo, nuevos]);
  const cerrar = () => useEstado.setState({ cartelera: false });

  useEffect(() => {
    dialogo.current?.focus();
    const v = obtenerVideo();
    const id = setInterval(() => setTiempo(v.currentTime || 0), 250);
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.pointerLockElement) cerrar();
    };
    window.addEventListener('keydown', tecla);
    return () => {
      clearInterval(id);
      window.removeEventListener('keydown', tecla);
    };
  }, []);

  if (!catalogo) return null;
  const actual = cine.jellyfin ?? (cine.indice !== null ? catalogo.elementos[cine.indice] : undefined);
  const filtro = texto.trim().toLowerCase();
  const visibles = videos.filter((i) => !filtro || catalogo.elementos[i].rutaRelativa.toLowerCase().includes(filtro));

  return (
    <div className="capa-modal" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && cerrar()}>
      <div className="ficha" role="dialog" aria-modal="true" aria-labelledby="cartelera-titulo" tabIndex={-1} ref={dialogo}>
        <header className="ficha-cabecera">
          <div>
            <h2 id="cartelera-titulo">Sala de proyección</h2>
            <p className="ficha-sub">
              {videos.length} vídeo{videos.length === 1 ? '' : 's'} en tu biblioteca
            </p>
          </div>
          <button className="boton-cerrar" onClick={cerrar} aria-label="Cerrar">
            ✕
          </button>
        </header>
        <div className="ficha-cuerpo">
          {actual && (
            <section aria-labelledby="t-ahora" className="proyector">
              <h3 id="t-ahora">En pantalla</h3>
              <p>
                <strong>{actual.nombre}</strong> · <span role="status">{ESTADO[cine.estado]}</span>
                {cine.jellyfin ? (cine.jellyfin.convertida ? ' · Jellyfin, convertido por el servidor' : ' · Jellyfin') : ''}
              </p>
              {cine.error && (
                <p className="error" role="alert">
                  {cine.error}
                </p>
              )}
              <label className="barra">
                <span>
                  {tiempoLegible(tiempo)} / {tiempoLegible(cine.duracion)}
                </span>
                <input type="range" min={0} max={cine.duracion || 0} step={0.5} value={Math.min(tiempo, cine.duracion || 0)} onChange={(e) => (irA(Number(e.target.value)), setTiempo(Number(e.target.value)))} aria-label="Posición" />
              </label>
              <div className="acciones">
                <button onClick={alternarPausa}>{cine.estado === 'reproduciendo' ? 'Pausar' : 'Reanudar'}</button>
                <button onClick={() => saltar(-10)}>−10 s</button>
                <button onClick={() => saltar(10)}>+10 s</button>
                <button onClick={detener}>Detener</button>
                <button onClick={alternarSilencio} aria-pressed={cine.silencio}>
                  {cine.silencio ? 'Quitar silencio' : 'Silenciar'}
                </button>
                <label className="volumen">
                  Volumen
                  <input type="range" min={0} max={1} step={0.05} value={cine.volumen} onChange={(e) => ponerVolumen(Number(e.target.value))} />
                </label>
              </div>
            </section>
          )}
          <section aria-labelledby="t-videos">
            <h3 id="t-videos">Elige un vídeo</h3>
            {origen === 'ejemplo' ? (
              <p className="aviso">
                Estás viendo libros de ejemplo. Para proyectar tus vídeos, añade en la portada una carpeta que tenga vídeos.{' '}
                <button className="enlace" onClick={cerrar}>
                  Ir a la portada
                </button>
              </p>
            ) : videos.length === 0 ? (
              <p className="aviso">Ninguna de tus carpetas tiene vídeos (MP4, WebM, MKV o MOV). Añade una en la portada.</p>
            ) : (
              <>
                {videos.length > 8 && (
                  <input className="buscar" type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar vídeo" aria-label="Buscar vídeo" />
                )}
                <ul className="videos">
                  {visibles.slice(0, 200).map((i) => {
                    const e = catalogo.elementos[i];
                    return (
                      <li key={e.id}>
                        <Miniatura src={`/api/archivo/${e.id}`} />
                        <button className={i === cine.indice ? 'principal' : ''} onClick={() => proyectar(i)}>
                          {i === cine.indice ? 'Volver a empezar' : 'Proyectar'}
                        </button>
                        <span className="nombre">
                          {e.nombre}
                          {nuevos.includes(e.id) && <span className="etiqueta-nuevo">Nuevo</span>}
                        </span>
                        <span className="nota">
                          {e.carpeta || '(raíz)'} · {tamanoLegible(e.tamano)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {visibles.length > 200 && <p className="nota">Se muestran 200 de {visibles.length}; usa el buscador.</p>}
                <p className="nota">El navegador reproduce bien MP4 (H.264) y WebM. Algunos MKV y MOV pueden no verse u oírse.</p>
              </>
            )}
          </section>
          <CarteleraJellyfin />
        </div>
        <footer className="ficha-pie">
          <span className="nota atajos">
            En la sala: <kbd>P</kbd> pausa · <kbd>,</kbd> <kbd>.</kbd> ±10 s · <kbd>M</kbd> silencio
          </span>
          <button className="principal" onClick={() => useEstado.getState().entrar()}>
            Volver a la sala
          </button>
        </footer>
      </div>
    </div>
  );
}
