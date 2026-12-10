import { KeyboardControls, PointerLockControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import BVHEcctrl, { type BVHEcctrlApi, characterStatus } from 'bvhecctrl';
import { useEffect, useRef } from 'react';
import { Raycaster, Vector2 } from 'three';
import type { PointerLockControls as PointerLockControlsImpl } from 'three-stdlib';
import { alternarPausa, alternarSilencio, saltar } from '../cine/video';
import { useEstado } from '../estado';
import { alternarSilencioEfectos } from '../sonido/sonido';
import { proyectarNuevo } from '../cine/video';
import { baldaApuntada } from './distribucion';
import { SALIDA } from './planos';

const TECLAS = [
  { name: 'forward', keys: ['ArrowUp', 'KeyW'] },
  { name: 'backward', keys: ['ArrowDown', 'KeyS'] },
  { name: 'leftward', keys: ['ArrowLeft', 'KeyA'] },
  { name: 'rightward', keys: ['ArrowRight', 'KeyD'] },
  { name: 'jump', keys: ['Space'] },
  { name: 'run', keys: ['Shift'] },
];

/** Cápsula: radio 0,3 y tramo recto 0,9 → 1,5 m, más 0,2 de flotación. */
const CAPSULA: [number, number, number, number] = [0.3, 0.9, 4, 8];
/** Altura de los ojos sobre el centro de la cápsula. */
const OJOS = 0.6;
const ALCANCE = 3.5;
const ALCANCE_PANTALLA = 16;

/**
 * Primera persona hecha a mano: BVHEcctrl mueve una cápsula invisible
 * (sin modelo) y la cámara se coloca en sus "ojos". PointerLockControls
 * gira la cámara con el ratón; BVHEcctrl ya mueve según la dirección de la
 * cámara, así que W siempre es "hacia donde miro".
 */
const alBloquear = () => useEstado.setState({ vista: 'paseo', errorPuntero: undefined, seleccionado: null, cartelera: false });
const alDesbloquear = () => {
  // Soltar el ratón con un libro en la mano lo deja donde estaba.
  if (useEstado.getState().vista === 'paseo') useEstado.setState({ vista: 'portada', mirando: null, mirandoPantalla: false, llevando: null, apuntado: null });
};

export function Jugador() {
  const ecctrl = useRef<BVHEcctrlApi>(null);
  const controles = useRef<PointerLockControlsImpl>(null);

  useEffect(() => {
    const error = () =>
      useEstado.setState({ errorPuntero: 'El navegador no dejó capturar el ratón. Espera un segundo y vuelve a pulsar «Entrar».' });
    // Se pide el bloqueo directamente (y no con controls.lock()) para poder capturar la promesa que
    // devuelven los navegadores actuales; los controles se enteran por el evento pointerlockchange.
    useEstado.setState({
      entrar: () => {
        const el = controles.current?.domElement;
        if (!el) return;
        try {
          const p = el.requestPointerLock() as unknown as Promise<void> | undefined;
          p?.catch?.(error);
        } catch {
          error();
        }
      },
    });
    document.addEventListener('pointerlockerror', error);
    return () => document.removeEventListener('pointerlockerror', error);
  }, []);
  const vista = useEstado((s) => s.vista);
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    camera.position.set(SALIDA[0], SALIDA[1] + OJOS, SALIDA[2]);
    camera.rotation.set(0, 0, 0);
  }, [camera]);

  useFrame(() => {
    const g = ecctrl.current?.group;
    if (!g) return;
    camera.position.set(g.position.x, g.position.y + OJOS, g.position.z);
  });

  // Interfaz de depuración para pruebas automáticas (no requiere bloquear el puntero).
  useEffect(() => {
    const api = {
      posicion: () => {
        const p = ecctrl.current?.group?.position;
        return p ? [p.x, p.y, p.z] : null;
      },
      enSuelo: () => characterStatus.isOnGround,
      mover: (input: Parameters<BVHEcctrlApi['setMovement']>[0]) => ecctrl.current?.setMovement(input),
      teletransportar: (x: number, y: number, z: number) => {
        ecctrl.current?.group?.position.set(x, y, z);
        ecctrl.current?.resetLinVel();
      },
      mirar: (yaw: number, pitch = 0) => camera.rotation.set(pitch, yaw, 0, 'YXZ'),
      activar: (si: boolean) => useEstado.setState({ vista: si ? 'paseo' : 'portada', cartelera: false }),
      estado: () => useEstado.getState(),
    };
    Object.assign(window, { __jugador: api });
  }, [camera]);

  return (
    <>
      <KeyboardControls map={TECLAS}>
        <BVHEcctrl
          ref={ecctrl}
          position={SALIDA}
          colliderCapsuleArgs={CAPSULA}
          paused={vista !== 'paseo'}
          delay={0.3}
          maxWalkSpeed={3}
          maxRunSpeed={6}
          jumpVel={4}
        />
      </KeyboardControls>
      {/* selector que no existe: el bloqueo solo se pide desde los botones "Entrar" (useEstado.entrar). */}
      <PointerLockControls ref={controles} selector="#sin-bloqueo-automatico" onLock={alBloquear} onUnlock={alDesbloquear} />
      <Interaccion />
    </>
  );
}

