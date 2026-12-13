import { useDeferredValue, useMemo, useState } from 'react';
import { type Categoria, CATEGORIAS, resolverTipo } from '../catalogo/tiposArchivo';
import { useEstado } from '../estado';
import { fechaLegible, tamanoLegible } from './formato';

const PAGINA = 200;

/** Modo lista: la misma biblioteca sin 3D, con búsqueda y filtros. Accesible con teclado y lector de pantalla. */
export function Lista() {
  const catalogo = useEstado((s) => s.catalogo);
  const distribucion = useEstado((s) => s.distribucion);
  const abrirFicha = useEstado((s) => s.abrirFicha);
  const [texto, setTexto] = useState('');
  const [grupo, setGrupo] = useState('');
  const [categoria, setCategoria] = useState<'' | Categoria>('');
  const [limite, setLimite] = useState(PAGINA);
  const busqueda = useDeferredValue(texto.trim().toLowerCase());

  const grupoDe = useMemo(() => {
    const m = new Map<number, string>();
    distribucion?.grupos.forEach((g) => g.indices.forEach((i) => m.set(i, g.clave)));
    return m;
  }, [distribucion]);

  const filas = useMemo(() => {
    if (!catalogo || !distribucion) return [];
    const orden = distribucion.grupos.flatMap((g) => g.indices);
    return orden.filter((i) => {
      const e = catalogo.elementos[i];
      if (grupo && grupoDe.get(i) !== grupo) return false;
      if (categoria && resolverTipo(e.extension).categoria !== categoria) return false;
      if (busqueda && !e.rutaRelativa.toLowerCase().includes(busqueda)) return false;
      return true;
    });
  }, [catalogo, distribucion, grupo, categoria, busqueda, grupoDe]);

  if (!catalogo || !distribucion) return null;

  return (
    <main className="lista" aria-labelledby="lista-titulo">
      <header className="lista-cabecera">
        <h1 id="lista-titulo">Biblioteca · lista</h1>
        <button className="principal" onClick={() => useEstado.getState().entrar()}>
          Entrar en 3D
        </button>
        <button onClick={() => useEstado.setState({ vista: 'portada' })}>Volver a la portada</button>
      </header>
      <div className="filtros" role="search">
        <label>
          Buscar
          <input type="search" value={texto} onChange={(e) => (setTexto(e.target.value), setLimite(PAGINA))} placeholder="nombre o carpeta" autoFocus />
        </label>
        <label>
          Estantería
          <select value={grupo} onChange={(e) => (setGrupo(e.target.value), setLimite(PAGINA))}>
            <option value="">Todas</option>
            {distribucion.grupos.map((g) => (
              <option key={g.clave} value={g.clave}>
                {g.titulo} ({g.indices.length})
              </option>
            ))}
          </select>
        </label>
        <label>
          Tipo
          <select value={categoria} onChange={(e) => (setCategoria(e.target.value as Categoria | ''), setLimite(PAGINA))}>
            <option value="">Todos</option>
            {(Object.keys(CATEGORIAS) as Categoria[]).map((c) => (
              <option key={c} value={c}>
                {CATEGORIAS[c].nombre}
              </option>
            ))}
          </select>
        </label>
        <p role="status" className="contador">
          {filas.length} de {catalogo.elementos.length} archivos
        </p>
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">Nombre</th>
            <th scope="col">Carpeta</th>
            <th scope="col">Tipo</th>
            <th scope="col">Tamaño</th>
            <th scope="col">Modificado</th>
          </tr>
        </thead>
        <tbody>
          {filas.slice(0, limite).map((i) => {
            const e = catalogo.elementos[i];
            const t = resolverTipo(e.extension);
            return (
              <tr key={e.id}>
                <td>
                  <span className="punto" style={{ background: t.info.color }} aria-hidden="true" />
                  <button className="enlace" onClick={() => abrirFicha(i, 'lista')}>
                    {e.nombre}
                  </button>
                </td>
                <td>{e.carpeta || '(raíz)'}</td>
                <td>{t.formato}</td>
                <td>{tamanoLegible(e.tamano)}</td>
                <td>{fechaLegible(e.modificado)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {filas.length > limite && (
        <button className="mas" onClick={() => setLimite((l) => l + PAGINA)}>
          Mostrar {Math.min(PAGINA, filas.length - limite)} más
        </button>
      )}
    </main>
  );
}
