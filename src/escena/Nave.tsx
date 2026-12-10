import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  type InstancedMesh,
  MeshBasicMaterial,
  Path,
  Shape,
  ShapeGeometry,
  type Texture,
} from 'three';
import { ALTA } from '../calidad';
import { materialesEdificio } from './Edificio';
import { materialTapas } from './Libros';
import { geometriaBoveda, geometriaFajones, librosAltos, LUNA, matrizMuro, ROSETON, type Vidriera, vidrieras } from './alzado';
import { MEDIDAS } from './planos';
import { hazDeLuz, roseton, vidriera } from './texturas';

const X = MEDIDAS.anchoX / 2;
/** Con resplandor (calidad alta) el vidrio se pasa un poco de 1 para que brille. */
const BRILLO = ALTA ? 1.5 : 1.15;

/** Contorno de una ventana con arco de medio punto: base en y0, ancho w, alto total h. */
function arco(w: number, h: number, y0 = 0): Shape {
  const s = new Shape();
  const r = w / 2;
  s.moveTo(-r, y0);
  s.lineTo(r, y0);
  s.lineTo(r, y0 + h - r);
  s.absarc(0, y0 + h - r, r, 0, Math.PI, false);
  s.lineTo(-r, y0);
  return s;
}

/** Vidrio: la textura ocupa el rectángulo que envuelve al arco. */
function geometriaVidrio(v: Vidriera): BufferGeometry {
  const g = new ShapeGeometry(arco(v.ancho, v.alto), 24);
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / v.ancho + 0.5, pos.getY(i) / v.alto);
  return g;
}

/** Marco de piedra alrededor del vidrio, con relieve. */
function geometriaMarco(v: Vidriera): BufferGeometry {
  const m = 0.28;
  const s = arco(v.ancho + m * 2, v.alto + m * 2, -m);
  s.holes.push(new Path(arco(v.ancho, v.alto).getPoints(24)));
  return new ExtrudeGeometry(s, { depth: 0.26, bevelEnabled: false, curveSegments: 24 });
}

/** Parteluz: columnilla de piedra que divide la vidriera. */
function geometriaParteluz(v: Vidriera): BufferGeometry[] {
  const n = v.ancho > 2.5 ? 2 : 1;
  const out: BufferGeometry[] = [];
  for (let i = 1; i <= n; i++) {
    const x = -v.ancho / 2 + (i * v.ancho) / (n + 1);
    const dentro = Math.sqrt(Math.max(0, (v.ancho / 2) ** 2 - x * x));
    const alto = v.alto - v.ancho / 2 + dentro;
    out.push(new BoxGeometry(0.09, alto, 0.12).translate(x, alto / 2, 0.14));
  }
  return out;
}

function Vidrieras() {
  const lista = useMemo(vidrieras, []);
  const texturas = useMemo(() => [vidriera(0), vidriera(1), vidriera(2)] as Texture[], []);
  const materiales = useMemo(() => texturas.map((map) => new MeshBasicMaterial({ map, color: new Color(BRILLO, BRILLO, BRILLO), toneMapped: false, fog: false })), [texturas]);
  const piedra = materialesEdificio().peldano;
  const rosa = useMemo(() => new MeshBasicMaterial({ map: roseton(), color: new Color(BRILLO, BRILLO, BRILLO), toneMapped: false, fog: false }), []);
  const marcoRosa = useMemo(() => {
    const s = new Shape();
    s.absarc(0, 0, ROSETON.radio + 0.38, 0, Math.PI * 2, false);
    const h = new Path();
    h.absarc(0, 0, ROSETON.radio, 0, Math.PI * 2, true);
    s.holes.push(h);
    return new ExtrudeGeometry(s, { depth: 0.28, bevelEnabled: false, curveSegments: 48 });
  }, []);
  return (
    <>
      {lista.map((v, i) => (
        <group key={i} matrix={matrizMuro(v.muro, v.a, v.y)} matrixAutoUpdate={false}>
          <mesh geometry={geometriaVidrio(v)} material={materiales[v.diseno]} position={[0, 0, 0.07]} />
          <mesh geometry={geometriaMarco(v)} material={piedra} />
          {geometriaParteluz(v).map((g, k) => (
            <mesh key={k} geometry={g} material={piedra} />
          ))}
        </group>
      ))}
      <group matrix={matrizMuro(ROSETON.muro, ROSETON.a, ROSETON.y)} matrixAutoUpdate={false}>
        <mesh material={rosa} position={[0, 0, 0.07]}>
          <circleGeometry args={[ROSETON.radio, 64]} />
        </mesh>
        <mesh geometry={marcoRosa} material={piedra} />
        {/* Radios y aro interior de piedra */}
        <mesh material={piedra} position={[0, 0, 0.14]}>
          <ringGeometry args={[ROSETON.radio * 0.47, ROSETON.radio * 0.5, 48]} />
        </mesh>
      </group>
    </>
  );
}

