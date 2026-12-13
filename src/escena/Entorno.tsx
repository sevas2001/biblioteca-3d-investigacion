import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { CubeCamera, HalfFloatType, PMREMGenerator, WebGLCubeRenderTarget, type WebGLRenderTarget } from 'three';
import { ALTA } from '../calidad';
import { ponerEntorno } from './materiales';

/** Desde dónde se saca la foto de la sala: el centro de la nave, a media altura. */
const PUNTO: [number, number, number] = [0, 3.2, 1];

/**
 * Reflejos de la sala (solo en calidad alta): saca una foto en 360° del
 * edificio ya iluminado y la da a los materiales pulidos y al bronce para que
 * la reflejen. Se hace dos veces: nada más arrancar y cuando han terminado de
 * llegar las texturas.
 */
export function Entorno() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    if (!ALTA) return;
    const cubo = new WebGLCubeRenderTarget(256, { type: HalfFloatType });
    const camara = new CubeCamera(0.3, 90, cubo);
    camara.position.set(...PUNTO);
    const pmrem = new PMREMGenerator(gl);
    let actual: WebGLRenderTarget | null = null;
    const capturar = () => {
      camara.update(gl, scene);
      const nuevo = pmrem.fromCubemap(cubo.texture);
      ponerEntorno(nuevo.texture);
      actual?.dispose();
      actual = nuevo;
      Object.assign(window, { __entorno: { capturas: ((window as { __entorno?: { capturas: number } }).__entorno?.capturas ?? 0) + 1 } });
    };
    const relojes = [setTimeout(capturar, 1200), setTimeout(capturar, 6000)];
    return () => {
      relojes.forEach(clearTimeout);
      ponerEntorno(null);
      actual?.dispose();
      cubo.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}
