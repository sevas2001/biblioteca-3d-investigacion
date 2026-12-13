import { StaticCollider } from 'bvhecctrl';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  Group,
  type InstancedMesh,
  LatheGeometry,
  Matrix4,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Quaternion,
  Vector2,
  Vector3,
} from 'three';
import { ALTA } from '../calidad';
import { useEstado } from '../estado';
import { geometriaDeCajas, unirGeometrias, uvEnMetros } from './geometria';
import { type Acabado, esFisico, type Mate, mate } from './materiales';
import { ascensor } from './ronda';
import { cajasNave } from './alzado';
import {
  adornos,
  barandillas,
  type Caja,
  cajasNichos,
  cierresEscalera,
  colisionHornacinas,
  capilla,
  type Columna,
  columnas,
  RADIO_CAPITEL,
  estructura,
  huecos as calcularHuecos,
  iluminacion,
  type Material,
  MEDIDAS,
  mobiliarioCine,
  type ModoEscalera,
  peldanos,
  piezasEstanteria,
  piezasMesas,
  rampa,
  salaAjedrez,
  rollos,
  taller,
} from './planos';
import { artesonado, estrias, losas, madera, marmol, papiro, sillares, tarima, tela } from './texturas';

const matrizHueco = (x: number, y: number, z: number, rotY: number) =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, rotY, 0)), new Vector3(1, 1, 1));

/**
 * Texturas fotografiadas (Poly Haven, CC0; ver public/texturas/LICENCIA.md).
 * Sustituyen a la textura pintada por código cuando terminan de cargar; si
 * alguna falla, se queda la procedural.
 *
 * `pulido` multiplica el mapa de rugosidad de la foto (solo en calidad alta):
 * menos de 1 = más pulido que la foto. El suelo y el mármol están gastados por
 * el paso y brillan más que la piedra de los muros.
 */
const FOTOS = {
  suelo: { nombre: 'monastery_stone_floor', metros: 1.8, pulido: 0.74 },
  pared: { nombre: 'large_sandstone_blocks', metros: 3, pulido: 1 },
  tarima: { nombre: 'dark_wooden_planks', metros: 2, pulido: 0.8 },
  madera: { nombre: 'dark_wood', metros: 2, pulido: 0.8 },
  marmol: { nombre: 'marble_01', metros: 1.5, pulido: 0.55 },
} as const;
const cargador = new TextureLoader();

function vestir(m: Mate, foto: keyof typeof FOTOS, relieve = 1, repetir?: [number, number]) {
  const { nombre, metros, pulido } = FOTOS[foto];
  const preparar = (t: Texture, color: boolean) => {
    t.wrapS = t.wrapT = RepeatWrapping;
    if (repetir) t.repeat.set(...repetir);
    else t.repeat.set(1 / metros, 1 / metros);
    t.anisotropy = 8;
    if (color) t.colorSpace = SRGBColorSpace;
    return t;
  };
  cargador.load(`/texturas/${nombre}_diff.jpg`, (t) => {
    m.map = preparar(t, true);
    m.needsUpdate = true;
  });
  cargador.load(`/texturas/${nombre}_nor_gl.jpg`, (t) => {
    m.normalMap = preparar(t, false);
    m.normalScale = new Vector2(relieve, relieve);
    m.bumpMap = null;
    m.needsUpdate = true;
  });
  if (esFisico(m))
    cargador.load(`/texturas/${nombre}_rough.jpg`, (t) => {
      m.roughnessMap = preparar(t, false);
      m.roughness = pulido;
      m.needsUpdate = true;
    });
  return m;
}

/** Bronce: mate y con algo de brillo propio en baja; metal que refleja la sala en alta. */
export const BRONCE: Acabado = { metal: 0.85, rugosidad: 0.42, reflejo: 1, color: '#c39a56', emissive: '#120b03' };

/** Un material por tipo de superficie (ver materiales.ts: físico en alta, mate en baja). */
function crearMateriales(): Record<Material, Mate> {
  const con = (par: { map: Texture | null; bump?: Texture | null }, relieve: number, color = '#ffffff', acabado?: Acabado) =>
    mate({ map: par.map, bumpMap: par.bump ?? null, bumpScale: relieve, color }, acabado);
  const roble = madera(101, 26, 22);
  const nogal = madera(202, 20, 11);
  return {
    suelo: vestir(con(losas(), 3, '#cdbfa8', { rugosidad: 0.68, reflejo: 0.55 }), 'suelo', 1.2),
    tarima: vestir(con(tarima(), 2, '#d8c2a0', { rugosidad: 0.56, reflejo: 0.3 }), 'tarima', 1),
    pared: vestir(con(sillares(), 1.5, '#d9c8a8', { rugosidad: 0.88 }), 'pared', 1.3),
    techo: con(artesonado(), 4, '#ffffff', { rugosidad: 0.85 }),
    madera: vestir(con(roble, 1.5, '#e8cfa6', { rugosidad: 0.53, reflejo: 0.25 }), 'madera', 0.8),
    maderaOscura: vestir(con(nogal, 1.5, '#8a765c', { rugosidad: 0.53, reflejo: 0.25 }), 'madera', 0.8),
    peldano: vestir(con(marmol(), 0, '#d9cdb8', { rugosidad: 0.28, reflejo: 0.9 }), 'marmol', 0.6),
    barandilla: mate({ color: '#7d5a24', emissive: '#2a1a05' }, BRONCE),
    tela: con(tela(), 3, '#ffffff', { rugosidad: 1 }),
  };
}