/** Retícula: qué libro hay en el centro de la vista y abrirlo con clic o E. */
function Interaccion() {
  const camera = useThree((s) => s.camera);
  const raycaster = useRef(new Raycaster());
  const centro = useRef(new Vector2(0, 0));

  useFrame(() => {
    const s = useEstado.getState();
    if (s.vista !== 'paseo' || !s.mallaLibros) {
      if ((s.mirando !== null || s.mirandoPantalla) && s.vista !== 'paseo') useEstado.setState({ mirando: null, mirandoPantalla: false });
      return;
    }
    const rc = raycaster.current;
    rc.setFromCamera(centro.current, camera);
    rc.far = ALCANCE;
    // Con un libro en la mano no se abren fichas: la retícula elige la balda donde dejarlo.
    if (s.llevando !== null) {
      const b = baldaApuntada(rc.ray.origin.toArray(), rc.ray.direction.toArray(), s.huecos, ALCANCE);
      // Un suelo o una pared por delante tapan la estantería (medio metro de margen: el propio mueble también es un oclusor).
      const visto = b && !rc.intersectObjects(s.oclusores, false).some((o) => o.distance < b.distancia - 0.5);
      const apuntado = b && visto ? { hueco: b.hueco, balda: b.balda } : null;
      if (apuntado?.hueco !== s.apuntado?.hueco || apuntado?.balda !== s.apuntado?.balda || s.mirando !== null || s.mirandoPantalla) useEstado.setState({ apuntado, mirando: null, mirandoPantalla: false });
      return;
    }
    const golpes = rc.intersectObject(s.mallaLibros, false);
    let mirando: number | null = null;
    if (golpes.length && golpes[0].instanceId !== undefined) {
      const d = golpes[0].distance;
      const tapa = rc.intersectObjects(s.oclusores, false).some((o) => o.distance < d - 0.02);
      if (!tapa) mirando = (s.mallaLibros.userData.indiceDeInstancia as number[])[golpes[0].instanceId];
    }
    // La pantalla del cine se puede señalar desde lejos (toda la sala).
    let mirandoPantalla = false;
    if (mirando === null && s.pantalla) {
      rc.far = ALCANCE_PANTALLA;
      const g = rc.intersectObject(s.pantalla, false);
      if (g.length) mirandoPantalla = !rc.intersectObjects(s.oclusores, false).some((o) => o.distance < g[0].distance - 0.3);
    }
    if (mirando !== s.mirando || mirandoPantalla !== s.mirandoPantalla) useEstado.setState({ mirando, mirandoPantalla });
  });

  useEffect(() => {
    // Depuración: qué atraviesa el rayo de la retícula ahora mismo.
    Object.assign(window, {
      __rayo: () => {
        const s = useEstado.getState();
        const rc = new Raycaster();
        rc.setFromCamera(new Vector2(0, 0), camera);
        rc.far = ALCANCE;
        return {
          libros: s.mallaLibros ? rc.intersectObject(s.mallaLibros, false).map((g) => [g.instanceId, +g.distance.toFixed(3)]) : 'sin malla',
          oclusores: rc.intersectObjects(s.oclusores, false).map((g) => +g.distance.toFixed(3)),
          esfera: s.mallaLibros?.boundingSphere?.radius,
          camara: camera.position.toArray().map((v) => +v.toFixed(2)),
        };
      },
    });
  }, [camera]);

  useEffect(() => {
    const abrir = () => {
      const s = useEstado.getState();
      if (s.vista !== 'paseo') return;
      if (s.llevando !== null) return s.dejar();
      if (s.mirando !== null) {
        const indice = s.mirando;
        useEstado.setState({ vista: 'portada', mirando: null });
        s.abrirFicha(indice, 'paseo');
        document.exitPointerLock?.();
      } else if (s.mirandoPantalla) {
        useEstado.setState({ vista: 'portada', mirandoPantalla: false, cartelera: true });
        document.exitPointerLock?.();
      }
    };
    const raton = (e: MouseEvent) => {
      if (e.button === 0 && document.pointerLockElement) abrir();
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.code === 'KeyE') return abrir();
      // Mando del proyector mientras se pasea.
      if (useEstado.getState().vista !== 'paseo') return;
      if (e.code === 'KeyP') alternarPausa();
      else if (e.code === 'Comma') saltar(-10);
      else if (e.code === 'Period') saltar(10);
      else if (e.code === 'KeyM') alternarSilencio();
      else if (e.code === 'KeyN') alternarSilencioEfectos();
      else if (e.code === 'KeyF') useEstado.setState((s) => ({ velaEnMano: !s.velaEnMano }));
      else if (e.code === 'KeyQ') useEstado.setState({ llevando: null, apuntado: null });
      else if (e.code === 'KeyV' && useEstado.getState().videoNuevo) proyectarNuevo();
    };
    window.addEventListener('mousedown', raton);
    window.addEventListener('keydown', tecla);
    return () => {
      window.removeEventListener('mousedown', raton);
      window.removeEventListener('keydown', tecla);
    };
  }, []);
  return null;
}
