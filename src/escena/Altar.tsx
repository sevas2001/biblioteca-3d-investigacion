import { useEffect, useMemo, useState } from 'react';
import { SRGBColorSpace, type Texture, TextureLoader } from 'three';
import { CAPILLA, marcosCapilla } from './planos';

/**
 * Cuadros de la capilla del altar. Las fotos viven en public/altar/ (no se suben al repositorio)
 * y se listan en public/altar/indice.json; sin ellas los marcos quedan vacíos.
 */
export function Altar() {
  const marcos = useMemo(marcosCapilla, []);
  const [fotos, setFotos] = useState<(Texture | null)[]>([]);
  useEffect(() => {
    let vivo = true;
    const cargadas: Texture[] = [];
    fetch('/altar/indice.json')
      .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? (r.json() as Promise<string[]>) : []))
      .then((nombres) => {
        if (!vivo || !Array.isArray(nombres) || !nombres.length) return;
        const cargador = new TextureLoader();
        // Si hay más marcos que fotos, se repiten; si hay más fotos, sobran las últimas.
        setFotos(
          marcos.map((_, i) => {
            const nombre = nombres[i % nombres.length];
            if (typeof nombre !== 'string' || !/^[\w.-]+$/.test(nombre)) return null;
            const t = cargador.load(`/altar/${nombre}`);
            t.colorSpace = SRGBColorSpace;
            cargadas.push(t);
            return t;
          }),
        );
      })
      .catch(() => {});
    return () => {
      vivo = false;
      for (const t of cargadas) t.dispose();
    };
  }, [marcos]);
  const zc = (CAPILLA.z0 + CAPILLA.z1) / 2;
  return (
    <>
      {marcos.map((m, i) => (
        <mesh key={i} position={m.pos} rotation={[0, m.rotY, 0]}>
          <planeGeometry args={[m.ancho, m.alto]} />
          {/* Sin luz propia de la escena: una foto se tiene que ver igual en toda la sala. */}
          {fotos[i] ? <meshBasicMaterial map={fotos[i]} color="#b9b2a6" /> : <meshBasicMaterial color="#1a130e" />}
        </mesh>
      ))}
      {/* Aureola dorada detrás del cuadro grande. */}
      <mesh position={[CAPILLA.x0 + 0.02, 3.05, zc]} rotation={[0, Math.PI / 2, 0]}>
        <ringGeometry args={[1.05, 1.22, 64]} />
        <meshBasicMaterial color="#e0a83a" />
      </mesh>
    </>
  );
}