/** Lo que se ve: una geometría unida por material, con UV en metros. */
function useGeometriasVisibles(): [Material, BufferGeometry][] {
  return useMemo(() => {
    const porMaterial = new Map<Material, BufferGeometry[]>();
    const add = (mat: Material, g: BufferGeometry) => {
      if (!porMaterial.has(mat)) porMaterial.set(mat, []);
      porMaterial.get(mat)!.push(g);
    };
    const cajas: Caja[] = [
      ...estructura(),
      ...peldanos(),
      ...cierresEscalera(),
      ...barandillas().visual,
      ...mobiliarioCine().visual,
      ...capilla().visual,
      ...ascensor().visual,
      ...salaAjedrez().visual,
      ...piezasMesas().visual,
      ...iluminacion().bronce,
      ...adornos().pedestales,
      ...cajasNave(),
      ...taller().cajas,
      ...cajasNichos(),
    ];
    const agrupadas = new Map<Material, Caja[]>();
    for (const c of cajas) {
      if (!agrupadas.has(c.material)) agrupadas.set(c.material, []);
      agrupadas.get(c.material)!.push(c);
    }
    for (const [mat, lista] of agrupadas) add(mat, geometriaDeCajas(lista));
    // Estanterías: las piezas de cada mueble se colocan en su hueco.
    const piezas = piezasEstanteria();
    for (const h of calcularHuecos()) {
      const mtx = matrizHueco(h.x, h.y, h.z, h.rotY);
      for (const mat of ['madera', 'maderaOscura'] as const) add(mat, geometriaDeCajas(piezas.filter((p) => p.material === mat), mtx));
    }
    return [...porMaterial].map(([mat, gs]) => [mat, uvEnMetros(unirGeometrias(gs))] as [Material, BufferGeometry]);
  }, []);
}

/** Lo que colisiona: cajas sencillas, sin detalles (barrotes, baldas). */
function geometriaColision(modo: ModoEscalera): BufferGeometry {
  const e = MEDIDAS.estanteria;
  const volumenes: Caja[] = calcularHuecos().map((h) => ({
    centro: [h.x, h.y + e.alto / 2, h.z],
    tamano: [e.ancho, e.alto, e.fondo],
    rotY: h.rotY,
    material: 'madera',
  }));
  const fustes: Caja[] = columnas().map((c) => ({ centro: [c.x, c.alto / 2, c.z], tamano: [c.radio * 1.9, c.alto, c.radio * 1.9], material: 'peldano' }));
  const escalera = modo === 'rampa' ? [rampa()] : peldanos();
  return geometriaDeCajas([
    // Muros macizos, sin los nichos: nadie se cuela por uno de un salto.
    ...estructura(false),
    ...colisionHornacinas(),
    ...escalera,
    ...cierresEscalera(),
    ...barandillas().colision,
    ...volumenes,
    ...fustes,
    ...mobiliarioCine().colision,
    ...capilla().colision,
    ...ascensor().colision,
    ...salaAjedrez().colision,
    ...piezasMesas().colision,
    ...iluminacion().colision,
    ...adornos().colision,
    ...taller().colision,
  ]);
}

