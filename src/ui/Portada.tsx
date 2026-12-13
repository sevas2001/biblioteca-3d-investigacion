import { CATEGORIAS, resolverTipo } from '../catalogo/tiposArchivo';
import { useEstado } from '../estado';
import { Ajustes } from './Ajustes';
import { Carpetas } from './Carpetas';
import { Red } from './Red';
import { useSala } from '../red/sala';

/** Pantalla de entrada (y de pausa al pulsar Esc). */
export function Portada() {
  const catalogo = useEstado((s) => s.catalogo);
  const distribucion = useEstado((s) => s.distribucion);
  const origen = useEstado((s) => s.origen);
  const aviso = useEstado((s) => s.aviso);
  const error = useEstado((s) => s.errorPuntero);
  const modo = useEstado((s) => s.modoEscalera);
  const invitado = useSala((s) => s.invitado);
  const aMano = useEstado((s) => Object.keys(s.colocacion).length);
  if (!catalogo || !distribucion) return null;
  const categorias = new Set(catalogo.elementos.map((e) => resolverTipo(e.extension).categoria));

  return (
    <div className="capa-modal portada">
      <div className="tarjeta">
        <h1>Biblioteca</h1>
        <p className="sub">
          {catalogo.elementos.length} archivos en {distribucion.grupos.length} estanterías temáticas
          {origen === 'ejemplo' ? ' · libros de ejemplo' : ''}
        </p>
        {aviso && <p className="aviso">{aviso}</p>}
        {distribucion.fuera.length > 0 && (
          <p className="aviso">
            {distribucion.fuera.length} archivos no caben en las estanterías y solo aparecen en la lista.
          </p>
        )}
        {aMano > 0 && (
          <p className="nota">
            {aMano === 1 ? 'Has cambiado 1 libro de estante.' : `Has cambiado ${aMano} libros de estante.`}{' '}
            <button className="enlace" onClick={() => useEstado.getState().devolver()}>
              Devolverlos a su sitio
            </button>
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="botones">
          <button className="principal" onClick={() => useEstado.getState().entrar()} autoFocus>
            Entrar
          </button>
          <button onClick={() => useEstado.setState({ vista: 'lista' })}>Ver como lista (L)</button>
        </div>
        {!invitado && <Carpetas />}
        <Red />
        <Ajustes />
        <h2>Controles</h2>
        <ul className="controles">
          <li>
            <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> o flechas: andar · <kbd>Mayús</kbd>: correr · <kbd>Espacio</kbd>: saltar
          </li>
          <li>Ratón: mirar · la escalera está enfrente y sube a la entreplanta</li>
          <li>
            Llevas una vela en la mano que alumbra lo que tienes cerca · <kbd>F</kbd> la guarda o la saca (si no apuntas a un libro)
          </li>
          <li>
            Sala de cine: tras el arco de la pared derecha. Apunta a la pantalla y pulsa <kbd>E</kbd> · <kbd>P</kbd> pausa · <kbd>,</kbd> <kbd>.</kbd> ±10 s · <kbd>M</kbd> silencio
          </li>
          <li>
            Apunta a un libro y haz clic o pulsa <kbd>E</kbd>: abre su ficha
          </li>
          <li>
            Apunta a un libro y pulsa <kbd>F</kbd> (o «Cambiar de estante» en su ficha): lo llevas en la mano; apunta a una balda y pulsa <kbd>F</kbd> otra vez para dejarlo · <kbd>Q</kbd> lo devuelve a su sitio
          </li>
          <li>
            <kbd>E</kbd>: abrir lo que apuntas (libro, pantalla) o sentarte en una silla o un banco; sin apuntar a nada abre este menú, y desde cualquier menú lo cierra y vuelves a pasear
          </li>
          <li>
            Sentado: mira alrededor con el ratón; andar o saltar te levanta
          </li>
          <li>
            <kbd>V</kbd>: proyectar en el cine el vídeo que acaba de llegar (cuando sale el aviso)
          </li>
          <li>
            <kbd>Esc</kbd>: soltar el ratón · <kbd>L</kbd>: lista · <kbd>F3</kbd>: métricas
          </li>
        </ul>
        <h2>Colores de los lomos</h2>
        <ul className="leyenda">
          {[...categorias].map((c) => (
            <li key={c}>
              <span className="punto" style={{ background: CATEGORIAS[c].color }} aria-hidden="true" />
              {CATEGORIAS[c].nombre}
            </li>
          ))}
        </ul>
        <p className="nota">
          Colisión de la escalera: {modo === 'rampa' ? 'rampa invisible' : 'peldaños'} (cámbiala con <code>?escalera=peldanos</code> o{' '}
          <code>?escalera=rampa</code>).
        </p>
      </div>
    </div>
  );
}
