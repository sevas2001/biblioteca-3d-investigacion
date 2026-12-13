import { type FormEvent, useEffect, useState } from 'react';
import { conectarJellyfin, desconectarJellyfin, type EstadoJellyfin, estadoJellyfin, type Pelicula, peliculasJellyfin } from '../cine/jellyfin';
import { proyectarJellyfin, tiempoLegible } from '../cine/video';
import { useEstado } from '../estado';

/** Parte de la cartelera que conecta con un servidor Jellyfin y lista sus películas. */
export function CarteleraJellyfin() {
  const enPantalla = useEstado((s) => s.cine.jellyfin?.id);
  const [estado, setEstado] = useState<EstadoJellyfin | null>(null);
  const [lista, setLista] = useState<{ peliculas: Pelicula[]; total: number } | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [url, setUrl] = useState('');
  const [usuario, setUsuario] = useState('');
  const [clave, setClave] = useState('');
  const [texto, setTexto] = useState('');

  const cargarLista = () =>
    peliculasJellyfin()
      .then(setLista)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));

  useEffect(() => {
    estadoJellyfin()
      .then((e) => {
        setEstado(e);
        if (e.conectado) void cargarLista();
      })
      // Sin servidor local (página estática) esta parte no se enseña.
      .catch(() => setEstado(null));
  }, []);

  if (!estado) return null;

  const conectar = (ev: FormEvent) => {
    ev.preventDefault();
    setOcupado(true);
    setError('');
    conectarJellyfin(url, usuario, clave)
      .then((e) => {
        setEstado(e);
        setClave('');
        return cargarLista();
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setOcupado(false));
  };
  const desconectar = () => {
    setOcupado(true);
    desconectarJellyfin()
      .then((e) => {
        setEstado(e);
        setLista(null);
        setError('');
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setOcupado(false));
  };

  const filtro = texto.trim().toLowerCase();
  const visibles = (lista?.peliculas ?? []).filter((p) => !filtro || `${p.nombre} ${p.detalle}`.toLowerCase().includes(filtro));
  const sinCifrar = /^http:\/\//i.test(url.trim()) && !/^http:\/\/(localhost|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/i.test(url.trim());

  return (
    <section aria-labelledby="t-jellyfin" className="jellyfin">
      <h3 id="t-jellyfin">Jellyfin</h3>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!estado.conectado ? (
        <form onSubmit={conectar} className="jellyfin-form">
          <p className="nota">Conecta con un servidor Jellyfin (el de un amigo, por ejemplo) para proyectar sus películas aquí.</p>
          <label>
            Dirección del servidor
            <input className="buscar" type="text" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://192.168.1.20:8096" required autoComplete="url" />
          </label>
          <label>
            Usuario
            <input className="buscar" type="text" value={usuario} onChange={(e) => setUsuario(e.target.value)} required autoComplete="username" />
          </label>
          <label>
            Contraseña
            <input className="buscar" type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="current-password" />
          </label>
          {sinCifrar && <p className="aviso">Esa dirección no usa https: la contraseña viajará sin cifrar por internet. Si el servidor tiene dirección https, usa esa.</p>}
          <div className="acciones">
            <button className="principal" type="submit" disabled={ocupado}>
              {ocupado ? 'Conectando…' : 'Conectar'}
            </button>
          </div>
          <p className="nota">
            La contraseña solo se usa para pedir una llave de acceso y no se guarda. La llave queda en este ordenador (<code>biblioteca.jellyfin.json</code>), fuera del repositorio. Esta conexión sigue la documentación oficial de Jellyfin, pero aún no se ha probado con un servidor de verdad.
          </p>
        </form>
      ) : (
        <>
          <p>
            Conectado a <strong>{estado.servidor || estado.url}</strong>
            {estado.usuario ? ` como ${estado.usuario}` : ''}.{' '}
            <button className="enlace" onClick={desconectar} disabled={ocupado}>
              Desconectar
            </button>
          </p>
          {!lista && !error && <p className="nota">Cargando la lista…</p>}
          {lista && lista.peliculas.length === 0 && <p className="aviso">Ese servidor no tiene películas ni episodios a la vista de este usuario.</p>}
          {lista && lista.peliculas.length > 0 && (
            <>
              {lista.peliculas.length > 8 && <input className="buscar" type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar en Jellyfin" aria-label="Buscar en Jellyfin" />}
              <ul className="videos">
                {visibles.slice(0, 200).map((p) => (
                  <li key={p.id}>
                    <button className={p.id === enPantalla ? 'principal' : ''} onClick={() => proyectarJellyfin(p)}>
                      {p.id === enPantalla ? 'Volver a empezar' : 'Proyectar'}
                    </button>
                    <span className="nombre">{p.nombre}</span>
                    <span className="nota">{[p.detalle, p.duracion ? tiempoLegible(p.duracion) : ''].filter(Boolean).join(' · ') || 'Jellyfin'}</span>
                  </li>
                ))}
              </ul>
              {visibles.length > 200 && <p className="nota">Se muestran 200 de {visibles.length}; usa el buscador.</p>}
              {lista.total > lista.peliculas.length && <p className="nota">El servidor tiene {lista.total}; aquí se listan las primeras {lista.peliculas.length}.</p>}
            </>
          )}
        </>
      )}
    </section>
  );
}
