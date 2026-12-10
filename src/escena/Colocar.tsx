import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, Color, type Group, MeshBasicMaterial, Vector3 } from 'three';
import { useEstado } from '../estado';
import { medidasLibro } from './distribucion';
import { colorLibro } from './Libros';
import { mate } from './materiales';
import { aMundo, baseBalda, MEDIDAS } from './planos';

/** Dónde se lleva el libro respecto a los ojos: abajo a la izquierda (el farol va a la derecha). */
const EN_MANO = new Vector3(-0.3, -0.25, -0.58);

/**
 * Cambiar un libro de estante a mano: mientras se lleva uno, se ve en la mano
 * izquierda y la balda a la que apunta la retícula se ilumina.
 */
export function Colocar() {
  const camera = useThree((s) => s.camera);
  const llevando = useEstado((s) => s.llevando);
  const apuntado = useEstado((s) => s.apuntado);
  const huecos = useEstado((s) => s.huecos);
  const catalogo = useEstado((s) => s.catalogo);
  const vista = useEstado((s) => s.vista);
  const libro = useRef<Group>(null);
  const destino = useMemo(() => new Vector3(), []);
  const brillo = useMemo(() => new MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0.22, blending: AdditiveBlending, depthWrite: false, toneMapped: false }), []);
  const el = llevando !== null ? catalogo?.elementos[llevando] : undefined;
  const tapas = useMemo(() => mate({ color: el ? colorLibro(el.extension, el.id) : new Color('#553322'), emissive: '#1a1008' }, { rugosidad: 0.5 }), [el]);
  const hojas = useMemo(() => mate({ color: '#d8c9a3', emissive: '#2a2416' }, { rugosidad: 0.95 }), []);

  useFrame((_, dt) => {
    const g = libro.current;
    if (!g) return;
    destino.copy(EN_MANO).applyQuaternion(camera.quaternion).add(camera.position);
    if (g.position.distanceTo(destino) > 1.5) g.position.copy(destino);
    else g.position.lerp(destino, 1 - Math.exp(-dt * 24));
    g.quaternion.slerp(camera.quaternion, 1 - Math.exp(-dt * 14));
  });

  if (!el || vista !== 'paseo') return null;
  const [grosor, alto, fondo] = medidasLibro(el);
  const e = MEDIDAS.estanteria;
  const h = apuntado ? huecos[apuntado.hueco] : undefined;
  const altoBalda = (e.alto - e.grosor) / e.baldas;
  return (
    <>
      <group ref={libro}>
        {/* Tumbado un poco hacia quien lo lleva, con el lomo a la vista. */}
        <group rotation={[-0.5, 0.5, 0.12]}>
          <mesh material={tapas} scale={[grosor, alto, fondo]}>
            <boxGeometry />
          </mesh>
          <mesh material={hojas} scale={[grosor * 0.7, alto + 0.003, fondo * 0.96]} position={[0, 0.0015, 0]}>
            <boxGeometry />
          </mesh>
        </group>
      </group>
      {h && apuntado && (
        <mesh position={aMundo(h, 0, baseBalda(apuntado.balda) + altoBalda / 2 - e.grosor / 2, e.fondo / 2 + 0.006)} rotation={[0, h.rotY, 0]} material={brillo} renderOrder={6}>
          <planeGeometry args={[e.ancho - 2 * e.lateral, altoBalda - e.grosor]} />
        </mesh>
      )}
    </>
  );
}
