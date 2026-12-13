import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect, useState } from 'react';
import { Adornos } from './escena/Adornos';
import { Cine } from './escena/Cine';
import { Colocar } from './escena/Colocar';
import { Entorno } from './escena/Entorno';
import { Edificio } from './escena/Edificio';
import { Hornacinas } from './escena/Hornacinas';
import { Dibujo, Polvo } from './escena/Efectos';
import { Jugador } from './escena/Jugador';
import { Libros } from './escena/Libros';
import { Metricas } from './escena/Metricas';
import { Mano } from './escena/Mano';
import { Nave } from './escena/Nave';
import { Rotulos } from './escena/Rotulos';
import { Sonidos } from './escena/Sonidos';
import { Taller } from './escena/Taller';
import { Velas } from './escena/Velas';
import { ALTA, GRAFICA } from './calidad';
import { proyectarNuevo } from './cine/video';
import { useEstado } from './estado';
import { asientos } from './escena/planos';
import { Altar } from './escena/Altar';
import { Robot } from './escena/Robot';
import { Ajedrez } from './escena/Ajedrez';
import { Companeros } from './escena/Companeros';
import { conectarSala } from './red/sala';
import { BANDO, NOMBRE_PIEZA, situacion, useAjedrez } from './ajedrez/partida';
import { colorDe, nombreCasilla } from './ajedrez/reglas';

const ASIENTOS = asientos();
import { despertar } from './sonido/sonido';
import { Cartelera } from './ui/Cartelera';
import { Ficha } from './ui/Ficha';
import { Lista } from './ui/Lista';
import { ubicacionLegible } from './ui/formato';
import { Portada } from './ui/Portada';

/** Penumbra cálida: muy poca luz general; el resto lo ponen las velas (escena/Velas.tsx). */
function Luces() {
  return (
    <>
      {/* Un punto de azul en la luz general hace que la de las velas parezca más cálida. */}
      <hemisphereLight args={['#4b4a66', '#140d08', 1.1]} />
      <ambientLight color="#2c2420" intensity={1} />
    </>
  );
}

/** Retícula y nombre del libro apuntado (solo al pasear). */
function Reticula() {
  const vista = useEstado((s) => s.vista);
  const mirando = useEstado((s) => s.mirando);
  const mirandoPantalla = useEstado((s) => s.mirandoPantalla);
  const catalogo = useEstado((s) => s.catalogo);
  const cine = useEstado((s) => s.cine);
  const llevando = useEstado((s) => s.llevando);
  const apuntado = useEstado((s) => s.apuntado);
  const huecos = useEstado((s) => s.huecos);
  const avisoColocar = useEstado((s) => s.avisoColocar);
  const mirandoAsiento = useEstado((s) => s.mirandoAsiento);
  const sentado = useEstado((s) => s.sentado);
  const mirandoAtril = useEstado((s) => s.mirandoAtril);
  const ajedrez = useAjedrez();
  if (vista !== 'paseo') return null;
  const enMano = llevando !== null ? catalogo?.elementos[llevando] : undefined;
  if (enMano)
    return (
      <>
        <div className={`reticula${apuntado ? ' activa' : ''}`} aria-hidden="true" />
        <div className="etiqueta-libro" role="status">
          {apuntado ? `Dejar aquí: ${ubicacionLegible(huecos, apuntado.hueco)}, balda ${apuntado.balda + 1}` : `Llevas «${enMano.nombre}»`}{' '}
          <span>· {apuntado ? 'F, clic o E lo deja' : 'apunta a una balda'} · Q lo devuelve a su sitio</span>
        </div>
      </>
    );
  if (ajedrez.casilla !== null) {
    const pieza = ajedrez.posicion.tablero[ajedrez.casilla];
    const elegida = ajedrez.seleccion !== null ? ajedrez.posicion.tablero[ajedrez.seleccion] : null;
    const llega = ajedrez.destinos.some((j) => j.a === ajedrez.casilla);
    const nombre = (p: string) => `${NOMBRE_PIEZA[p.toUpperCase()]} de las ${BANDO[colorDe(p as never)]}`;
    let texto = `${situacion(ajedrez)} · ${nombreCasilla(ajedrez.casilla)}`;
    let ayuda = 'apunta a una pieza tuya · Z deshace · R partida nueva';
    if (ajedrez.confirmarNueva) [texto, ayuda] = ['¿Empezar otra partida?', 'pulsa R otra vez para confirmar'];
    else if (ajedrez.final) ayuda = 'R partida nueva · Z deshace la última jugada';
    else if (ajedrez.corona) [texto, ayuda] = ['El peón corona', '1 dama · 2 torre · 3 alfil · 4 caballo · Z lo cancela'];
    else if (elegida && llega) [texto, ayuda] = [`${nombre(elegida)} a ${nombreCasilla(ajedrez.casilla)}`, 'clic o E para mover'];
    else if (pieza && colorDe(pieza) === ajedrez.posicion.turno) [texto, ayuda] = [`${nombre(pieza)} en ${nombreCasilla(ajedrez.casilla)}`, 'clic o E para elegirla'];
    else if (elegida) ayuda = 'ahí no puede ir · apunta a una casilla marcada';
    return (
      <>
        <div className="reticula activa" aria-hidden="true" />
        <div className="etiqueta-libro" role="status">
          {texto} <span>· {ayuda}</span>
        </div>
      </>
    );
  }
  const el = mirando !== null ? catalogo?.elementos[mirando] : undefined;
  const pelicula = cine.jellyfin ?? (cine.indice !== null ? catalogo?.elementos[cine.indice] : undefined);
  return (
    <>
      <div className={`reticula${el || mirandoPantalla || mirandoAsiento !== null || mirandoAtril ? ' activa' : ''}`} aria-hidden="true" />
      {!el && mirandoAtril && (
        <div className="etiqueta-libro" role="status">
          Catálogo de vídeos <span>· clic o E para hojearlo</span>
        </div>
      )}
      {!el && mirandoAsiento !== null && (
        <div className="etiqueta-libro" role="status">
          {ASIENTOS[mirandoAsiento].nombre} <span>· clic o E para sentarte</span>
        </div>
      )}
      {!el && mirandoAsiento === null && !mirandoAtril && !mirandoPantalla && !avisoColocar && sentado !== null && (
        <div className="etiqueta-libro" role="status">
          Sentado <span>· muévete o salta para levantarte</span>
        </div>
      )}
      {el && (
        <div className="etiqueta-libro" role="status">
          {el.nombre} <span>· clic o E para abrir · F para cogerlo y cambiarlo de estante</span>
        </div>
      )}
      {!el && mirandoAsiento === null && !mirandoAtril && !mirandoPantalla && avisoColocar && (
        <div className="etiqueta-libro" role="alert">
          {avisoColocar}
        </div>
      )}
      {!el && mirandoPantalla && (
        <div className="etiqueta-libro" role="status">
          {pelicula ? pelicula.nombre : 'Pantalla'} <span>· clic o E para {pelicula ? 'el mando' : 'elegir vídeo'}{pelicula ? ' · P pausa' : ''}</span>
        </div>
      )}
    </>
  );
}

