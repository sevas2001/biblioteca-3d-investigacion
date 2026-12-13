import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { type Group, type Material, type Mesh, MeshBasicMaterial, type MeshStandardMaterial, type Object3D } from 'three';
import { ALTA } from '../calidad';
import { BRONCE } from './Edificio';
import { mate } from './materiales';
import { CAPILLA, MEDIDAS } from './planos';
import { ASCENSOR, estadoRobot } from './ronda';

const RUTA = '/modelos/robot/robot_gato.glb';
/** A esta distancia de alguien se para y el gato lo mira. */
const CERCA = 1.5;
const RADIO_RUEDA = 0.19;

/** Viste el modelo con materiales de la biblioteca, conservando color, brillo y metal de Blender. */
function vestir(escena: Object3D) {
  const hechos = new Map<string, Material>();
  escena.traverse((o) => {
    const malla = o as Mesh;
    if (!malla.isMesh) return;
    const original = malla.material as MeshStandardMaterial;
    const nombre = original.name;
    if (!hechos.has(nombre)) {
      let m: Material;
      if (nombre === 'cristal') m = new MeshBasicMaterial({ color: '#9fc4d0', transparent: true, opacity: 0.07, depthWrite: false });
      else if (nombre === 'luz') m = new MeshBasicMaterial({ color: '#ffd27a' });
      else {
        const metal = original.metalness > 0.5;
        m = mate({ color: original.color }, { rugosidad: original.roughness, metal: original.metalness, reflejo: metal ? 0.9 : 0 });
        // Un metal sin nada que reflejar se queda negro: en calidad baja se pinta de su color.
        if (metal && !ALTA) (m as MeshStandardMaterial).color.multiplyScalar(1.6);
      }
      m.name = nombre;
      hechos.set(nombre, m);
    }
    malla.material = hechos.get(nombre)!;
    malla.castShadow = ALTA && nombre !== 'cristal';
    malla.receiveShadow = ALTA && nombre !== 'cristal';
    if (nombre === 'cristal') malla.renderOrder = 2;
  });
}

const suave = (u: number) => u * u * (3 - 2 * u);

/**
 * El robot bibliotecario y su ascensor. Va solo: la ronda sale de `estadoRobot`.
 * Si alguien se le pone cerca, se para y el gato lo mira.
 */
