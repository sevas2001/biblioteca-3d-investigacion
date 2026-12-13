import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { type BufferGeometry, CanvasTexture, ExtrudeGeometry, LatheGeometry, type Mesh, MeshBasicMaterial, Shape, SRGBColorSpace, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { situacion, useAjedrez } from '../ajedrez/partida';
import { colorDe, columna, enJaque, fila, type Pieza, reyDe } from '../ajedrez/reglas';
import { ALTA } from '../calidad';
import { useEstado } from '../estado';
import { mate } from './materiales';
import { AJEDREZ, MEDIDAS } from './planos';

const T = AJEDREZ.tablero;
const C = T.casilla;
/** Centro de una casilla en el mundo. Las blancas quedan del lado de la puerta (+Z). */
const centro = (c: number): [number, number, number] => [T.x + (columna(c) - 3.5) * C, T.y, T.z + (fila(c) - 3.5) * C];
const ALCANCE = 7;

// ---------------------------------------------------------------------------
// Piezas: torneadas por código (perfil que gira), salvo la cabeza del caballo.
// ---------------------------------------------------------------------------

const v = (x: number, y: number) => new Vector2(x * C, y * C);
const BASE = [v(0, 0), v(0.36, 0), v(0.38, 0.03), v(0.36, 0.08), v(0.28, 0.1), v(0.3, 0.14), v(0.24, 0.17)];
const PERFIL: Record<string, Vector2[]> = {
  P: [...BASE, v(0.13, 0.36), v(0.11, 0.46), v(0.19, 0.5), v(0.11, 0.54), v(0.17, 0.62), v(0.19, 0.7), v(0.15, 0.8), v(0.07, 0.86), v(0, 0.87)],
  R: [...BASE, v(0.2, 0.3), v(0.18, 0.66), v(0.26, 0.7), v(0.26, 0.92), v(0.19, 0.92), v(0.19, 0.84), v(0, 0.84)],
  B: [...BASE, v(0.13, 0.4), v(0.1, 0.62), v(0.2, 0.67), v(0.11, 0.72), v(0.17, 0.84), v(0.15, 0.98), v(0.06, 1.1), v(0.07, 1.14), v(0.03, 1.18), v(0, 1.18)],
  Q: [...BASE, v(0.15, 0.42), v(0.11, 0.8), v(0.21, 0.85), v(0.12, 0.9), v(0.15, 1.02), v(0.24, 1.2), v(0.19, 1.22), v(0.12, 1.16), v(0.08, 1.24), v(0.09, 1.3), v(0.04, 1.34), v(0, 1.34)],
  K: [...BASE, v(0.16, 0.44), v(0.12, 0.88), v(0.22, 0.93), v(0.13, 0.98), v(0.16, 1.1), v(0.23, 1.26), v(0.2, 1.3), v(0.06, 1.32), v(0, 1.32)],
  N: [...BASE, v(0.22, 0.24), v(0.2, 0.3), v(0, 0.3)],
};

function geometriaPieza(tipo: string): BufferGeometry {
  const torno = new LatheGeometry(PERFIL[tipo], 28).toNonIndexed();
  if (tipo === 'K') {
    // Cruz del rey.
    const cruz = (ancho: number, alto: number, y: number) => {
      const s = new Shape();
      s.moveTo(-ancho / 2, y);
      s.lineTo(ancho / 2, y);
      s.lineTo(ancho / 2, y + alto);
      s.lineTo(-ancho / 2, y + alto);
      s.closePath();
      return new ExtrudeGeometry(s, { depth: 0.05 * C, bevelEnabled: false }).translate(0, 0, -0.025 * C).toNonIndexed();
    };
    return mergeGeometries([torno, cruz(0.07 * C, 0.3 * C, 1.3 * C), cruz(0.22 * C, 0.07 * C, 1.42 * C)])!;
  }
  if (tipo !== 'N') return torno;
  // Caballo: silueta de la cabeza, con grosor. Mira hacia -Z (hacia el rival de las blancas).
  const s = new Shape();
  const pts: [number, number][] = [[-0.2, 0.28], [0.2, 0.28], [0.22, 0.5], [0.14, 0.72], [0.2, 0.9], [0.12, 1.02], [0.14, 1.14], [0.04, 1.06], [-0.1, 1.0], [-0.3, 0.82], [-0.36, 0.7], [-0.3, 0.62], [-0.14, 0.68], [-0.04, 0.62], [-0.16, 0.44]];
  s.moveTo(pts[0][0] * C, pts[0][1] * C);
  for (const [x, y] of pts.slice(1)) s.lineTo(x * C, y * C);
  s.closePath();
  const cabeza = new ExtrudeGeometry(s, { depth: 0.2 * C, bevelEnabled: true, bevelThickness: 0.03 * C, bevelSize: 0.03 * C, bevelSegments: 2 }).translate(0, 0, -0.1 * C).rotateY(Math.PI / 2).toNonIndexed();
  return mergeGeometries([torno, cabeza])!;
}

// ---------------------------------------------------------------------------
// Texturas pintadas: el tablero, la pantalla y el rótulo de la puerta.
// ---------------------------------------------------------------------------

function texturaTablero(): CanvasTexture {
  const n = 512;
  const lienzo = Object.assign(document.createElement('canvas'), { width: n, height: n });
  const g = lienzo.getContext('2d')!;
  for (let f = 0; f < 8; f++)
    for (let c = 0; c < 8; c++) {
      g.fillStyle = (f + c) % 2 === 0 ? '#a8956c' : '#4a2f1c';
      g.fillRect((c * n) / 8, (f * n) / 8, n / 8, n / 8);
    }
  const t = new CanvasTexture(lienzo);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const FIGURA: Record<string, string> = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };

function pintarPantalla(g: CanvasRenderingContext2D, ancho: number, alto: number) {
  const s = useAjedrez.getState();
  g.fillStyle = '#17110c';
  g.fillRect(0, 0, ancho, alto);
  const lado = alto - 80;
  const [x0, y0, q] = [40, 40, lado / 8];
  const ultima = s.pasos[s.pasos.length - 1]?.jugada;
  const jaque = enJaque(s.posicion) ? reyDe(s.posicion.tablero, s.posicion.turno) : -1;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let c = 0; c < 64; c++) {
    const [x, y] = [x0 + columna(c) * q, y0 + fila(c) * q];
    g.fillStyle = (fila(c) + columna(c)) % 2 === 0 ? '#d9c59c' : '#7a5232';
    if (ultima && (c === ultima.de || c === ultima.a)) g.fillStyle = (fila(c) + columna(c)) % 2 === 0 ? '#e6d77a' : '#b39a3c';
    if (c === jaque) g.fillStyle = '#c0392b';
    g.fillRect(x, y, q, q);
    const p = s.posicion.tablero[c];
    if (p) {
      g.font = `${q * 0.82}px "Segoe UI Symbol", "Noto Sans Symbols2", "DejaVu Sans", serif`;
      g.fillStyle = colorDe(p) === 'b' ? '#fbf6ea' : '#14100c';
      g.strokeStyle = colorDe(p) === 'b' ? '#14100c' : '#fbf6ea';
      g.lineWidth = 2;
      g.strokeText(FIGURA[p.toUpperCase()], x + q / 2, y + q / 2 + q * 0.04);
      g.fillText(FIGURA[p.toUpperCase()], x + q / 2, y + q / 2 + q * 0.04);
    }
  }
  g.font = '20px Georgia, serif';
  g.fillStyle = '#bfa97a';
  for (let i = 0; i < 8; i++) {
    g.fillText('abcdefgh'[i], x0 + (i + 0.5) * q, y0 + lado + 20);
    g.fillText(String(8 - i), x0 - 20, y0 + (i + 0.5) * q);
  }
  // A la derecha: cómo va y la lista de jugadas.
  const xd = x0 + lado + 50;
  g.textAlign = 'left';
  g.fillStyle = '#f1e3bf';
  g.font = 'bold 60px Georgia, serif';
  g.fillText('Chess Room', xd, 70);
  g.font = '38px Georgia, serif';
  g.fillStyle = s.final ? '#f0b34a' : '#e8dcc0';
  g.fillText(situacion(s) + (jaque >= 0 && !s.final ? ' · ¡jaque!' : ''), xd, 136);
  g.font = '32px Georgia, serif';
  g.fillStyle = '#d6c7a2';
  const filas = Math.ceil(s.pasos.length / 2);
  const caben = Math.floor((alto - 270) / 40);
  const desde = Math.max(0, filas - caben * 2);
  for (let i = desde; i < filas; i++) {
    const k = i - desde;
    const [cx, cy] = [xd + (k >= caben ? 330 : 0), 200 + (k % caben) * 40];
    g.fillStyle = '#8f7d5a';
    g.fillText(`${i + 1}.`, cx, cy);
    g.fillStyle = '#e8dcc0';
    g.fillText(s.pasos[i * 2].texto, cx + 62, cy);
    if (s.pasos[i * 2 + 1]) g.fillText(s.pasos[i * 2 + 1].texto, cx + 190, cy);
  }
  if (!s.pasos.length) {
    g.fillStyle = '#8f7d5a';
    g.fillText('Apunta a una pieza del tablero y pulsa E.', xd, 200);
  }
  g.font = '26px Georgia, serif';
  g.fillStyle = '#8f7d5a';
  g.fillText('E o clic: mover · Z: deshacer · R: partida nueva', xd, alto - 44);
}