/**
 * La luna entra por las vidrieras del muro izquierdo: haces de luz en el
 * aire y manchas de color donde caen. Son planos translúcidos (no luz real).
 */
function LuzDeLuna() {
  const lista = useMemo(() => vidrieras().filter((v) => v.muro === 'izquierdo'), []);
  const texturas = useMemo(() => [vidriera(0), vidriera(1)] as Texture[], []);
  const haz = useMemo(() => new MeshBasicMaterial({ map: hazDeLuz(), color: '#a9bdff', transparent: true, opacity: 0.13, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false, fog: false }), []);
  const manchas = useMemo(() => texturas.map((map) => new MeshBasicMaterial({ map, transparent: true, opacity: 0.3, blending: AdditiveBlending, depthWrite: false, toneMapped: false })), [texturas]);
  const piezas = useMemo(() => {
    const quad = (p: number[][], uvs: number[][]) => {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(p.flat(), 3));
      g.setAttribute('uv', new Float32BufferAttribute(uvs.flat(), 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      return g;
    };
    const UV = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    const xw = -X + 0.3;
    return lista.map((v) => {
      const y0 = v.y + 0.2;
      const y1 = v.y + v.alto - 0.5;
      const ym = (y0 + y1) / 2;
      const t = y1 / -LUNA.dy;
      const fin = (x: number, y: number) => [x + LUNA.dx * t, y + LUNA.dy * t];
      const [ax, ay] = fin(xw, y0);
      const [bx, by] = fin(xw, y1);
      const [mx, my] = fin(xw, ym);
      const w = v.ancho / 2;
      // Donde cae: sobre la entreplanta (al fondo) o sobre el suelo.
      const suelo = v.a < MEDIDAS.bordeEntreplantaZ ? MEDIDAS.alturaEntreplanta : 0;
      const cae = (y: number) => xw + (LUNA.dx * (y - suelo)) / -LUNA.dy;
      return {
        diseno: v.diseno,
        vertical: quad([[xw, y0, v.a], [xw, y1, v.a], [bx, by, v.a], [ax, ay, v.a]], UV),
        horizontal: quad([[xw, ym, v.a - w], [xw, ym, v.a + w], [mx, my, v.a + w], [mx, my, v.a - w]], UV),
        mancha: quad([[cae(y0), suelo + 0.03, v.a + w], [cae(y0), suelo + 0.03, v.a - w], [cae(y1), suelo + 0.03, v.a - w], [cae(y1), suelo + 0.03, v.a + w]], UV),
      };
    });
  }, [lista]);
  return (
    <>
      {piezas.map((p, i) => (
        <group key={i}>
          <mesh geometry={p.vertical} material={haz} renderOrder={5} />
          <mesh geometry={p.horizontal} material={haz} renderOrder={5} />
          <mesh geometry={p.mancha} material={manchas[p.diseno]} renderOrder={4} />
        </group>
      ))}
    </>
  );
}

/** Miles de libros de adorno en las estanterías altas: una sola malla instanciada. */
function LibrosAltos() {
  const ref = useRef<InstancedMesh>(null);
  const datos = useMemo(librosAltos, []);
  const geometria = useMemo(() => {
    const g = new BoxGeometry(1, 1, 1);
    g.setAttribute('aLomo', new InstancedBufferAttribute(new Float32Array(datos.lomos), 1));
    return g;
  }, [datos]);
  const material = useMemo(materialTapas, []);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const c = new Color();
    datos.matrices.forEach((mtx, i) => {
      m.setMatrixAt(i, mtx);
      m.setColorAt(i, c.setRGB(...datos.colores[i]));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [datos]);
  return <instancedMesh ref={ref} args={[geometria, material, datos.matrices.length]} />;
}

/** Parte alta de la nave: bóveda, arcos, vidrieras, luz de luna y libros altos. */
export function Nave() {
  const mat = materialesEdificio();
  const boveda = useMemo(geometriaBoveda, []);
  const fajones = useMemo(geometriaFajones, []);
  return (
    <>
      <mesh geometry={boveda} material={mat.techo} />
      <mesh geometry={fajones} material={mat.peldano} />
      <Vidrieras />
      <LuzDeLuna />
      <LibrosAltos />
    </>
  );
}
