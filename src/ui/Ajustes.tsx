import { useSyncExternalStore } from 'react';
import { CALIDAD, cambiarCalidad, GRAFICA } from '../calidad';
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
      <p className="nota">Alta: sombras y resplandor. La resolución se ajusta sola para que vaya fluido. Pasos y sonido de los libros: tecla N los silencia.</p>
      {GRAFICA.nombre && (
        <p className="nota">
          Gráfica en uso: <strong>{GRAFICA.nombre}</strong>
        </p>
      )}
      {GRAFICA.integrada && (
        <p className="aviso">
          El navegador está usando la gráfica integrada, que es la lenta. Si tu ordenador tiene otra más potente (NVIDIA o AMD), dile a Windows que el navegador la use: Configuración → Sistema → Pantalla → Gráficos → añade tu navegador → Opciones → «Alto rendimiento». Después cierra el navegador del todo y vuelve a abrirlo.
        </p>
      )}
    </section>
  );
}
