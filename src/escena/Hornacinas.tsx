import { useMemo } from 'react';
import { ALTA } from '../calidad';
import { materialesEdificio } from './Edificio';
import { piezasAbside, piezasExedra } from './hornacina';
import { mate } from './materiales';
import { mosaicoAbside, venera } from './texturas';

/**
 * Ábside (con la estatua grande, que pone Adornos) y exedra (con su banco):
 * las piezas curvas que no salen de cajas. La colisión está en planos.ts.
 */
export function Hornacinas() {
  const mat = materialesEdificio();
  const abside = useMemo(piezasAbside, []);
  const exedra = useMemo(piezasExedra, []);
  const mosaico = useMemo(() => {
    const t = mosaicoAbside();
    // Teselas de vidrio: pulidas, devuelven la luz de los candelabros.
    return mate({ map: t.map, emissiveMap: t.dorado, emissive: '#ffcf6a', emissiveIntensity: ALTA ? 0.5 : 0.3 }, { rugosidad: 0.32, reflejo: 0.5 });
  }, []);
  const concha = useMemo(() => {
    const t = venera();
    return mate({ map: t.map, bumpMap: t.bump ?? null, bumpScale: 6 }, { rugosidad: 0.6 });
  }, []);
  return (
    <>
      {[
        { piezas: abside, cupula: mosaico },
        { piezas: exedra, cupula: concha },
      ].map(({ piezas, cupula }, i) => (
        <group key={i}>
          <mesh geometry={piezas.pared} material={mat.pared} receiveShadow={ALTA} />
          <mesh geometry={piezas.marmol} material={mat.peldano} receiveShadow={ALTA} castShadow={ALTA} />
          <mesh geometry={piezas.cupula} material={cupula} />
        </group>
      ))}
    </>
  );
}
