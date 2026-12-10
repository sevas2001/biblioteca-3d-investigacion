import { useMemo } from 'react';
import { MeshLambertMaterial } from 'three';
import { ALTA } from '../calidad';
import { materialesEdificio } from './Edificio';
import { piezasAbside, piezasExedra } from './hornacina';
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
    return new MeshLambertMaterial({ map: t.map, emissiveMap: t.dorado, emissive: '#ffcf6a', emissiveIntensity: ALTA ? 0.5 : 0.3 });
  }, []);
  const concha = useMemo(() => {
    const t = venera();
    return new MeshLambertMaterial({ map: t.map, bumpMap: t.bump ?? null, bumpScale: 6 });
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
