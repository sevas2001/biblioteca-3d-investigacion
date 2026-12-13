import { KeyboardControls, PointerLockControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import BVHEcctrl, { type BVHEcctrlApi, characterStatus } from 'bvhecctrl';
import { useEffect, useRef } from 'react';
import { Raycaster, Vector2 } from 'three';
import type { PointerLockControls as PointerLockControlsImpl } from 'three-stdlib';
import { alternarPausa, alternarSilencio, saltar } from '../cine/video';
import { useAjedrez } from '../ajedrez/partida';
import { useEstado } from '../estado';
import { alternarSilencioEfectos } from '../sonido/sonido';
import { proyectarNuevo } from '../cine/video';
import { baldaApuntada } from './distribucion';
import { asientos, ATRIL_CINE, SALIDA } from './planos';

const ASIENTOS = asientos();
/** Altura de los ojos sobre el asiento al estar sentado. */
const OJOS_SENTADO = 0.8;
const ALCANCE_ASIENTO = 2.6;
/** Teclas que levantan del asiento: las de andar y saltar. */
const LEVANTAN = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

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
  if (useEstado.getState().vista === 'paseo') useEstado.setState({ vista: 'portada', mirando: null, mirandoPantalla: false, mirandoAsiento: null, mirandoAtril: false, llevando: null, apuntado: null });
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
  const sentado = useEstado((s) => s.sentado);
  const camera = useThree((s) => s.camera);

  // Sentarse: la cápsula se queda quieta en el asiento y la vista se gira hacia donde mira el asiento.
  // Levantarse: se deja de pie junto al asiento.
  const anterior = useRef<number | null>(null);
  useEffect(() => {
    const g = ecctrl.current?.group;
    if (sentado !== null) {
      const a = ASIENTOS[sentado];
      g?.position.set(a.pos[0], a.pos[1] + OJOS_SENTADO - OJOS, a.pos[2]);
      ecctrl.current?.resetLinVel();
      camera.rotation.set(0, Math.atan2(-a.hacia[0], -a.hacia[1]), 0, 'YXZ');
    } else if (anterior.current !== null) {
      g?.position.set(...ASIENTOS[anterior.current].salida);
      ecctrl.current?.resetLinVel();
    }
    anterior.current = sentado;
  }, [sentado, camera]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const s = useEstado.getState();
      if (s.vista === 'paseo' && s.sentado !== null && LEVANTAN.has(e.code)) useEstado.setState({ sentado: null });
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);

  useEffect(() => {
    camera.position.set(SALIDA[0], SALIDA[1] + OJOS, SALIDA[2]);
    camera.rotation.set(0, 0, 0);
  }, [camera]);

  useFrame(() => {
    const g = ecctrl.current?.group;
    if (!g) return;
    const s = useEstado.getState().sentado;
    if (s !== null) {
      const a = ASIENTOS[s];
      g.position.set(a.pos[0], a.pos[1] + OJOS_SENTADO - OJOS, a.pos[2]);
    }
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
        anterior.current = null;
        useEstado.setState({ sentado: null });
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
          paused={vista !== 'paseo' || sentado !== null}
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
      if ((s.mirando !== null || s.mirandoPantalla || s.mirandoAsiento !== null || s.mirandoAtril) && s.vista !== 'paseo') useEstado.setState({ mirando: null, mirandoPantalla: false, mirandoAsiento: null, mirandoAtril: false });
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
      if (apuntado?.hueco !== s.apuntado?.hueco || apuntado?.balda !== s.apuntado?.balda || s.mirando !== null || s.mirandoPantalla || s.mirandoAsiento !== null || s.mirandoAtril) useEstado.setState({ apuntado, mirando: null, mirandoPantalla: false, mirandoAsiento: null, mirandoAtril: false });
      return;
    }
    const golpes = rc.intersectObject(s.mallaLibros, false);
    let mirando: number | null = null;
    if (golpes.length && golpes[0].instanceId !== undefined) {
      const d = golpes[0].distance;
      const tapa = rc.intersectObjects(s.oclusores, false).some((o) => o.distance < d - 0.02);
      if (!tapa) mirando = (s.mallaLibros.userData.indiceDeInstancia as number[])[golpes[0].instanceId];
    }
    // Asientos: el más cercano de los que la retícula roza.
    let mirandoAsiento: number | null = null;
    if (mirando === null) {
      const { origin: o, direction: d } = rc.ray;
      let mejor = ALCANCE_ASIENTO;
      ASIENTOS.forEach((a, i) => {
        if (i === s.sentado) return;
        const [vx, vy, vz] = [a.pos[0] - o.x, a.pos[1] + 0.1 - o.y, a.pos[2] - o.z];
        const t = vx * d.x + vy * d.y + vz * d.z;
        if (t <= 0.3 || t >= mejor) return;
        if (Math.hypot(vx - d.x * t, vy - d.y * t, vz - d.z * t) > 0.34) return;
        mejor = t;
        mirandoAsiento = i;
      });
    }
    // Atril del catálogo de vídeos, a la entrada del cine.
    let mirandoAtril = false;
    if (mirando === null && mirandoAsiento === null) {
      const { origin: o, direction: d } = rc.ray;
      const [vx, vy, vz] = [ATRIL_CINE.libro[0] - o.x, ATRIL_CINE.libro[1] - o.y, ATRIL_CINE.libro[2] - o.z];
      const t = vx * d.x + vy * d.y + vz * d.z;
      mirandoAtril = t > 0.2 && t < 3 && Math.hypot(vx - d.x * t, vy - d.y * t, vz - d.z * t) < 0.38;
    }
    // La pantalla del cine se puede señalar desde lejos (toda la sala).
    let mirandoPantalla = false;
    if (mirando === null && mirandoAsiento === null && !mirandoAtril && s.pantalla) {
      rc.far = ALCANCE_PANTALLA;
      const g = rc.intersectObject(s.pantalla, false);
      if (g.length) mirandoPantalla = !rc.intersectObjects(s.oclusores, false).some((o) => o.distance < g[0].distance - 0.3);
    }
    if (mirando !== s.mirando || mirandoPantalla !== s.mirandoPantalla || mirandoAsiento !== s.mirandoAsiento || mirandoAtril !== s.mirandoAtril) useEstado.setState({ mirando, mirandoPantalla, mirandoAsiento, mirandoAtril });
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
    /** Clic o E paseando. Devuelve si había algo que hacer con lo apuntado. */
    const abrir = (): boolean => {
      const s = useEstado.getState();
      if (s.vista !== 'paseo') return false;
      if (s.llevando !== null) return s.dejar(), true;
      if (s.mirando !== null) {
        const indice = s.mirando;
        useEstado.setState({ vista: 'portada', mirando: null });
        s.abrirFicha(indice, 'paseo');
        document.exitPointerLock?.();
      } else if (s.mirandoPantalla || s.mirandoAtril) {
        useEstado.setState({ vista: 'portada', mirandoPantalla: false, mirandoAtril: false, cartelera: true });
        document.exitPointerLock?.();
      } else if (useAjedrez.getState().pulsar()) {
        // La casilla apuntada del tablero de ajedrez ya ha hecho lo suyo.
      } else if (s.mirandoAsiento !== null) {
        useEstado.setState({ sentado: s.mirandoAsiento, mirandoAsiento: null });
      } else return false;
      return true;
    };
    /** La E hace de tecla de menú, como la del inventario de un juego: lo abre paseando y lo cierra desde dentro. */
    const menu = (e: KeyboardEvent) => {
      const s = useEstado.getState();
      if (s.vista === 'paseo') {
        if (abrir()) return;
        useEstado.setState({ vista: 'portada', mirando: null, mirandoPantalla: false, mirandoAsiento: null, mirandoAtril: false });
        document.exitPointerLock?.();
        return;
      }
      // Dentro de un menú, la E escrita en un campo es una letra.
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t instanceof HTMLElement && t.isContentEditable)) return;
      if (s.seleccionado !== null) s.cerrarFicha();
      useEstado.setState({ cartelera: false, vista: 'portada' });
      s.entrar?.();
    };
    const raton = (e: MouseEvent) => {
      if (e.button === 0 && document.pointerLockElement) abrir();
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.code === 'KeyE') {
        if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) menu(e);
        return;
      }
      // Mando del proyector mientras se pasea.
      if (useEstado.getState().vista !== 'paseo') return;
      if (e.code === 'KeyP') alternarPausa();
      else if (e.code === 'Comma') saltar(-10);
      else if (e.code === 'Period') saltar(10);
      else if (e.code === 'KeyM') alternarSilencio();
      else if (e.code === 'KeyN') alternarSilencioEfectos();
      else if (e.code === 'KeyF') {
        // F: coge el libro apuntado, o deja el que se lleva; sin libro de por medio, guarda o saca la vela.
        const s = useEstado.getState();
        if (e.repeat) return;
        if (s.llevando !== null) s.dejar();
        else if (s.mirando !== null) useEstado.setState({ llevando: s.mirando, apuntado: null, mirando: null });
        else useEstado.setState({ velaEnMano: !s.velaEnMano });
      }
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