export function App() {
  const [error, setError] = useState<string | null>(null);
  const catalogo = useEstado((s) => s.catalogo);
  const vista = useEstado((s) => s.vista);
  const seleccionado = useEstado((s) => s.seleccionado);
  const metricasVisibles = useEstado((s) => s.metricasVisibles);
  const cartelera = useEstado((s) => s.cartelera);

  // Lo primero: saber si soy el dueño o un invitado y entrar en la sala compartida.
  useEffect(() => conectarSala(), []);

  useEffect(() => {
    useEstado
      .getState()
      .recargar()
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const escribiendo = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;
      if (e.code === 'F3') {
        e.preventDefault();
        useEstado.setState((s) => ({ metricasVisibles: !s.metricasVisibles }));
      } else if (e.code === 'KeyL' && !escribiendo && useEstado.getState().seleccionado === null && !useEstado.getState().cartelera) {
        const s = useEstado.getState();
        if (document.pointerLockElement) document.exitPointerLock();
        useEstado.setState({ vista: s.vista === 'lista' ? 'portada' : 'lista' });
      }
    };
    // El navegador solo deja sonar tras un gesto: cualquier clic o tecla despierta el audio.
    const gesto = () => despertar();
    window.addEventListener('keydown', tecla);
    window.addEventListener('pointerdown', gesto);
    window.addEventListener('keydown', gesto);
    return () => {
      window.removeEventListener('keydown', tecla);
      window.removeEventListener('pointerdown', gesto);
      window.removeEventListener('keydown', gesto);
    };
  }, []);

  // El servidor local avisa cuando cambian los archivos de las carpetas: se recarga el catálogo sin tocar nada más.
  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    const fuente = new EventSource('/api/eventos');
    let reloj: ReturnType<typeof setTimeout> | undefined;
    let abierta = false;
    fuente.onopen = () => (abierta = true);
    // Sin servidor local (página estática) no hay avisos: se deja de intentar.
    fuente.onerror = () => {
      if (!abierta) fuente.close();
    };
    // Ha llegado un vídeo nuevo y ya está entero: se ofrece proyectarlo.
    let relojVideo: ReturnType<typeof setTimeout> | undefined;
    fuente.addEventListener('video', (e) => {
      const { videos } = JSON.parse((e as MessageEvent<string>).data) as { videos: { id: string; nombre: string }[] };
      if (!videos.length) return;
      const anunciar = () => {
        const s = useEstado.getState();
        const estan = videos.filter((v) => s.catalogo?.elementos.some((x) => x.id === v.id));
        if (!estan.length) return;
        useEstado.setState({ videoNuevo: estan[estan.length - 1], videosNuevos: [...estan.map((v) => v.id).reverse(), ...s.videosNuevos.filter((id) => !estan.some((v) => v.id === id))].slice(0, 50) });
        clearTimeout(relojVideo);
        relojVideo = setTimeout(() => useEstado.setState({ videoNuevo: undefined }), 30_000);
      };
      // Normalmente el catálogo ya se recargó con el aviso anterior; si no, se recarga ahora.
      if (videos.every((v) => useEstado.getState().catalogo?.elementos.some((x) => x.id === v.id))) anunciar();
      else void useEstado.getState().recargar().then(anunciar).catch(() => {});
    });
    fuente.addEventListener('catalogo', (e) => {
      const { archivos } = JSON.parse((e as MessageEvent<string>).data) as { archivos: number };
      useEstado
        .getState()
        .recargar()
        .then(() => {
          useEstado.setState({ avisoCatalogo: `Biblioteca actualizada: ${archivos} archivo${archivos === 1 ? '' : 's'}` });
          clearTimeout(reloj);
          reloj = setTimeout(() => useEstado.setState({ avisoCatalogo: undefined }), 6000);
        })
        .catch(() => {});
    });
    return () => {
      clearTimeout(reloj);
      clearTimeout(relojVideo);
      fuente.close();
    };
  }, []);
  const avisoCatalogo = useEstado((s) => s.avisoCatalogo);
  const videoNuevo = useEstado((s) => s.videoNuevo);
  const paseando = useEstado((s) => s.vista === 'paseo');

  if (error) return <p className="error-fatal">No se pudo cargar la biblioteca: {error}</p>;
  if (!catalogo) return <p className="cargando">Cargando el catálogo…</p>;

  return (
    <>
      <Canvas
        className="lienzo"
        camera={{ fov: 70, near: 0.05, far: 90 }}
        dpr={[1, 1.5]}
        // En alta el antialias lo pone el postprocesado; en una gráfica integrada se quita, que es caro.
        gl={{ antialias: !ALTA && !GRAFICA.integrada, powerPreference: 'high-performance' }}
        // Suavizar el borde de la sombra es lo caro: en una gráfica integrada se deja sin suavizar.
        shadows={ALTA ? (GRAFICA.integrada ? 'basic' : true) : false}
        aria-label="Biblioteca en 3D"
      >
        <color attach="background" args={['#0b0705']} />
        <fogExp2 attach="fog" args={['#0b0705', 0.017]} />
        <Suspense fallback={null}>
          <Luces />
          <Edificio />
          <Hornacinas />
          <Altar />
          <Robot />
          <Ajedrez />
          <Companeros />
          <Libros />
          <Rotulos />
          <Velas />
          <Nave />
          <Suspense fallback={null}>
            <Adornos />
          </Suspense>
          <Suspense fallback={null}>
            <Taller />
          </Suspense>
          <Cine />
          <Jugador />
          <Mano />
          <Colocar />
          <Entorno />
          <Sonidos />
          <Polvo />
          <Dibujo />
          <Metricas />
        </Suspense>
      </Canvas>
      <Reticula />
      {videoNuevo ? (
        <div className="aviso-flotante con-botones" role="status">
          <span>
            Vídeo nuevo: <strong>{videoNuevo.nombre}</strong>
          </span>
          {paseando ? (
            <span className="tecla">
              <kbd>V</kbd> lo proyecta en el cine
            </span>
          ) : (
            <>
              <button className="principal" onClick={proyectarNuevo}>
                Proyectar en el cine
              </button>
              <button onClick={() => useEstado.setState({ videoNuevo: undefined })} aria-label="Cerrar el aviso">
                ✕
              </button>
            </>
          )}
        </div>
      ) : (
        avisoCatalogo && (
          <div className="aviso-flotante" role="status">
            {avisoCatalogo}
          </div>
        )
      )}
      <pre id="metricas" className="metricas" hidden={!metricasVisibles} aria-hidden="true" />
      {vista === 'portada' && seleccionado === null && !cartelera && <Portada />}
      {vista === 'lista' && <Lista />}
      {seleccionado !== null && <Ficha />}
      {cartelera && seleccionado === null && <Cartelera />}
    </>
  );
}
