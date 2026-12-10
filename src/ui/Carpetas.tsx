import { useEffect, useState } from 'react';
import { actualizarCatalogo, anadirCarpeta, elegirCarpeta, type EstadoCarpetas, leerCarpetas, quitarCarpeta, type ResultadoCambio } from '../catalogo/carpetas';
import { useEstado } from '../estado';

/** Panel de la portada para elegir qué carpetas del ordenador forman la biblioteca. */
export function Carpetas() {
  const recargar = useEstado((s) => s.recargar);
  const [estado, setEstado] = useState<EstadoCarpetas | null | 'cargando'>('cargando');
  const [ruta, setRuta] = useState('');
  const [ocupado, setOcupado] = useState('');
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  useEffect(() => {
    leerCarpetas().then(setEstado);
  }, []);

  async function hacer(etiqueta: string, tarea: () => Promise<ResultadoCambio>) {
    setOcupado(etiqueta);
    setMensaje(null);
    try {
      const r = await tarea();
      if (r.cancelado) return;
      setEstado(await leerCarpetas());
      await recargar();
      const avisos = r.avisos?.length ? ` Avisos: ${r.avisos.join(' ')}` : '';
      setMensaje({ tipo: 'ok', texto: r.carpetas?.length ? `Biblioteca actualizada: ${r.archivos} archivos.${avisos}` : 'Sin carpetas: se muestra el catálogo de ejemplo.' });
      setRuta('');
    } catch (e) {
      setMensaje({ tipo: 'error', texto: e instanceof Error ? e.message : String(e) });
    } finally {
      setOcupado('');
    }
  }

  if (estado === 'cargando') return null;
  if (estado === null) {
    return (
      <section className="carpetas">
        <h2>Tus carpetas</h2>
        <p className="nota">
          Para ver tus archivos hay que abrir la biblioteca con <code>npm run dev</code> (o <code>npm run preview</code>). Ahora mismo no hay servidor local.
        </p>
      </section>
    );
  }

  return (
    <section className="carpetas" aria-labelledby="t-carpetas">
      <h2 id="t-carpetas">Tus carpetas</h2>
      {estado.carpetas.length === 0 ? (
        <p className="aviso">
          Todavía no has elegido ninguna carpeta, así que ves <strong>libros de ejemplo que no se pueden abrir</strong>. Elige una carpeta tuya y sus archivos pasarán a ser los libros.
        </p>
      ) : (
        <ul className="lista-carpetas">
          {estado.carpetas.map((c) => (
            <li key={c}>
              <span className="ruta">{c}</span>
              <button onClick={() => hacer('quitar', () => quitarCarpeta(c))} disabled={!!ocupado} aria-label={`Quitar ${c}`}>
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="botones">
        {estado.selector && (
          <button className={estado.carpetas.length ? '' : 'principal'} onClick={() => hacer('elegir', elegirCarpeta)} disabled={!!ocupado}>
            {ocupado === 'elegir' ? 'Elige en la ventana de Windows…' : 'Añadir carpeta…'}
          </button>
        )}
        {estado.carpetas.length > 0 && (
          <button onClick={() => hacer('actualizar', actualizarCatalogo)} disabled={!!ocupado} title="Vuelve a leer las carpetas por si has añadido o borrado archivos">
            {ocupado === 'actualizar' ? 'Actualizando…' : 'Actualizar'}
          </button>
        )}
      </div>
      <form
        className="pegar-ruta"
        onSubmit={(e) => {
          e.preventDefault();
          if (ruta.trim()) void hacer('anadir', () => anadirCarpeta(ruta.trim().replace(/^"|"$/g, '')));
        }}
      >
        <label>
          o pega aquí la ruta de una carpeta
          <input value={ruta} onChange={(e) => setRuta(e.target.value)} placeholder="C:\Users\…\Documents\Apuntes" spellCheck={false} />
        </label>
        <button type="submit" disabled={!!ocupado || !ruta.trim()}>
          {ocupado === 'anadir' ? 'Añadiendo…' : 'Añadir'}
        </button>
      </form>
      {mensaje && (
        <p className={mensaje.tipo === 'error' ? 'error' : 'nota'} role={mensaje.tipo === 'error' ? 'alert' : 'status'}>
          {mensaje.texto}
        </p>
      )}
      <p className="nota">Solo se leen nombres, tamaños y fechas. Nada sale de este ordenador. Si añades, cambias o borras archivos en estas carpetas, la biblioteca se pone al día sola en un par de segundos.</p>
    </section>
  );
}