/** Perfil de una columna con basa, fuste con éntasis y capitel acampanado (de palma). */
function geometriaColumna(c: Columna): LatheGeometry {
  const r = c.radio;
  const h = c.alto;
  const capitel = Math.min(Math.max(0.9, r * 2.6), h * 0.14);
  const p = (x: number, y: number) => new Vector2(x, y);
  // Las columnas gigantes llevan un capitel modelado en Blender: aquí el fuste sube liso hasta arriba.
  // La basa y el tramo que queda dentro del capitel se encogen con el radio, como el capitel.
  const s = r / RADIO_CAPITEL;
  const perfil = c.gigante
    ? [p(0, 0), p(r * 1.55, 0), p(r * 1.55, 0.22 * s), p(r * 1.3, 0.3 * s), p(r * 1.38, 0.44 * s), p(r * 1.12, 0.62 * s), p(r * 1.04, 0.7 * s), p(r * 1.06, h * 0.3), p(r * 0.93, h - 2.3 * s), p(r * 0.93, h - 0.3 * s), p(0, h - 0.3 * s)]
    : [
    p(0, 0),
    p(r * 1.55, 0),
    p(r * 1.55, 0.1),
    p(r * 1.3, 0.14),
    p(r * 1.38, 0.2),
    p(r * 1.12, 0.3),
    p(r * 1.04, 0.34),
    p(r * 1.06, h * 0.35),
    p(r * 0.9, h - capitel - 0.08),
    p(r * 1.02, h - capitel - 0.04),
    p(r * 0.92, h - capitel),
    p(r * 1.15, h - capitel * 0.55),
    p(r * 1.75, h - 0.14),
    p(r * 1.85, h - 0.1),
    p(r * 1.85, h),
    p(0, h),
  ];
  return new LatheGeometry(perfil, 28);
}

function Columnas() {
  const grupos = useMemo(() => {
    const porTipo = new Map<string, Columna[]>();
    for (const c of columnas()) {
      const k = `${c.alto}|${c.radio}`;
      if (!porTipo.has(k)) porTipo.set(k, []);
      porTipo.get(k)!.push(c);
    }
    return [...porTipo.values()].map((lista) => ({ lista, geometria: geometriaColumna(lista[0]) }));
  }, []);
  const material = useMemo(() => {
    const m = marmol().map;
    m.repeat.set(3, 2);
    return mate({ map: m, bumpMap: estrias(20), bumpScale: 5, color: '#e6d8bd' }, { rugosidad: 0.45, reflejo: 0.35 });
  }, []);
  return (
    <>
      {grupos.map(({ lista, geometria }, i) => (
        <Instancias key={i} geometria={geometria} material={material} matrices={lista.map((c) => new Matrix4().makeTranslation(c.x, 0, c.z))} />
      ))}
    </>
  );
}

function Rollos() {
  const { geometria, material, matrices, colores } = useMemo(() => {
    const lista = rollos();
    const q = new Quaternion();
    const e = new Euler();
    return {
      geometria: new CylinderGeometry(1, 1, 1, 12),
      material: mate({ map: papiro() }, { rugosidad: 0.95 }),
      // El cilindro nace vertical: se tumba (giro en Z) y luego se orienta en planta.
      matrices: lista.map((r) => new Matrix4().compose(new Vector3(...r.pos), q.setFromEuler(e.set(0, r.rotY, Math.PI / 2, 'YXZ')).clone(), new Vector3(r.radio, r.largo, r.radio))),
      colores: lista.map((_, i) => new Color().setHSL(0.11, 0.35, 0.62 + ((i * 37) % 10) / 60)),
    };
  }, []);
  return <Instancias geometria={geometria} material={material} matrices={matrices} colores={colores} />;
}

/** InstancedMesh estático a partir de una lista de matrices. */
export function Instancias({ geometria, material, matrices, colores, sombra = true }: { geometria: BufferGeometry; material: Mate; matrices: Matrix4[]; colores?: Color[]; sombra?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    matrices.forEach((mtx, i) => {
      m.setMatrixAt(i, mtx);
      if (colores) m.setColorAt(i, colores[i]);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [matrices, colores]);
  return <instancedMesh ref={ref} args={[geometria, material, matrices.length]} castShadow={ALTA && sombra} receiveShadow={ALTA && sombra} />;
}

let cache: Record<Material, Mate> | null = null;
/** Los materiales del edificio, compartidos con la parte alta de la nave. */
export function materialesEdificio(): Record<Material, Mate> {
  return (cache ??= crearMateriales());
}

export function Edificio() {
  const geometrias = useGeometriasVisibles();
  const materiales = useMemo(materialesEdificio, []);
  const modo = useEstado((s) => s.modoEscalera);
  const colision = useMemo(() => geometriaColision(modo), [modo]);
  const grupo = useRef<Group>(null);

  // Las mallas del edificio tapan la retícula (no se puede elegir un libro a través del suelo).
  useEffect(() => {
    if (grupo.current) useEstado.setState({ oclusores: [...grupo.current.children] });
  }, []);

  return (
    <>
      <group ref={grupo}>
        {geometrias.map(([mat, g]) => (
          <mesh key={mat} geometry={g} material={materiales[mat]} castShadow={ALTA && mat !== 'techo'} receiveShadow={ALTA} />
        ))}
      </group>
      <Columnas />
      <Rollos />
      {/* Al cambiar el modo de escalera hay que volver a montar el colisionador: BVHEcctrl lo construye una vez al montarse. */}
      <StaticCollider key={modo}>
        <mesh geometry={colision} visible={false} />
      </StaticCollider>
    </>
  );
}
