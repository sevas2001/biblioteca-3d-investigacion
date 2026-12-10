import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, type Group, type Mesh, MeshLambertMaterial, type PointLight, Vector3 } from 'three';
import { useEstado } from '../estado';
import { halo } from './texturas';

/** Dónde queda la mano respecto a los ojos: abajo a la derecha, un poco por delante. */
const REPOSO = new Vector3(0.3, -0.3, -0.52);

/**
 * La mano del visitante sosteniendo una palmatoria con una vela encendida.
 * Sigue a la cámara con un ligero retraso y balanceo, y alumbra lo que tiene
 * cerca (una luz puntual más). Se guarda o se saca con la tecla F.
 */
export function Mano() {
  const camera = useThree((s) => s.camera);
  const vista = useEstado((s) => s.vista);
  const enMano = useEstado((s) => s.velaEnMano);
  const grupo = useRef<Group>(null);
  const luz = useRef<PointLight>(null);
  const llama = useRef<Mesh>(null);
  const anterior = useRef(new Vector3());
  const paso = useRef(0);
  const destino = useMemo(() => new Vector3(), []);
  const mat = useMemo(
    () => ({
      piel: new MeshLambertMaterial({ color: '#6b4a36' }),
      manga: new MeshLambertMaterial({ color: '#3d3222' }),
      bronce: new MeshLambertMaterial({ color: '#4a3413', emissive: '#2a1a05' }),
      cera: new MeshLambertMaterial({ color: '#8f8468', emissive: '#5a3d16' }),
      halo: halo(),
    }),
    [],
  );
  const visible = vista === 'paseo' && enMano;

  useFrame(({ clock }, dt) => {
    const g = grupo.current;
    if (!g || !visible) return;
    const t = clock.elapsedTime;
    // Balanceo al andar: avanza con la distancia recorrida, no con el tiempo.
    const andado = Math.hypot(camera.position.x - anterior.current.x, camera.position.z - anterior.current.z);
    anterior.current.copy(camera.position);
    if (andado < 1) paso.current += andado * 2.2;
    destino.set(REPOSO.x + Math.sin(paso.current) * 0.012, REPOSO.y + Math.abs(Math.cos(paso.current)) * 0.014 + Math.sin(t * 1.3) * 0.003, REPOSO.z);
    destino.applyQuaternion(camera.quaternion).add(camera.position);
    // Sigue a la cámara con un pelín de retraso, para que no parezca pegada a la pantalla.
    const k = 1 - Math.exp(-dt * 28);
    if (g.position.distanceTo(destino) > 1.5) g.position.copy(destino);
    else g.position.lerp(destino, k);
    g.quaternion.slerp(camera.quaternion, 1 - Math.exp(-dt * 16));
    const p = 0.88 + 0.08 * Math.sin(t * 9.1) + 0.05 * Math.sin(t * 23.3) + 0.04 * Math.sin(t * 3.7);
    if (luz.current) luz.current.intensity = 7 * p;
    if (llama.current) llama.current.scale.set(0.011 * (1.12 - (p - 0.88)), 0.03 * p, 0.011);
  });

  if (!visible) return null;
  return (
    <group ref={grupo}>
      {/* Antebrazo con manga de lino, entra desde abajo a la derecha. */}
      <mesh material={mat.manga} position={[0.085, -0.2, 0.13]} rotation={[0.75, 0, 0.32]}>
        <cylinderGeometry args={[0.04, 0.052, 0.34, 12]} />
      </mesh>
      <mesh material={mat.piel} position={[0.027, -0.055, 0.03]} rotation={[0.75, 0, 0.32]}>
        <cylinderGeometry args={[0.027, 0.033, 0.07, 10]} />
      </mesh>
      {/* Puño cerrado alrededor del mango. */}
      <mesh material={mat.piel} position={[0.008, -0.01, 0.006]} scale={[0.04, 0.045, 0.036]}>
        <sphereGeometry args={[1, 14, 10]} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} material={mat.piel} position={[-0.012, 0.022 - i * 0.019, -0.026]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.0095, 0.04 - Math.abs(i - 1.2) * 0.005, 4, 8]} />
        </mesh>
      ))}
      <mesh material={mat.piel} position={[-0.022, 0.034, 0.004]} rotation={[0.5, 0, 1.1]}>
        <capsuleGeometry args={[0.0105, 0.034, 4, 8]} />
      </mesh>
      {/* Palmatoria de bronce: mango, platillo y cazoleta. */}
      <mesh material={mat.bronce} position={[-0.004, 0.0, -0.012]}>
        <cylinderGeometry args={[0.009, 0.011, 0.13, 10]} />
      </mesh>
      <mesh material={mat.bronce} position={[-0.004, 0.068, -0.012]}>
        <cylinderGeometry args={[0.062, 0.03, 0.012, 20]} />
      </mesh>
      <mesh material={mat.bronce} position={[-0.004, 0.082, -0.012]}>
        <cylinderGeometry args={[0.019, 0.015, 0.02, 12]} />
      </mesh>
      <mesh material={mat.cera} position={[-0.004, 0.142, -0.012]}>
        <cylinderGeometry args={[0.013, 0.014, 0.11, 10]} />
      </mesh>
      <mesh ref={llama} position={[-0.004, 0.2, -0.012]} scale={[0.011, 0.03, 0.011]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial color="#ffd08a" toneMapped={false} />
      </mesh>
      <sprite position={[-0.004, 0.225, -0.012]} scale={[0.22, 0.22, 0.22]}>
        <spriteMaterial map={mat.halo} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} opacity={0.8} />
      </sprite>
      <pointLight ref={luz} position={[-0.05, 0.36, -0.3]} intensity={7} distance={9} decay={1.7} color="#ffc78a" />
    </group>
  );
}
