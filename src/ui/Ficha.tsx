import { useEffect, useRef, useState } from 'react';
import { type Accion, accionesPara, resolverTipo } from '../catalogo/tiposArchivo';
import { proyectar } from '../cine/video';
import { useEstado } from '../estado';
import { fechaLegible, rutaCompleta, tamanoLegible, ubicacionLegible } from './formato';

const MAX_TEXTO = 200 * 1024;

type Vista = { tipo: 'nada' } | { tipo: 'cargando' } | { tipo: 'texto'; texto: string; recortado: boolean } | { tipo: 'media' } | { tipo: 'error'; mensaje: string };

/** Abre el libro que está al lado en el estante (el orden en que están colocados). */
function vecino(paso: number) {
  const s = useEstado.getState();
  const orden = s.distribucion?.libros;
  if (!orden?.length || s.seleccionado === null) return;
  const i = orden.findIndex((l) => l.indice === s.seleccionado);
  if (i < 0) return;
  useEstado.setState({ seleccionado: orden[(i + paso + orden.length) % orden.length].indice });
}

/** Ficha de un archivo: información, documentación del formato y acciones. */
export function Ficha() {
  const indice = useEstado((s) => s.seleccionado);
  const catalogo = useEstado((s) => s.catalogo);
  const origen = useEstado((s) => s.origen);
  const distribucion = useEstado((s) => s.distribucion);
  const huecos = useEstado((s) => s.huecos);
  const desde = useEstado((s) => s.fichaDesde);
  const cerrar = useEstado((s) => s.cerrarFicha);
  const colocacion = useEstado((s) => s.colocacion);
  const [vista, setVista] = useState<Vista>({ tipo: 'nada' });
  const [aviso, setAviso] = useState('');
  const dialogo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVista({ tipo: 'nada' });
    setAviso('');
    dialogo.current?.focus();
  }, [indice]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.pointerLockElement) cerrar();
      // Flechas: pasar al libro de al lado (salvo si se está usando un reproductor o un campo).
      const t = e.target;
      if (t instanceof HTMLMediaElement || t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowLeft') vecino(-1);
      else if (e.key === 'ArrowRight') vecino(1);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [cerrar]);

  if (indice === null || !catalogo) return null;
  const el = catalogo.elementos[indice];
  if (!el) return null;
  const tipo = resolverTipo(el.extension);
  const acciones = accionesPara(tipo);
  const url = `/api/archivo/${el.id}`;
  const sinArchivo = origen === 'ejemplo';
  const ruta = rutaCompleta(catalogo, el);

  async function ejecutar(a: Accion) {
    setAviso('');
    try {
      switch (a.id) {
        case 'ver':
          if (tipo.vista === 'texto') {
            setVista({ tipo: 'cargando' });
            const r = await fetch(url, { headers: { Range: `bytes=0-${MAX_TEXTO - 1}` } });
            if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `Error ${r.status}`);
            const buf = await r.arrayBuffer();
            const texto = new TextDecoder('utf-8', { fatal: false }).decode(buf);
            setVista({ tipo: 'texto', texto, recortado: el.tamano > MAX_TEXTO });
          } else setVista({ tipo: 'media' });
          break;
        case 'cine':
          proyectar(indice!);
          setAviso('Proyectando en la sala de cine: está tras el arco de la pared derecha de la planta baja.');
          break;
        case 'pestana':
          window.open(url, '_blank', 'noopener');
          break;
        case 'descargar': {
          const enlace = document.createElement('a');
          enlace.href = `${url}?descargar`;
          enlace.download = el.nombre;
          enlace.click();
          break;
        }
        case 'copiarRuta':
          await navigator.clipboard.writeText(ruta);
          setAviso('Ruta copiada.');
          break;
        case 'copiarNombre':
          await navigator.clipboard.writeText(el.nombre);
          setAviso('Nombre copiado.');
          break;
      }
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : String(e);
      if (a.id === 'ver') setVista({ tipo: 'error', mensaje });
      else setAviso(`No se pudo: ${mensaje}`);
    }
  }

  return (
    <div className="capa-modal" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && cerrar()}>
      <div className="ficha" role="dialog" aria-modal="true" aria-labelledby="ficha-titulo" tabIndex={-1} ref={dialogo}>
        <header className="ficha-cabecera">
          <span className="lomo" style={{ background: tipo.info.color }} aria-hidden="true" />
          <div>
            <h2 id="ficha-titulo">{el.nombre}</h2>
            <p className="ficha-sub">
              {tipo.formato} · {tipo.info.nombre} · {tamanoLegible(el.tamano)}
            </p>
          </div>
          <button className="boton-cerrar" onClick={cerrar} aria-label="Cerrar la ficha">
            ✕
          </button>
        </header>

        <div className="ficha-cuerpo">
          <section aria-labelledby="t-info">
            <h3 id="t-info">Información</h3>
            <dl className="datos">
              <dt>Carpeta</dt>
              <dd>{el.carpeta || '(raíz)'}</dd>
              <dt>Ruta</dt>
              <dd className="ruta">{ruta}</dd>
              <dt>Tamaño</dt>
              <dd>
                {tamanoLegible(el.tamano)} ({el.tamano.toLocaleString('es-ES')} bytes)
              </dd>
              <dt>Modificado</dt>
              <dd>{fechaLegible(el.modificado)}</dd>
              <dt>Creado</dt>
              <dd>{fechaLegible(el.creado)}</dd>
              <dt>En la biblioteca</dt>
              <dd>
                {ubicacionLegible(huecos, distribucion?.huecoDe.get(indice))}
                {distribucion?.aMano.has(indice) ? ' (lo pusiste tú ahí)' : ''}
              </dd>
            </dl>
            <div className="acciones colocar">
              <button onClick={() => useEstado.getState().llevar(indice)} title="Lo llevas en la mano: apunta a la balda que quieras y haz clic para dejarlo">
                Cambiar de estante
              </button>
              {el.id in colocacion && <button onClick={() => useEstado.getState().devolver(indice)}>Devolver a su sitio</button>}
            </div>
          </section>

          <section aria-labelledby="t-doc">
            <h3 id="t-doc">Documentación del formato</h3>
            <p>
              <strong>{tipo.formato}</strong> {el.extension && <code>.{el.extension}</code>}: {tipo.doc}
            </p>
            <p>{tipo.info.descripcion}</p>
            {tipo.programas && <p>Se suele abrir con: {tipo.programas}.</p>}
          </section>

          <section aria-labelledby="t-acc">
            <h3 id="t-acc">Qué puedes hacer</h3>
            <div className="acciones">
              {acciones.map((a) => {
                const desactivada = a.necesitaArchivo && sinArchivo;
                return (
                  <button key={a.id} onClick={() => ejecutar(a)} disabled={desactivada} title={desactivada ? 'Archivo de ejemplo: no existe en disco.' : undefined}>
                    {a.etiqueta}
                  </button>
                );
              })}
            </div>
            {sinArchivo && (
              <p className="aviso">
                Este es un <strong>libro de ejemplo</strong>: el archivo es inventado y no se puede abrir. Para leer tus archivos de verdad, elige tus carpetas en la portada.{' '}
                <button className="enlace" onClick={() => useEstado.setState({ seleccionado: null, vista: 'portada' })}>
                  Elegir mis carpetas
                </button>
              </p>
            )}
            {!tipo.vista && !sinArchivo && <p className="nota">La biblioteca no sabe mostrar este formato dentro del navegador.</p>}
            {aviso && (
              <p className="nota" role="status">
                {aviso}
              </p>
            )}
          </section>

          {vista.tipo !== 'nada' && (
            <section aria-labelledby="t-vista" className="vista-previa">
              <h3 id="t-vista">Vista previa</h3>
              {vista.tipo === 'cargando' && <p>Cargando…</p>}
              {vista.tipo === 'error' && <p className="error">No se pudo abrir: {vista.mensaje}</p>}
              {vista.tipo === 'texto' && (
                <>
                  {vista.recortado && <p className="nota">Se muestran los primeros 200 KB.</p>}
                  <pre>{vista.texto}</pre>
                </>
              )}
              {vista.tipo === 'media' && tipo.vista === 'imagen' && <img src={url} alt={el.nombre} onError={() => setVista({ tipo: 'error', mensaje: 'el navegador no puede mostrar esta imagen.' })} />}
              {vista.tipo === 'media' && tipo.vista === 'pdf' && <iframe src={url} title={el.nombre} />}
              {vista.tipo === 'media' && tipo.vista === 'audio' && <audio src={url} controls autoPlay />}
              {vista.tipo === 'media' && tipo.vista === 'video' && (
                <video src={url} controls onError={() => setVista({ tipo: 'error', mensaje: 'el navegador no puede reproducir este vídeo (formato o códec no admitido).' })} />
              )}
            </section>
          )}
        </div>

        <footer className="ficha-pie">
          <span className="vecinos">
            <button onClick={() => vecino(-1)} aria-label="Libro anterior del estante" title="Libro anterior (←)">
              ← Anterior
            </button>
            <button onClick={() => vecino(1)} aria-label="Libro siguiente del estante" title="Libro siguiente (→)">
              Siguiente →
            </button>
          </span>
          {desde === 'paseo' ? (
            <button className="principal" onClick={() => useEstado.getState().entrar()}>
              Volver a la biblioteca
            </button>
          ) : (
            <button className="principal" onClick={cerrar}>
              Volver
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
