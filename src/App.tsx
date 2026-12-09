import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect, useState } from 'react';
import { cargarCatalogo } from './catalogo/cargar';
import { Edificio } from './escena/Edificio';
import { distribuir } from './escena/distribucion';
import { huecos as calcularHuecos } from './escena/planos';
import { Jugador } from './escena/Jugador';
import { Libros } from './escena/Libros';
import { Metricas } from './escena/Metricas';
import { Rotulos } from './escena/Rotulos';
import { useEstado } from './estado';
import { Ficha } from './ui/Ficha';
import { Lista } from './ui/Lista';
import { Portada } from './ui/Portada';

function Luces() {
  return (
    <>
      <hemisphereLight args={['#fff6e4', '#5a4632', 1.1]} />
      <ambientLight intensity={0.25} />
      <directionalLight position={[6, 12, 8]} intensity={1.1} />
      <pointLight position={[0, 6.5, 2]} intensity={25} distance={22} color="#ffd9a0" />
      <pointLight position={[0, 3.2, -6]} intensity={12} distance={14} color="#ffd9a0" />
    </>
  );
}

/** Retícula y nombre del libro apuntado (solo al pasear). */
function Reticula() {
  const vista = useEstado((s) => s.vista);
  const mirando = useEstado((s) => s.mirando);
  const catalogo = useEstado((s) => s.catalogo);
  if (vista !== 'paseo') return null;
  const el = mirando !== null ? catalogo?.elementos[mirando] : undefined;
  return (
    <>
      <div className={`reticula${el ? ' activa' : ''}`} aria-hidden="true" />
      {el && (
        <div className="etiqueta-libro" role="status">
          {el.nombre} <span>· clic o E para abrir</span>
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

  useEffect(() => {
    cargarCatalogo()
      .then(({ catalogo, origen, aviso }) => {
        const huecos = calcularHuecos();
        useEstado.setState({ catalogo, origen, aviso, huecos, distribucion: distribuir(catalogo, huecos) });
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const escribiendo = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;
      if (e.code === 'F3') {
        e.preventDefault();
        useEstado.setState((s) => ({ metricasVisibles: !s.metricasVisibles }));
      } else if (e.code === 'KeyL' && !escribiendo && useEstado.getState().seleccionado === null) {
        const s = useEstado.getState();
        if (document.pointerLockElement) document.exitPointerLock();
        useEstado.setState({ vista: s.vista === 'lista' ? 'portada' : 'lista' });
      }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);

  if (error) return <p className="error-fatal">No se pudo cargar la biblioteca: {error}</p>;
  if (!catalogo) return <p className="cargando">Cargando el catálogo…</p>;

  return (
    <>
      <Canvas
        className="lienzo"
        camera={{ fov: 70, near: 0.05, far: 80 }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        aria-label="Biblioteca en 3D"
      >
        <color attach="background" args={['#1b1510']} />
        <Suspense fallback={null}>
          <Luces />
          <Edificio />
          <Libros />
          <Rotulos />
          <Jugador />
          <Metricas />
        </Suspense>
      </Canvas>
      <Reticula />
      <pre id="metricas" className="metricas" hidden={!metricasVisibles} aria-hidden="true" />
      {vista === 'portada' && seleccionado === null && <Portada />}
      {vista === 'lista' && <Lista />}
      {seleccionado !== null && <Ficha />}
    </>
  );
}
