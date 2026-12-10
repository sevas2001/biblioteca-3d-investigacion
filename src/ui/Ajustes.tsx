import { useSyncExternalStore } from 'react';
import { CALIDAD, cambiarCalidad } from '../calidad';
import { alternarSilencioEfectos, leerAjustes, pagina, ponerVolumenEfectos, suscribir } from '../sonido/sonido';

/** Ajustes de sonido y de calidad gráfica, en la portada. */
export function Ajustes() {
  const sonido = useSyncExternalStore(suscribir, leerAjustes);
  return (
    <section className="carpetas" aria-labelledby="t-ajustes">
      <h2 id="t-ajustes">Ajustes</h2>
      <div className="ajuste">
        <label className="volumen">
          Sonido
          <input type="range" min={0} max={1} step={0.05} value={sonido.volumen} onChange={(e) => ponerVolumenEfectos(Number(e.target.value))} onPointerUp={pagina} disabled={sonido.silencio} />
        </label>
        <button onClick={alternarSilencioEfectos} aria-pressed={sonido.silencio}>
          {sonido.silencio ? 'Activar sonido' : 'Silenciar'}
        </button>
      </div>
      <div className="ajuste" role="group" aria-label="Calidad gráfica">
        <span>Gráficos</span>
        <button aria-pressed={CALIDAD === 'alta'} className={CALIDAD === 'alta' ? 'principal' : ''} onClick={() => CALIDAD !== 'alta' && cambiarCalidad('alta')}>
          Alta
        </button>
        <button aria-pressed={CALIDAD === 'baja'} className={CALIDAD === 'baja' ? 'principal' : ''} onClick={() => CALIDAD !== 'baja' && cambiarCalidad('baja')}>
          Baja
        </button>
      </div>
      <p className="nota">Alta: sombras y resplandor. Si va a tirones, elige Baja (recarga la página). Pasos y sonido de los libros: tecla N los silencia.</p>
    </section>
  );
}
