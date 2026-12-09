import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { useEstado } from '../estado';
import { aMundo, MEDIDAS } from './planos';

const ANCHO = 1.7;
const ALTO = 0.3;

/** Textura con el texto del rótulo, dibujada en un canvas (sin fuentes externas). */
function texturaTexto(texto: string, subtexto: string): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * ALTO) / ANCHO);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2a1d12';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
  ctx.fillStyle = '#f3e6c4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let tam = 44;
  ctx.font = `600 ${tam}px Georgia, serif`;
  while (ctx.measureText(texto).width > c.width - 40 && tam > 18) ctx.font = `600 ${--tam}px Georgia, serif`;
  ctx.fillText(texto, c.width / 2, c.height * 0.42);
  ctx.font = '22px Georgia, serif';
  ctx.fillStyle = '#c9a86a';
  ctx.fillText(subtexto, c.width / 2, c.height * 0.8);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Un rótulo encima de la primera estantería de cada grupo. */
export function Rotulos() {
  const distribucion = useEstado((s) => s.distribucion);
  const huecos = useEstado((s) => s.huecos);
  const rotulos = useMemo(() => {
    if (!distribucion) return [];
    return distribucion.grupos
      .filter((g) => g.primerHueco >= 0)
      .map((g) => {
        const h = huecos[g.primerHueco];
        const e = MEDIDAS.estanteria;
        const pos = aMundo(h, 0, e.alto + ALTO / 2 + 0.05, e.fondo / 2 - 0.02);
        const n = g.indices.length;
        return { clave: g.clave, pos, rotY: h.rotY, tex: texturaTexto(g.titulo, `${n} archivo${n === 1 ? '' : 's'}`) };
      });
  }, [distribucion, huecos]);

  useEffect(() => () => rotulos.forEach((r) => r.tex.dispose()), [rotulos]);

  return (
    <>
      {rotulos.map((r) => (
        <mesh key={r.clave} position={r.pos} rotation={[0, r.rotY, 0]}>
          <planeGeometry args={[ANCHO, ALTO]} />
          <meshBasicMaterial map={r.tex} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}
