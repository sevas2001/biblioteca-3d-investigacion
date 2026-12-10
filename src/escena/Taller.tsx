import { useGLTF } from '@react-three/drei';
import { useMemo } from 'react';
import { type Material as MaterialThree, type Mesh, type Object3D, RepeatWrapping } from 'three';
import { ALTA } from '../calidad';
import { BRONCE, materialesEdificio } from './Edificio';
import { mate } from './materiales';
import { MEDALLON, type PiezaTaller, taller } from './planos';
import { marmol, medallon, papiro } from './texturas';

const MODELOS: PiezaTaller[] = ['armario_rollos', 'esfera_armilar', 'atril', 'escalera', 'capitel'];
const ruta = (m: PiezaTaller) => `/modelos/taller/${m}.glb`;

/**
 * Los modelos de Blender traen el material solo por su NOMBRE; aquí se viste
 * cada uno con los materiales de la biblioteca (las UV ya vienen en metros).
 */
function crearMateriales(): Record<string, MaterialThree> {
  const edificio = materialesEdificio();
  const hoja = papiro();
  hoja.wrapS = hoja.wrapT = RepeatWrapping;
  hoja.repeat.set(3, 3);
  const piedra = marmol().map;
  piedra.repeat.set(0.5, 0.5);
  return {
    madera: edificio.madera,
    maderaOscura: edificio.maderaOscura,
    marmol: edificio.peldano,
    bronce: mate({ color: '#8a6426', emissive: '#2a1a05' }, BRONCE),
    papiro: mate({ map: hoja, color: '#f0e2c0' }, { rugosidad: 0.95 }),
    tinta: mate({ color: '#3a120c' }, { rugosidad: 0.7 }),
    palma: mate({ map: piedra, color: '#e6d8bd' }, { rugosidad: 0.5 }),
  };
}

function preparar(escena: Object3D, materiales: Record<string, MaterialThree>, sombra: boolean) {
  escena.traverse((o) => {
    const malla = o as Mesh;
    if (!malla.isMesh) return;
    // El nombre original se guarda: si esto se ejecuta dos veces, el material ya está cambiado.
    const nombre: string = (malla.userData.material ??= (malla.material as MaterialThree).name);
    malla.material = materiales[nombre] ?? materiales.madera;
    malla.castShadow = ALTA && sombra;
    malla.receiveShadow = ALTA;
  });
  return escena;
}

/** Piezas modeladas en Blender y el medallón de mármol del suelo. */
export function Taller() {
  const cargados = useGLTF(MODELOS.map(ruta));
  const materiales = useMemo(crearMateriales, []);
  const base = useMemo(() => new Map(MODELOS.map((m, i) => [m, preparar(cargados[i].scene, materiales, m !== 'capitel')])), [cargados, materiales]);
  const piezas = useMemo(() => taller().piezas, []);
  const suelo = useMemo(() => mate({ map: medallon(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, { rugosidad: 0.4, reflejo: 0.7 }), []);
  return (
    <>
      {piezas.map((p, i) => (
        <primitive key={i} object={base.get(p.modelo)!.clone()} position={p.pos} rotation={[0, p.rotY, 0]} scale={p.escala ?? 1} />
      ))}
      <mesh material={suelo} position={[MEDALLON.x, 0.012, MEDALLON.z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={ALTA}>
        <circleGeometry args={[MEDALLON.radio, 64]} />
      </mesh>
    </>
  );
}

MODELOS.forEach((m) => useGLTF.preload(ruta(m)));
