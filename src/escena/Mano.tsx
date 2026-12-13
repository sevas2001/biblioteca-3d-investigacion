import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, Color, DoubleSide, type Group, type Mesh, MeshBasicMaterial, MeshLambertMaterial, type PointLight, Quaternion, Vector3 } from 'three';
import { ALTA } from '../calidad';
import { useEstado } from '../estado';
import { halo } from './texturas';

/** Dónde queda el puño respecto a los ojos: a la derecha, un poco por delante. */
const REPOSO = new Vector3(0.3, -0.03, -0.56);
/** Medio lado del farol y alturas (el origen del farol es el centro de la anilla). */
const L = 0.052;
const Y_TAPA = -0.095;
const Y_BASE = -0.275;
const Y_LLAMA = -0.175;
const EJE_Y = new Vector3(0, 1, 0);

/** Posición, giro y largo de un cilindro que une dos puntos. */
function tramo(a: [number, number, number], b: [number, number, number]) {
  const va = new Vector3(...a);
  const vb = new Vector3(...b);
  const dir = vb.clone().sub(va);
  const largo = dir.length();
  return { position: va.add(vb).multiplyScalar(0.5), quaternion: new Quaternion().setFromUnitVectors(EJE_Y, dir.normalize()), largo };
}

/**
 * La mano del visitante sosteniendo un farol de bronce con una vela dentro.
 * Sigue a la cámara con un ligero retraso, el farol se balancea al andar y
 * alumbra lo que tiene cerca. En calidad alta, su luz proyecta sombras.
 * Se guarda o se saca con la tecla F.
 */
