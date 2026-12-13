import { useEffect, useRef, useState } from 'react';

/**
 * Carátula de un vídeo: su primer fotograma. El navegador lo saca al cargar solo los metadatos,
 * y solo se pide cuando la fila entra en pantalla, para no abrir todos los vídeos a la vez.
 */
export function Miniatura({ src }: { src: string }) {
  const caja = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [estado, setEstado] = useState<'cargando' | 'lista' | 'fallo'>('cargando');
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const o = new IntersectionObserver((entradas) => {
      if (entradas.some((e) => e.isIntersecting)) {
        setVisible(true);
        o.disconnect();
      }
    }, { rootMargin: '200px' });
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return (
    <div ref={caja} className={`miniatura mini-${estado}`} aria-hidden="true">
      {visible && estado !== 'fallo' && (
        // El fragmento #t pide el fotograma de ese instante en vez de uno negro del arranque.
        <video src={`${src}#t=0.5`} preload="metadata" muted playsInline tabIndex={-1} onLoadedData={() => setEstado('lista')} onError={() => setEstado('fallo')} />
      )}
      {estado === 'fallo' && <span>sin carátula</span>}
    </div>
  );
}
