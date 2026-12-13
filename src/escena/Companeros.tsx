import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, type Group, MeshBasicMaterial, SRGBColorSpace, Vector3 } from 'three';
import { type Companero, enviarPosicion, posiciones, useSala } from '../red/sala';
import { mate } from './materiales';

/** De los ojos al suelo, al andar. */
const ALTURA = 1.55;

/** Un tono propio para cada persona, sacado de su identificador. */
const tono = (id: string) => (parseInt(id.slice(0, 4), 16) % 360) / 360;

function Figura({ companero }: { companero: Companero }) {
  const grupo = useRef<Group>(null);
  const tunica = useMemo(() => {
    const m = mate({ color: '#ffffff' }, { rugosidad: 0.8, reflejo: 0.05 });
    m.color.setHSL(tono(companero.id), 0.4, 0.2);
    return m;
  }, [companero.id]);
  const piel = useMemo(() => mate({ color: '#b98b6b' }, { rugosidad: 0.7, reflejo: 0.05 }), []);
  const luz = useMemo(() => new MeshBasicMaterial({ color: '#ffd9a0' }), []);
  const rotulo = useMemo(() => {
    const lienzo = Object.assign(document.createElement('canvas'), { width: 512, height: 96 });
    const g = lienzo.getContext('2d')!;
    g.font = 'bold 52px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 8;
    g.strokeStyle = '#120c08';
    g.strokeText(companero.nombre, 256, 50, 500);
    g.fillStyle = companero.invitado ? '#f1e3bf' : '#f0b34a';
    g.fillText(companero.nombre, 256, 50, 500);
    const t = new CanvasTexture(lienzo);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [companero.nombre, companero.invitado]);
  useEffect(() => () => rotulo.dispose(), [rotulo]);

  const primera = useRef(true);
  useFrame((_, dt) => {
    const g = grupo.current;
    const p = posiciones.get(companero.id);
    if (!g || !p) return;
    // Se acerca suavemente a la última posición recibida (llegan unas diez por segundo).
    const k = primera.current ? 1 : 1 - Math.exp(-dt * 12);
    primera.current = false;
    g.position.x += (p[0] - g.position.x) * k;
    g.position.y += (p[1] - g.position.y) * k;
    g.position.z += (p[2] - g.position.z) * k;
    let giro = p[3] - g.rotation.y;
    giro = Math.atan2(Math.sin(giro), Math.cos(giro));
    g.rotation.y += giro * k;
  });

  // El origen del grupo son los ojos; la figura cuelga hacia abajo y mira hacia -Z.
  return (
    <group ref={grupo}>
      <mesh material={tunica} position={[0, -ALTURA / 2 - 0.12, 0]} castShadow>
        <cylinderGeometry args={[0.17, 0.32, ALTURA - 0.24, 14]} />
      </mesh>
      <mesh material={piel} position={[0, -0.02, 0]} castShadow>
        <sphereGeometry args={[0.15, 16, 12]} />
      </mesh>
      {/* Capucha: deja la cara al descubierto por delante. */}
      <mesh material={tunica} position={[0, 0, 0.03]} rotation={[-0.25, 0, 0]}>
        <sphereGeometry args={[0.185, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
      </mesh>
      {/* Brazo con un farol, para que se vea hacia dónde mira. */}
      <mesh material={tunica} position={[0.24, -0.55, -0.16]} rotation={[0.9, 0, 0]}>
        <cylinderGeometry args={[0.055, 0.065, 0.5, 8]} />
      </mesh>
      <mesh material={luz} position={[0.24, -0.72, -0.4]}>
        <sphereGeometry args={[0.06, 10, 8]} />
      </mesh>
      <sprite position={[0, 0.42, 0]} scale={[1.1, 0.21, 1]}>
        <spriteMaterial map={rotulo} depthWrite={false} transparent />
      </sprite>
    </group>
  );
}

/** Las demás personas que están en la biblioteca, y el aviso al servidor de dónde estoy yo. */
export function Companeros() {
  const otros = useSala((s) => s.otros);
  const reloj = useRef(0);
  const mira = useRef(new Vector3());
  useFrame(({ camera }, dt) => {
    reloj.current += dt;
    if (reloj.current < 0.1) return;
    reloj.current = 0;
    camera.getWorldDirection(mira.current);
    enviarPosicion([camera.position.x, camera.position.y, camera.position.z], Math.atan2(-mira.current.x, -mira.current.z));
  });
  return (
    <>
      {otros.map((c) => (
        <Figura key={c.id} companero={c} />
      ))}
    </>
  );
}