function texturaRotulo(): CanvasTexture {
  const lienzo = Object.assign(document.createElement('canvas'), { width: 1024, height: 256 });
  const g = lienzo.getContext('2d')!;
  g.fillStyle = '#1b130d';
  g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = '#c9a25a';
  g.lineWidth = 8;
  g.strokeRect(14, 14, 996, 228);
  g.fillStyle = '#f1e3bf';
  g.font = 'bold 120px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('♞ Chess Room ♜', 512, 132);
  const t = new CanvasTexture(lienzo);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Sala de ajedrez: tablero jugable apuntando con la retícula, y pantalla con la partida. */
export function Ajedrez() {
  const posicion = useAjedrez((s) => s.posicion);
  const seleccion = useAjedrez((s) => s.seleccion);
  const destinos = useAjedrez((s) => s.destinos);
  const apuntada = useAjedrez((s) => s.casilla);
  const pasos = useAjedrez((s) => s.pasos);
  const fin = useAjedrez((s) => s.final);

  const geometrias = useMemo(() => Object.fromEntries(['P', 'N', 'B', 'R', 'Q', 'K'].map((t) => [t, geometriaPieza(t)])), []);
  const blanco = useMemo(() => mate({ color: '#a39474' }, { rugosidad: 0.35, reflejo: 0.3 }), []);
  const negro = useMemo(() => mate({ color: '#2b211b' }, { rugosidad: 0.4, reflejo: 0.3 }), []);
  const cuadros = useMemo(() => mate({ map: texturaTablero() }, { rugosidad: 0.35, reflejo: 0.4 }), []);
  const rotulo = useMemo(() => new MeshBasicMaterial({ map: texturaRotulo(), color: '#b9b0a0' }), []);
  const marca = useMemo(
    () => ({
      apuntada: new MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.35, depthWrite: false }),
      elegida: new MeshBasicMaterial({ color: '#4fb0ff', transparent: true, opacity: 0.5, depthWrite: false }),
      destino: new MeshBasicMaterial({ color: '#58d26a', transparent: true, opacity: 0.6, depthWrite: false }),
      captura: new MeshBasicMaterial({ color: '#e0523f', transparent: true, opacity: 0.55, depthWrite: false }),
      ultima: new MeshBasicMaterial({ color: '#e8d24a', transparent: true, opacity: 0.3, depthWrite: false }),
    }),
    [],
  );

  // Pantalla: un lienzo que se repinta cada vez que cambia la partida.
  const pantalla = useMemo(() => {
    const lienzo = Object.assign(document.createElement('canvas'), { width: 1400, height: 800 });
    const textura = new CanvasTexture(lienzo);
    textura.colorSpace = SRGBColorSpace;
    return { lienzo, textura, material: new MeshBasicMaterial({ map: textura, color: '#c9c2b4' }) };
  }, []);
  useEffect(() => {
    pintarPantalla(pantalla.lienzo.getContext('2d')!, 1400, 800);
    pantalla.textura.needsUpdate = true;
  }, [pantalla, posicion, fin]);

  // Retícula: qué casilla se señala. Solo desde dentro de la sala.
  const rayo = useRef({ o: new Vector3(), d: new Vector3() });
  useFrame(({ camera }) => {
    const s = useAjedrez.getState();
    let c: number | null = null;
    const dentro = camera.position.z < AJEDREZ.z1 && camera.position.z > AJEDREZ.z0 && Math.abs(camera.position.x) < AJEDREZ.x1;
    if (dentro && useEstado.getState().vista === 'paseo') {
      const { o, d } = rayo.current;
      o.copy(camera.position);
      camera.getWorldDirection(d);
      if (d.y < -0.02) {
        const k = (T.y - o.y) / d.y;
        const [x, z] = [o.x + d.x * k - T.x, o.z + d.z * k - T.z];
        if (k > 0 && k < ALCANCE && Math.abs(x) < 4 * C && Math.abs(z) < 4 * C) c = Math.floor(z / C + 4) * 8 + Math.floor(x / C + 4);
      }
    }
    if (c !== s.casilla) useAjedrez.setState({ casilla: c });
    if (dentro !== enSala.current) enSala.current = dentro;
  });
  const enSala = useRef(false);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (!enSala.current || useEstado.getState().vista !== 'paseo' || e.repeat) return;
      const s = useAjedrez.getState();
      if (e.code === 'KeyZ') s.deshacer();
      else if (e.code === 'KeyR') s.nueva();
      else if (s.corona && /^(Digit|Numpad)[1-4]$/.test(e.code)) s.coronar((['Q', 'R', 'B', 'N'] as const)[Number(e.code.slice(-1)) - 1]);
    };
    window.addEventListener('keydown', tecla);
    Object.assign(window, { __ajedrez: useAjedrez });
    return () => window.removeEventListener('keydown', tecla);
  }, []);

  const ultima = pasos[pasos.length - 1]?.jugada;
  const plano = (c: number, material: MeshBasicMaterial, alto: number, lado = C * 0.96, clave = '') => {
    const [x, y, z] = centro(c);
    return (
      <mesh key={clave + c} material={material} position={[x, y + alto, z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[lado, lado]} />
      </mesh>
    );
  };
  const P = AJEDREZ.pantalla;
  return (
    <>
      <mesh material={cuadros} position={[T.x, T.y - 0.002, T.z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={ALTA}>
        <planeGeometry args={[8 * C, 8 * C]} />
      </mesh>
      {ultima && [ultima.de, ultima.a].map((c) => plano(c, marca.ultima, 0.002, C * 0.96, 'u'))}
      {apuntada !== null && plano(apuntada, marca.apuntada, 0.004, C * 0.96, 'a')}
      {seleccion !== null && plano(seleccion, marca.elegida, 0.005, C * 0.96, 's')}
      {destinos.filter((j) => !j.corona || j.corona === 'Q').map((j) => plano(j.a, j.captura ? marca.captura : marca.destino, 0.006, j.captura ? C * 0.96 : C * 0.42, 'd'))}
      {posicion.tablero.map((p: Pieza | null, c) => {
        if (!p) return null;
        const [x, y, z] = centro(c);
        const esBlanca = colorDe(p) === 'b';
        return (
          <mesh
            key={c}
            geometry={geometrias[p.toUpperCase()]}
            material={esBlanca ? blanco : negro}
            position={[x, y + (c === seleccion ? 0.05 : 0), z]}
            rotation={[0, esBlanca ? 0 : Math.PI, 0]}
            castShadow={ALTA}
            ref={(m: Mesh | null) => void m}
          />
        );
      })}
      <mesh material={pantalla.material} position={[0, P.y, AJEDREZ.z0 + 0.07]}>
        <planeGeometry args={[P.ancho, P.alto]} />
      </mesh>
      {/* Rótulo sobre la puerta, del lado de la nave. */}
      <mesh material={rotulo} position={[0, 3.36, -MEDIDAS.fondoZ / 2 + 0.03]}>
        <planeGeometry args={[2.2, 0.55]} />
      </mesh>
    </>
  );
}