export function Robot() {
  const { scene } = useGLTF(RUTA);
  const modelo = useMemo(() => {
    vestir(scene);
    return scene;
  }, [scene]);
  const grupo = useRef<Group>(null);
  const plataforma = useRef<Group>(null);
  const reloj = useRef(0);
  const parado = useRef(0);
  const piezas = useMemo(() => {
    const p = (n: string) => modelo.getObjectByName(n) ?? null;
    return {
      cuerpo: p('cuerpo'),
      ruedas: [p('rueda_izq'), p('rueda_der')],
      brazoIzq: p('brazo_izq'),
      brazoDer: p('brazo_der'),
      codoIzq: p('codo_izq'),
      codoDer: p('codo_der'),
      palancas: [p('palanca_izq'), p('palanca_der')],
      cabeza: p('gato_cabeza'),
      cola: p('gato_cola'),
      llave: p('llave'),
    };
  }, [modelo]);
  const laton = useMemo(() => mate({ color: '#8a6426', emissive: '#2a1a05' }, BRONCE), []);
  const madera = useMemo(() => mate({ color: '#4a2a12' }, { rugosidad: 0.6 }), []);

  useEffect(() => {
    // Para las pruebas: saltar a un momento de la ronda y leer dónde está.
    Object.assign(window, {
      __robot: {
        ir: (t: number) => (reloj.current = t),
        tiempo: () => reloj.current,
        estado: () => estadoRobot(reloj.current),
        piezas: () => Object.fromEntries(Object.entries(piezas).map(([k, v]) => [k, Array.isArray(v) ? v.every(Boolean) : !!v])),
      },
    });
  }, [piezas]);

  useFrame(({ camera, clock }, dt) => {
    const g = grupo.current;
    if (!g) return;
    const antes = estadoRobot(reloj.current);
    // ¿Hay alguien delante, en su misma planta?
    const cerca = Math.hypot(camera.position.x - antes.x, camera.position.z - antes.z) < CERCA && Math.abs(camera.position.y - 1.55 - antes.y) < 1.5;
    parado.current += ((cerca ? 1 : 0) - parado.current) * Math.min(1, dt * 5);
    if (!cerca || antes.tramo.tipo === 'ascensor') reloj.current += Math.min(dt, 0.1);
    const e = estadoRobot(reloj.current);
    const ahora = clock.elapsedTime;
    const andando = e.tramo.tipo === 'andar' && !cerca;
    g.position.set(e.x, e.y + (andando ? Math.sin(ahora * 9) * 0.004 : 0), e.z);
    g.rotation.y = e.rumbo;
    if (plataforma.current) plataforma.current.position.y = e.ascensor;

    const giro = e.recorrido / RADIO_RUEDA;
    for (const r of piezas.ruedas) if (r) r.rotation.x = giro;
    if (piezas.llave) piezas.llave.rotation.z = ahora * 1.2;

    // El gato: palancas adelante y atrás (al revés una de otra al girar), cola y cabeza.
    const girando = e.tramo.tipo === 'girar';
    const empuje = andando || girando ? Math.sin(ahora * 3.2) * 0.22 : Math.sin(ahora * 1.1) * 0.05;
    piezas.palancas.forEach((p, i) => p && (p.rotation.x = (girando && i === 1 ? -empuje : empuje) + (andando ? 0.12 : 0)));
    if (piezas.cola) piezas.cola.rotation.y = Math.sin(ahora * 1.7) * 0.18;
    if (piezas.cabeza) {
      // Mira a quien tiene cerca; si no, a lo que está haciendo.
      const aQuien = Math.atan2(camera.position.x - e.x, camera.position.z - e.z) - e.rumbo;
      const hacia = Math.atan2(Math.sin(aQuien), Math.cos(aQuien));
      const objetivo = parado.current > 0.5 ? Math.max(-1.3, Math.min(1.3, hacia)) : Math.sin(ahora * 0.6) * 0.25;
      piezas.cabeza.rotation.y += (objetivo - piezas.cabeza.rotation.y) * Math.min(1, dt * 4);
      piezas.cabeza.rotation.x = e.tramo.tipo === 'tarea' ? -0.12 : 0;
    }

    // Tareas: el brazo sube al empezar y baja al acabar.
    const enTarea = e.tramo.tipo === 'tarea' ? e.tramo.tarea : undefined;
    const fase = enTarea ? suave(Math.min(1, e.avance * 5)) * suave(Math.min(1, (1 - e.avance) * 5)) : 0;
    const plumero = enTarea === 'plumero' ? fase : 0;
    const colocar = enTarea === 'colocar' ? fase : 0;
    if (piezas.brazoDer) piezas.brazoDer.rotation.x = -plumero * 0.5 + (andando ? Math.sin(ahora * 3.2) * 0.04 : 0);
    if (piezas.codoDer) {
      piezas.codoDer.rotation.x = -plumero * 0.35 + plumero * Math.sin(ahora * 7) * 0.2;
      piezas.codoDer.rotation.z = plumero * Math.sin(ahora * 5.3) * 0.25;
    }
    if (piezas.brazoIzq) piezas.brazoIzq.rotation.x = -colocar * (0.55 + Math.sin(e.avance * Math.PI * 2) * 0.15);
    if (piezas.codoIzq) piezas.codoIzq.rotation.x = -colocar * 0.35;

    // Reverencia: en la capilla ante el altar, y al cruzar su puerta.
    const enPuerta = Math.max(0, 1 - Math.abs(e.x - (-MEDIDAS.anchoX / 2 - 0.15)) / 1.4) * (e.y < 0.1 && e.z > CAPILLA.puerta.z0 && e.z < CAPILLA.puerta.z1 ? 1 : 0);
    const inclina = Math.max(enTarea === 'reverencia' ? fase : 0, suave(enPuerta) * 0.6);
    if (piezas.cuerpo) piezas.cuerpo.rotation.x = inclina * 0.3;
  });

  const a = ASCENSOR;
  return (
    <>
      <group ref={grupo}>
        <primitive object={modelo} />
      </group>
      {/* Plataforma del ascensor: sube y baja con el robot. */}
      <group ref={plataforma} position={[a.x, 0, a.z]}>
        <mesh material={madera} position={[0, 0.03, 0]} receiveShadow={ALTA} castShadow={ALTA}>
          <cylinderGeometry args={[a.radio, a.radio, 0.06, 40]} />
        </mesh>
        <mesh material={laton} position={[0, 0.03, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[a.radio, 0.03, 10, 48]} />
        </mesh>
        {[-1, 1].map((lado) => (
          <mesh key={lado} material={laton} position={[lado * (a.radio + 0.1), 0.06, -0.5]}>
            <boxGeometry args={[0.16, 0.12, 0.16]} />
          </mesh>
        ))}
      </group>
    </>
  );
}

useGLTF.preload(RUTA);
