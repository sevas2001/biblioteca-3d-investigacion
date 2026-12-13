import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { type Mesh, type PointLight, SRGBColorSpace, VideoTexture } from 'three';
import { detener, obtenerVideo } from '../cine/video';
import { useEstado } from '../estado';
import { MEDIDAS, PANTALLA } from './planos';
import { pantallaEnEspera } from './texturas';

const CINE = MEDIDAS.cine;

/**
 * Pantalla de la sala de cine. El vídeo es un <video> oculto (cine/video.ts) y
 * aquí se pinta con una VideoTexture, encajado en la pantalla sin deformarse.
 */
export function Cine() {
  const camera = useThree((s) => s.camera);
  const estado = useEstado((s) => s.cine.estado);
  const proporcion = useEstado((s) => s.cine.proporcion);
  const catalogo = useEstado((s) => s.catalogo);
  const fondo = useRef<Mesh>(null);
  const luz = useRef<PointLight>(null);
  const video = useMemo(obtenerVideo, []);
  const textura = useMemo(() => {
    const t = new VideoTexture(video);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [video]);
  const espera = useMemo(pantallaEnEspera, []);
  const proyectando = estado === 'reproduciendo' || estado === 'pausa' || estado === 'cargando' || estado === 'terminado';

  // La retícula necesita saber dónde está la pantalla.
  useEffect(() => {
    useEstado.setState({ pantalla: fondo.current });
    return () => useEstado.setState({ pantalla: null });
  }, []);

  // Si al cambiar el catálogo la película en pantalla ya no está (estado.ts la busca por su id), se apaga el proyector.
  useEffect(() => {
    const c = useEstado.getState().cine;
    if (c.indice === null && !c.jellyfin && video.getAttribute('src')) detener();
  }, [catalogo, video]);
  useEffect(() => () => textura.dispose(), [textura]);

  // El vídeo se encaja en la pantalla 16:9 con franjas negras si hace falta.
  const pantalla16a9 = PANTALLA.ancho / PANTALLA.alto;
  const ancho = proporcion >= pantalla16a9 ? PANTALLA.ancho : PANTALLA.alto * proporcion;
  const alto = proporcion >= pantalla16a9 ? PANTALLA.ancho / proporcion : PANTALLA.alto;

  useFrame(({ clock }) => {
    // El sonido se oye pleno dentro de la sala y se apaga al alejarse del arco.
    const s = useEstado.getState().cine;
    const p = camera.position;
    const dentro = p.x > CINE.x0 - 0.3 && p.z > CINE.z0 && p.z < CINE.z1;
    let factor = 1;
    if (!dentro) {
      const d = Math.hypot(p.x - CINE.x0, p.z - (CINE.puerta.z0 + CINE.puerta.z1) / 2, (p.y - 1.6) * 0.5);
      factor = Math.max(0.06, 0.55 * (1 - d / 16));
    }
    const volumen = Math.max(0, Math.min(1, s.volumen * factor));
    if (Math.abs(video.volume - volumen) > 0.01) video.volume = volumen;
    // La pantalla ilumina la sala cuando hay imagen.
    if (luz.current) {
      const objetivo = s.estado === 'reproduciendo' ? 34 + Math.sin(clock.elapsedTime * 2.1) * 4 : s.estado === 'vacio' ? 5 : 12;
      luz.current.intensity += (objetivo - luz.current.intensity) * 0.08;
    }
  });

  return (
    <group position={PANTALLA.posicion} rotation={[0, PANTALLA.rotY, 0]}>
      <mesh ref={fondo}>
        <planeGeometry args={[PANTALLA.ancho, PANTALLA.alto]} />
        {proyectando ? <meshBasicMaterial color="#000000" /> : <meshBasicMaterial map={espera} toneMapped={false} />}
      </mesh>
      {proyectando && (
        <mesh position={[0, 0, 0.01]}>
          <planeGeometry args={[ancho, alto]} />
          <meshBasicMaterial map={textura} toneMapped={false} />
        </mesh>
      )}
      <pointLight ref={luz} position={[0, 0, 3.2]} intensity={5} distance={16} decay={1.5} color="#c9d4ff" />
    </group>
  );
}