export function Mano() {
  const camera = useThree((s) => s.camera);
  const vista = useEstado((s) => s.vista);
  const enMano = useEstado((s) => s.velaEnMano);
  const grupo = useRef<Group>(null);
  const farol = useRef<Group>(null);
  const luz = useRef<PointLight>(null);
  const llama = useRef<Mesh>(null);
  const anterior = useRef(new Vector3());
  const paso = useRef(0);
  const vaiven = useRef(0);
  const destino = useMemo(() => new Vector3(), []);
  const mat = useMemo(
    () => ({
      // La luz está a centímetros: con colores normales todo saldría quemado. Por eso
      // estos materiales reflejan muy poco y llevan su propio tono (emissive).
      piel: new MeshLambertMaterial({ color: '#150e0a', emissive: '#4a3022' }),
      manga: new MeshLambertMaterial({ color: '#0c0906', emissive: '#1f180e' }),
      ribete: new MeshLambertMaterial({ color: '#120d05', emissive: '#3a2c10' }),
      bronce: new MeshLambertMaterial({ color: '#0e0a04', emissive: '#3d2b0e' }),
      hierro: new MeshLambertMaterial({ color: '#070504', emissive: '#150f09' }),
      cera: new MeshLambertMaterial({ color: '#0f0d08', emissive: '#a88a52' }),
      vidrio: new MeshBasicMaterial({ color: '#ffb45a', transparent: true, opacity: 0.1, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false }),
      llama: new MeshBasicMaterial({ color: new Color('#ffd08a').multiplyScalar(ALTA ? 2.2 : 1), toneMapped: false }),
      halo: halo(),
    }),
    [],
  );
  const brazo = useMemo(() => ({ antebrazo: tramo([0.44, -0.36, 0.34], [0.07, 0.0, 0.05]), muneca: tramo([0.085, -0.014, 0.062], [0.02, 0.04, 0.015]) }), []);
  const visible = vista === 'paseo' && enMano;

  useFrame(({ clock }, dt) => {
    const g = grupo.current;
    if (!g || !visible) return;
    const t = clock.elapsedTime;
    // El balanceo avanza con la distancia recorrida, no con el tiempo.
    const andado = Math.hypot(camera.position.x - anterior.current.x, camera.position.z - anterior.current.z);
    anterior.current.copy(camera.position);
    if (andado < 1) paso.current += andado * 2.2;
    const moviendo = andado > 0.002 && andado < 1;
    vaiven.current += ((moviendo ? 1 : 0) - vaiven.current) * (1 - Math.exp(-dt * 3));
    destino.set(REPOSO.x + Math.sin(paso.current) * 0.01, REPOSO.y + Math.abs(Math.cos(paso.current)) * 0.012 + Math.sin(t * 1.3) * 0.003, REPOSO.z);
    destino.applyQuaternion(camera.quaternion).add(camera.position);
    // Sigue a la cámara con un pelín de retraso, para que no parezca pegada a la pantalla.
    if (g.position.distanceTo(destino) > 1.5) g.position.copy(destino);
    else g.position.lerp(destino, 1 - Math.exp(-dt * 28));
    g.quaternion.slerp(camera.quaternion, 1 - Math.exp(-dt * 16));
    // El farol cuelga de la anilla y se mece como un péndulo.
    if (farol.current) {
      const a = vaiven.current;
      farol.current.rotation.z = Math.sin(paso.current) * 0.09 * a + Math.sin(t * 0.9) * 0.012;
      farol.current.rotation.x = Math.cos(paso.current * 2) * 0.05 * a + Math.sin(t * 0.7) * 0.01;
    }
    const p = 0.88 + 0.08 * Math.sin(t * 9.1) + 0.05 * Math.sin(t * 23.3) + 0.04 * Math.sin(t * 3.7);
    if (luz.current) luz.current.intensity = 13 * p;
    if (llama.current) llama.current.scale.set(0.01 * (1.12 - (p - 0.88)), 0.026 * p, 0.01);
  });

  if (!visible) return null;
  const esquinas: [number, number][] = [
    [L, L],
    [L, -L],
    [-L, L],
    [-L, -L],
  ];
  return (
    <group ref={grupo}>
      {/* Brazo: manga de lino con ribete, muñeca y puño cerrado sobre la anilla. */}
      <mesh material={mat.manga} position={brazo.antebrazo.position} quaternion={brazo.antebrazo.quaternion}>
        <cylinderGeometry args={[0.04, 0.06, brazo.antebrazo.largo, 14]} />
      </mesh>
      <group position={[0.088, -0.017, 0.064]} quaternion={brazo.antebrazo.quaternion}>
        <mesh material={mat.ribete} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.041, 0.006, 6, 18]} />
        </mesh>
      </group>
      <mesh material={mat.piel} position={brazo.muneca.position} quaternion={brazo.muneca.quaternion}>
        <cylinderGeometry args={[0.024, 0.029, brazo.muneca.largo, 12]} />
      </mesh>
      {/* Dorso y palma */}
      <mesh material={mat.piel} position={[0.004, 0.05, 0.008]} scale={[0.043, 0.022, 0.034]}>
        <sphereGeometry args={[1, 16, 10]} />
      </mesh>
      <mesh material={mat.piel} position={[0.004, 0.034, 0.016]} scale={[0.04, 0.024, 0.022]}>
        <sphereGeometry args={[1, 14, 10]} />
      </mesh>
      {/* Cuatro dedos enroscados alrededor de la anilla, con nudillos */}
      {[0, 1, 2, 3].map((i) => {
        const x = -0.026 + i * 0.0195;
        const r = 0.0165 - Math.abs(i - 1.3) * 0.0012;
        return (
          <group key={i} position={[x, 0.034, -0.002]} rotation={[0, Math.PI / 2, 0]}>
            <mesh material={mat.piel} rotation={[0, 0, -0.5]}>
              <torusGeometry args={[r, 0.0088, 8, 14, Math.PI * 1.45]} />
            </mesh>
            <mesh material={mat.piel} position={[r * 0.72, r * 0.72, 0]} scale={[0.0105, 0.0105, 0.0095]}>
              <sphereGeometry args={[1, 8, 6]} />
            </mesh>
          </group>
        );
      })}
      {/* Pulgar, en dos falanges, cerrando por delante */}
      <mesh material={mat.piel} position={[-0.037, 0.04, 0.012]} rotation={[0.9, 0, 0.25]}>
        <capsuleGeometry args={[0.0105, 0.022, 4, 8]} />
      </mesh>
      <mesh material={mat.piel} position={[-0.036, 0.027, -0.006]} rotation={[1.5, 0, 0.1]}>
        <capsuleGeometry args={[0.0095, 0.016, 4, 8]} />
      </mesh>

      {/* Farol: cuelga del puño (el pivote es lo alto de la anilla). */}
      <group ref={farol} position={[0, 0.03, 0]}>
        <group position={[0, -0.03, 0]}>
          <mesh material={mat.hierro}>
            <torusGeometry args={[0.03, 0.0042, 8, 28]} />
          </mesh>
          {/* Argolla, remate y chimenea con respiraderos */}
          <mesh material={mat.bronce} position={[0, -0.034, 0]} scale={[0.011, 0.008, 0.011]}>
            <sphereGeometry args={[1, 10, 8]} />
          </mesh>
          <mesh material={mat.bronce} position={[0, -0.047, 0]}>
            <cylinderGeometry args={[0.014, 0.026, 0.018, 8]} />
          </mesh>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <mesh key={i} material={mat.hierro} position={[Math.cos((i * Math.PI) / 4) * 0.021, -0.047, Math.sin((i * Math.PI) / 4) * 0.021]} scale={[0.003, 0.006, 0.003]}>
              <sphereGeometry args={[1, 6, 4]} />
            </mesh>
          ))}
          {/* Tejadillo a cuatro aguas y cornisa */}
          <mesh material={mat.bronce} position={[0, -0.074, 0]} rotation={[0, Math.PI / 4, 0]}>
            <cylinderGeometry args={[0.022, 0.088, 0.038, 4]} />
          </mesh>
          <mesh material={mat.bronce} position={[0, Y_TAPA, 0]}>
            <boxGeometry args={[0.128, 0.007, 0.128]} />
          </mesh>
          <mesh material={mat.hierro} position={[0, Y_TAPA - 0.006, 0]}>
            <boxGeometry args={[0.114, 0.006, 0.114]} />
          </mesh>
          {/* Montantes con remaches */}
          {esquinas.map(([x, z]) => (
            <group key={`${x}${z}`} position={[x, 0, z]}>
              <mesh material={mat.bronce} position={[0, (Y_TAPA + Y_BASE) / 2, 0]}>
                <boxGeometry args={[0.009, Y_TAPA - Y_BASE, 0.009]} />
              </mesh>
              {[Y_TAPA - 0.016, Y_BASE + 0.016].map((y) => (
                <mesh key={y} material={mat.hierro} position={[Math.sign(x) * 0.004, y, Math.sign(z) * 0.004]} scale={0.0042}>
                  <sphereGeometry args={[1, 6, 5]} />
                </mesh>
              ))}
              <mesh material={mat.bronce} position={[0, Y_BASE - 0.02, 0]} scale={[0.008, 0.007, 0.008]}>
                <sphereGeometry args={[1, 8, 6]} />
              </mesh>
            </group>
          ))}
          {/* Cuatro caras: vidrio ámbar con cruceta y travesaños */}
          {[0, 1, 2, 3].map((i) => (
            <group key={i} rotation={[0, (i * Math.PI) / 2, 0]}>
              <mesh material={mat.vidrio} position={[0, (Y_TAPA + Y_BASE) / 2, L]}>
                <planeGeometry args={[L * 2, Y_TAPA - Y_BASE]} />
              </mesh>
              <mesh material={mat.hierro} position={[0, (Y_TAPA + Y_BASE) / 2, L]}>
                <boxGeometry args={[0.0035, Y_TAPA - Y_BASE, 0.0035]} />
              </mesh>
              {[Y_TAPA - 0.012, (Y_TAPA + Y_BASE) / 2 + 0.02, Y_BASE + 0.012].map((y) => (
                <mesh key={y} material={y === (Y_TAPA + Y_BASE) / 2 + 0.02 ? mat.hierro : mat.bronce} position={[0, y, L]}>
                  <boxGeometry args={[L * 2, y === (Y_TAPA + Y_BASE) / 2 + 0.02 ? 0.0035 : 0.008, 0.0045]} />
                </mesh>
              ))}
            </group>
          ))}
          {/* Bisagras y pestillo de la portezuela */}
          {[Y_TAPA - 0.04, Y_BASE + 0.04].map((y) => (
            <mesh key={y} material={mat.hierro} position={[L + 0.004, y, L - 0.004]}>
              <cylinderGeometry args={[0.004, 0.004, 0.018, 6]} />
            </mesh>
          ))}
          <mesh material={mat.hierro} position={[-L + 0.008, (Y_TAPA + Y_BASE) / 2, L + 0.004]}>
            <boxGeometry args={[0.012, 0.006, 0.004]} />
          </mesh>
          {/* Base con zócalo */}
          <mesh material={mat.bronce} position={[0, Y_BASE, 0]}>
            <boxGeometry args={[0.128, 0.01, 0.128]} />
          </mesh>
          <mesh material={mat.hierro} position={[0, Y_BASE - 0.009, 0]}>
            <boxGeometry args={[0.108, 0.008, 0.108]} />
          </mesh>
          {/* Dentro: platillo, vela con cera derretida y llama */}
          <mesh material={mat.bronce} position={[0, Y_BASE + 0.009, 0]}>
            <cylinderGeometry args={[0.026, 0.02, 0.008, 12]} />
          </mesh>
          <mesh material={mat.cera} position={[0, Y_BASE + 0.045, 0]}>
            <cylinderGeometry args={[0.012, 0.0135, 0.066, 10]} />
          </mesh>
          <mesh material={mat.cera} position={[0.009, Y_BASE + 0.062, 0.006]} scale={[0.005, 0.014, 0.005]}>
            <sphereGeometry args={[1, 6, 5]} />
          </mesh>
          <mesh material={mat.hierro} position={[0, Y_BASE + 0.082, 0]}>
            <cylinderGeometry args={[0.001, 0.001, 0.008, 4]} />
          </mesh>
          <mesh ref={llama} material={mat.llama} position={[0, Y_LLAMA + 0.012, 0]} scale={[0.01, 0.026, 0.01]}>
            <sphereGeometry args={[1, 10, 8]} />
          </mesh>
          <sprite position={[0, Y_LLAMA + 0.01, 0]} scale={[0.26, 0.26, 0.26]}>
            <spriteMaterial map={mat.halo} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} opacity={0.75} />
          </sprite>
        </group>
      </group>
      {/* La luz va fija respecto a la mano (no se mece) para que las sombras no bailen de más. */}
      <pointLight
        ref={luz}
        position={[-0.02, Y_LLAMA + 0.02, -0.02]}
        intensity={13}
        distance={11}
        decay={1.7}
        color="#ffc78a"
        castShadow={ALTA}
        shadow-mapSize={[512, 512]}
        shadow-bias={-0.006}
        shadow-normalBias={0.03}
        shadow-camera-near={0.25}
        shadow-camera-far={11}
      />
    </group>
  );
}
