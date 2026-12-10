import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  type InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type PointLight,
  SphereGeometry,
  Vector3,
} from 'three';
import { ALTA } from '../calidad';
import { Instancias } from './Edificio';
import { iluminacion } from './planos';
import { halo } from './texturas';

const RADIO_VELA = 0.018;
const ALTO_LLAMA = 0.06;

/** Parpadeo suave: suma de senos con fases distintas por vela (sin azar, sin saltos). */
const parpadeo = (t: number, k: number) => 0.86 + 0.09 * Math.sin(t * 9.1 + k * 1.7) + 0.05 * Math.sin(t * 23.3 + k * 4.1) + 0.04 * Math.sin(t * 3.7 + k * 0.9);

/**
 * Velas: cuerpos de cera, llamas que tiemblan, un halo por llama y unas pocas
 * luces puntuales que oscilan. Cuatro draw calls para todas.
 */
export function Velas() {
  const { velas, luces } = useMemo(iluminacion, []);
  const llamas = useRef<InstancedMesh>(null);
  const refLuces = useRef<(PointLight | null)[]>([]);

  const cera = useMemo(
    () => ({
      geometria: new CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0),
      material: new MeshLambertMaterial({ color: '#e9dcb8', emissive: '#6b4a1c' }),
      matrices: velas.map((v) => new Matrix4().makeScale(RADIO_VELA, v.alto, RADIO_VELA).setPosition(...v.pos)),
    }),
    [velas],
  );
  const llama = useMemo(
    () => ({
      geometria: new SphereGeometry(1, 8, 6).translate(0, 1, 0),
      material: new MeshBasicMaterial({ color: new Color('#ffc46b').multiplyScalar(ALTA ? 2.2 : 1), toneMapped: false }),
    }),
    [],
  );
  const halos = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(velas.flatMap((v) => [v.pos[0], v.pos[1] + v.alto + ALTO_LLAMA * 0.6, v.pos[2]]), 3));
    return g;
  }, [velas]);
  const texturaHalo = useMemo(halo, []);

  useLayoutEffect(() => {
    llamas.current?.computeBoundingSphere();
  }, []);

  const mtx = useMemo(() => new Matrix4(), []);
  const escala = useMemo(() => new Vector3(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const m = llamas.current;
    if (m) {
      velas.forEach((v, i) => {
        const p = parpadeo(t, i);
        const ladeo = Math.sin(t * 5.3 + i * 2.3) * 0.004;
        mtx.makeScale(...escala.set(0.011 * (1.1 - (p - 0.86)), (ALTO_LLAMA / 2) * p, 0.011).toArray());
        mtx.setPosition(v.pos[0] + ladeo, v.pos[1] + v.alto + 0.004, v.pos[2]);
        m.setMatrixAt(i, mtx);
      });
      m.instanceMatrix.needsUpdate = true;
    }
    luces.forEach((l, i) => {
      const luz = refLuces.current[i];
      if (luz) luz.intensity = l.intensidad * parpadeo(t * 0.6, i * 7 + 3);
    });
  });

  return (
    <>
      <Instancias geometria={cera.geometria} material={cera.material} matrices={cera.matrices} sombra={false} />
      <instancedMesh ref={llamas} args={[llama.geometria, llama.material, velas.length]} frustumCulled={false} />
      <points geometry={halos} frustumCulled={false}>
        <pointsMaterial map={texturaHalo} size={0.5} sizeAttenuation transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </points>
      {luces.map((l, i) => (
        <pointLight
          key={i}
          ref={(o) => {
            refLuces.current[i] = o;
          }}
          position={l.pos}
          intensity={l.intensidad}
          distance={l.distancia}
          decay={1.6}
          color="#ffc78a"
        />
      ))}
    </>
  );
}
