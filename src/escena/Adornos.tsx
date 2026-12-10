import { useGLTF } from '@react-three/drei';
import { useMemo } from 'react';
import { Box3, type BufferGeometry, Euler, LatheGeometry, Matrix4, type Mesh, type MeshStandardMaterial, type Object3D, Quaternion, SRGBColorSpace, type Texture, TextureLoader, TorusGeometry, Vector2, Vector3 } from 'three';
import { ALTA } from '../calidad';
import { BRONCE, Instancias } from './Edificio';
import { unirGeometrias } from './geometria';
import { type Mate, mate } from './materiales';
import { adornos, type Modelo } from './planos';
import { terracota } from './texturas';

const MODELOS: Modelo[] = ['gothic_statue', 'lion_head', 'marble_bust_01', 'horse_head', 'antique_ceramic_vase_01', 'brass_vase_01', 'ceramic_pot'];
const ruta = (m: Modelo) => `/modelos/${m}/${m}.gltf`;

/** Tinte de cada modelo: con la luz de las velas, el color original puede quedar apagado o chillón. */
const TINTE: Record<Modelo, string> = {
  gothic_statue: '#e8dcc6',
  lion_head: '#f0d8b0',
  marble_bust_01: '#f2e8d6',
  horse_head: '#e6d8c0',
  antique_ceramic_vase_01: '#ffffff',
  brass_vase_01: '#e0b060',
  ceramic_pot: '#e8d0b8',
};

/**
 * Prepara un modelo: material mate (como el resto de la biblioteca), sombras
 * y una caja que dice dónde está su base y cuánto mide.
 */
function preparar(escena: Object3D, modelo: Modelo) {
  escena.traverse((o) => {
    const malla = o as Mesh;
    if (!malla.isMesh) return;
    const original = malla.material as MeshStandardMaterial;
    malla.material = mate({ map: original.map, normalMap: original.normalMap, color: TINTE[modelo] }, modelo === 'brass_vase_01' ? { ...BRONCE, color: undefined, emissive: undefined } : { rugosidad: modelo === 'ceramic_pot' ? 0.5 : 0.62 });
    // No proyectan sombra: son las mallas más densas y la sombra del farol las dibujaría seis veces más.
    malla.castShadow = false;
    malla.receiveShadow = ALTA;
  });
  escena.updateMatrixWorld(true);
  const caja = new Box3().setFromObject(escena);
  return { escena, caja, alto: caja.max.y - caja.min.y, centro: caja.getCenter(new Vector3()) };
}

const cargador = new TextureLoader();

/**
 * Una pieza muy ampliada (la estatua del ábside) enseñaría los píxeles de la
 * textura normal: se le pone la de 2048 px en cuanto termina de cargar.
 */
function conDetalle(escena: Object3D, modelo: Modelo) {
  escena.traverse((o) => {
    const malla = o as Mesh;
    if (!malla.isMesh) return;
    const propio = (malla.material as Mate).clone();
    malla.material = propio;
    const poner = (sufijo: string, color: boolean, aplicar: (t: Texture) => void) =>
      cargador.load(`/modelos/${modelo}/textures/${modelo}_${sufijo}_2k.jpg`, (t) => {
        // Las texturas de un glTF van sin voltear.
        t.flipY = false;
        if (color) t.colorSpace = SRGBColorSpace;
        t.anisotropy = 8;
        aplicar(t);
        propio.needsUpdate = true;
      });
    poner('diff', true, (t) => (propio.map = t));
    poner('nor_gl', false, (t) => (propio.normalMap = t));
  });
}

/** Estatuas, bustos y vasijas: modelos CC0 de Poly Haven (ver public/modelos/LICENCIA.md). */
function Piezas() {
  const cargados = useGLTF(MODELOS.map(ruta));
  const base = useMemo(() => new Map(MODELOS.map((m, i) => [m, preparar(cargados[i].scene, m)])), [cargados]);
  const piezas = useMemo(() => adornos().piezas, []);
  const copias = useMemo(
    () =>
      piezas.map((p) => {
        const copia = base.get(p.modelo)!.escena.clone();
        if (p.detalle) conDetalle(copia, p.modelo);
        return copia;
      }),
    [piezas, base],
  );
  return (
    <>
      {piezas.map((p, i) => {
        const b = base.get(p.modelo)!;
        const escala = p.alto ? p.alto / b.alto : 1;
        return (
          <group key={i} position={p.pos} rotation={[0, p.rotY, 0]} scale={escala}>
            {/* Se centra en planta y se apoya la base en el suelo del grupo. */}
            <primitive object={copias[i]} position={[-b.centro.x, -b.caja.min.y, -b.centro.z]} />
          </group>
        );
      })}
    </>
  );
}

/** Ánfora de altura 1: pie, panza, hombro, cuello y boca torneados, más dos asas. */
function geometriaAnfora(): BufferGeometry {
  const p = (x: number, y: number) => new Vector2(x, y);
  const perfil = [
    p(0, 0),
    p(0.085, 0),
    p(0.09, 0.02),
    p(0.06, 0.045),
    p(0.075, 0.1),
    p(0.15, 0.24),
    p(0.205, 0.4),
    p(0.215, 0.52),
    p(0.19, 0.64),
    p(0.12, 0.73),
    p(0.07, 0.78),
    p(0.062, 0.9),
    p(0.075, 0.955),
    p(0.105, 0.975),
    p(0.105, 1),
    p(0.07, 1),
    p(0.055, 0.96),
  ];
  const cuerpo = new LatheGeometry(perfil, 28);
  const asas = [-1, 1].map((lado) => {
    // Media anilla del cuello al hombro.
    const asa = new TorusGeometry(0.115, 0.017, 6, 12, Math.PI);
    asa.rotateZ(-Math.PI / 2);
    asa.scale(0.75, 1, 1);
    asa.translate(0.075, 0.8, 0);
    // La segunda asa se gira (no se refleja) para que sus caras sigan mirando hacia fuera.
    if (lado < 0) asa.rotateY(Math.PI);
    // Las UV del asa caen en la franja oscura de la boca.
    const uv = asa.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.99);
    return asa;
  });
  return unirGeometrias([cuerpo, ...asas]);
}

function Anforas() {
  const { geometria, material, matrices } = useMemo(() => {
    const q = new Quaternion();
    const e = new Euler();
    return {
      geometria: geometriaAnfora(),
      material: mate({ map: terracota() }, { rugosidad: 0.8 }),
      matrices: adornos().anforas.map((a) => new Matrix4().compose(new Vector3(...a.pos), q.setFromEuler(e.set(0, a.rotY, 0)).clone(), new Vector3(a.alto, a.alto, a.alto))),
    };
  }, []);
  return <Instancias geometria={geometria} material={material} matrices={matrices} />;
}

export function Adornos() {
  return (
    <>
      <Piezas />
      <Anforas />
    </>
  );
}

MODELOS.forEach((m) => useGLTF.preload(ruta(m)));
