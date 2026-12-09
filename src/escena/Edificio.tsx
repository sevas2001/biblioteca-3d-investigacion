import { StaticCollider } from 'bvhecctrl';
import { useEffect, useMemo, useRef } from 'react';
import { type BufferGeometry, Euler, Group, Matrix4, Quaternion, Vector3 } from 'three';
import { useEstado } from '../estado';
import {
  barandillas,
  type Caja,
  cierresEscalera,
  estructura,
  huecos as calcularHuecos,
  type Material,
  MEDIDAS,
  type ModoEscalera,
  peldanos,
  piezasEstanteria,
  rampa,
} from './planos';
import { geometriaDeCajas, unirGeometrias } from './geometria';

const COLORES: Record<Material, string> = {
  suelo: '#6e4c30',
  pared: '#e6dcc6',
  techo: '#f2ece0',
  madera: '#7a5232',
  maderaOscura: '#4a3020',
  peldano: '#8a6440',
  barandilla: '#2b2b2b',
};

const matrizHueco = (x: number, y: number, z: number, rotY: number) =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, rotY, 0)), new Vector3(1, 1, 1));

/** Lo que se ve: una geometría unida por material. */
function useGeometriasVisibles(): [Material, BufferGeometry][] {
  return useMemo(() => {
    const porMaterial = new Map<Material, Caja[]>();
    const add = (c: Caja) => {
      if (!porMaterial.has(c.material)) porMaterial.set(c.material, []);
      porMaterial.get(c.material)!.push(c);
    };
    [...estructura(), ...peldanos(), ...cierresEscalera(), ...barandillas().visual].forEach(add);
    const res: [Material, BufferGeometry][] = [];
    for (const [mat, cajas] of porMaterial) res.push([mat, geometriaDeCajas(cajas)]);
    // Estanterías: las piezas de cada mueble se colocan en su hueco.
    const piezas = piezasEstanteria();
    const porMat = new Map<Material, BufferGeometry[]>();
    for (const h of calcularHuecos()) {
      const mtx = matrizHueco(h.x, h.y, h.z, h.rotY);
      for (const mat of ['madera', 'maderaOscura'] as const) {
        const g = geometriaDeCajas(
          piezas.filter((p) => p.material === mat),
          mtx,
        );
        if (!porMat.has(mat)) porMat.set(mat, []);
        porMat.get(mat)!.push(g);
      }
    }
    for (const [mat, gs] of porMat) {
      const cajas = res.find(([m]) => m === mat);
      const todas = cajas ? [cajas[1], ...gs] : gs;
      const unida = unirGeometrias(todas);
      if (cajas) cajas[1] = unida;
      else res.push([mat, unida]);
    }
    return res;
  }, []);
}

/** Lo que colisiona: cajas sencillas, sin detalles (barrotes, baldas). */
function geometriaColision(modo: ModoEscalera): BufferGeometry {
  const e = MEDIDAS.estanteria;
  const volumenes: Caja[] = calcularHuecos().map((h) => ({
    centro: [h.x, h.y + e.alto / 2, h.z],
    tamano: [e.ancho, e.alto, e.fondo],
    rotY: h.rotY,
    material: 'madera',
  }));
  const escalera = modo === 'rampa' ? [rampa()] : peldanos();
  return geometriaDeCajas([...estructura(), ...escalera, ...cierresEscalera(), ...barandillas().colision, ...volumenes]);
}

export function Edificio() {
  const geometrias = useGeometriasVisibles();
  const modo = useEstado((s) => s.modoEscalera);
  const colision = useMemo(() => geometriaColision(modo), [modo]);
  const grupo = useRef<Group>(null);

  // Las mallas del edificio tapan la retícula (no se puede elegir un libro a través del suelo).
  useEffect(() => {
    if (grupo.current) useEstado.setState({ oclusores: grupo.current.children });
  }, []);

  return (
    <>
      <group ref={grupo}>
        {geometrias.map(([mat, g]) => (
          <mesh key={mat} geometry={g}>
            <meshStandardMaterial color={COLORES[mat]} roughness={mat === 'barandilla' ? 0.4 : 0.85} />
          </mesh>
        ))}
      </group>
      {/* Al cambiar el modo de escalera hay que volver a montar el colisionador: BVHEcctrl lo construye una vez al montarse. */}
      <StaticCollider key={modo}>
        <mesh geometry={colision} visible={false} />
      </StaticCollider>
    </>
  );
}
