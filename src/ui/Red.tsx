import { useState } from 'react';
import { cambiarNombre, nombreGuardado, ponerRed, useSala } from '../red/sala';

/** Panel de la portada: quién está en la biblioteca y, para el dueño, el interruptor de la red local. */
export function Red() {
  const { conectada, yo, otros, invitado, red } = useSala();
  const [nombre, setNombre] = useState(nombreGuardado());
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!conectada && !red) return null;

  async function conmutar(activa: boolean) {
    setOcupado(true);
    setError(await ponerRed(activa));
    setOcupado(false);
  }

  return (
    <section className="carpetas" aria-labelledby="t-red">
      <h2 id="t-red">Jugar con más gente</h2>
      {invitado ? (
        <p className="nota">Estás de visita en la biblioteca de otra persona: puedes pasear y jugar al ajedrez. Los libros que ves son de ejemplo.</p>
      ) : (
        red && (
          <>
            <label className="solo-videos">
              <input type="checkbox" checked={red.activa} disabled={ocupado || !red.conmutable} onChange={(e) => void conmutar(e.target.checked)} />
              Abrir la biblioteca a los equipos de mi red (wifi o cable)
            </label>
            {ocupado && <p className="nota">Reiniciando el servidor…</p>}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {!red.conmutable && <p className="nota">En este modo el cambio se aplica al parar y volver a arrancar el servidor.</p>}
            {red.activa !== red.escuchando && !ocupado && <p className="aviso">El cambio todavía no está aplicado: para y vuelve a arrancar el servidor.</p>}
            {red.escuchando ? (
              <>
                <p className="nota">
                  Quien esté en tu misma red puede entrar escribiendo en su navegador:{' '}
                  {red.direcciones.length ? red.direcciones.map((d) => <code key={d}>{`http://${d}:${red.puerto} `}</code>) : 'no se ha encontrado la dirección de este equipo en la red.'}
                </p>
                <p className="nota">
                  Los invitados pasean y juegan al ajedrez; no ven tus archivos ni tus carpetas (ven libros de ejemplo) y no pueden cambiar nada. Si Windows pregunta si permites el acceso a la red, tienes que aceptarlo tú.
                </p>
              </>
            ) : (
              <p className="nota">Ahora mismo solo se puede entrar desde este ordenador.</p>
            )}
          </>
        )
      )}
      {conectada && (
        <>
          <form
            className="ajuste"
            onSubmit={(e) => {
              e.preventDefault();
              if (nombre.trim()) void cambiarNombre(nombre.trim());
            }}
          >
            <label>
              Tu nombre <input value={nombre} maxLength={16} placeholder={yo?.nombre ?? ''} onChange={(e) => setNombre(e.target.value)} />
            </label>
            <button type="submit" disabled={!nombre.trim()}>
              Cambiar
            </button>
          </form>
          <p className="nota">{otros.length ? `Contigo en la biblioteca: ${otros.map((o) => o.nombre).join(', ')}.` : 'No hay nadie más en la biblioteca.'}</p>
        </>
      )}
    </section>
  );
}
