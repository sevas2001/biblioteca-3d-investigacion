import { useFrame, useThree } from '@react-three/fiber';
import { characterStatus } from 'bvhecctrl';
import { useEffect, useMemo, useRef } from 'react';
import { Vector3 } from 'three';
import { useEstado } from '../estado';
import { ambiente, libroAbrir, libroCerrar, libroDejar, pagina, paso, type Superficie, toque } from '../sonido/sonido';
import { iluminacion, MEDIDAS } from './planos';

const OJOS_SOBRE_SUELO = 1.6;

/** Qué se pisa según dónde están los pies. */
function superficieEn(x: number, yPies: number): Superficie {
  if (x > MEDIDAS.cine.x0) return 'piedra';
  if (yPies > 3.6) return 'madera';
  if (yPies > 0.25) return 'marmol';
  return 'piedra';
}

/** Pasos, velas y sonidos de los libros. No dibuja nada. */
export function Sonidos() {
  const camera = useThree((s) => s.camera);
  const anterior = useRef(new Vector3());
  const recorrido = useRef(0);
  const enSuelo = useRef(true);
  const llamas = useMemo(() => iluminacion().luces.map((l) => new Vector3(...l.pos)), []);

  useFrame(() => {
    const s = useEstado.getState();
    const paseando = s.vista === 'paseo';
    const p = camera.position;
    const d = Math.hypot(p.x - anterior.current.x, p.z - anterior.current.z);
    anterior.current.copy(p);
    const pies = p.y - OJOS_SOBRE_SUELO;
    const suelo = characterStatus.isOnGround;
    if (paseando) {
      if (suelo && !enSuelo.current) paso(superficieEn(p.x, pies), 1.6);
      // Un salto de más de un metro en un fotograma es un teletransporte, no un paso.
      if (suelo && d < 1) {
        recorrido.current += d;
        const corriendo = d > 0.075;
        if (recorrido.current > (corriendo ? 1.15 : 0.78)) {
          recorrido.current = 0;
          paso(superficieEn(p.x, pies), corriendo ? 1.3 : 1);
        }
      }
    }
    enSuelo.current = suelo;
    let cerca = Infinity;
    for (const l of llamas) cerca = Math.min(cerca, l.distanceTo(p));
    // La vela que se lleva en la mano también crepita.
    const cercania = Math.max(s.velaEnMano ? 0.45 : 0, 1 - cerca / 5);
    ambiente(Math.max(0, Math.min(1, cercania)), paseando);
  });

  // Libros: abrir, cerrar y pasar de uno a otro.
  useEffect(
    () =>
      useEstado.subscribe((s, antes) => {
        if (s.seleccionado !== antes.seleccionado) {
          if (antes.seleccionado === null) libroAbrir();
          else if (s.seleccionado === null) libroCerrar();
          else pagina();
        }
        if (s.cartelera !== antes.cartelera) toque();
        // Coger un libro para cambiarlo de sitio y dejarlo en su balda nueva.
        if (s.llevando !== antes.llevando) {
          if (s.llevando !== null) libroAbrir();
          else if (s.colocacion !== antes.colocacion) libroDejar();
        }
      }),
    [],
  );
  return null;
}
