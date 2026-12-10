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
  MeshLambertMaterial,
  Quaternion,
  Vector2,
  Vector3,
} from 'three';
import { useEstado } from '../estado';
import { geometriaDeCajas, unirGeometrias, uvEnMetros } from './geometria';
import {
  barandillas,
  type Caja,
  cierresEscalera,
  type Columna,
  columnas,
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
  rollos,
} from './planos';
import { artesonado, estrias, losas, madera, marmol, papiro, sillares, tarima, tela } from './texturas';

const matrizHueco = (x: number, y: number, z: number, rotY: number) =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, rotY, 0)), new Vector3(1, 1, 1));

/** Un material mate por tipo de superficie. Lambert: barato con varias luces. */
function crearMateriales(): Record<Material, MeshLambertMaterial> {
  const con = (par: { map: MeshLambertMaterial['map']; bump?: MeshLambertMaterial['bumpMap'] }, relieve: number, color = '#ffffff') =>
    new MeshLambertMaterial({ map: par.map, bumpMap: par.bump ?? null, bumpScale: relieve, color });
  const roble = madera(101, 26, 22);
  const nogal = madera(202, 20, 11);
  return {
    suelo: con(losas(), 3),
    tarima: con(tarima(), 2),
    pared: con(sillares(), 1.5, '#d9c8a8'),
    techo: con(artesonado(), 4),
    madera: con(roble, 1.5),
    maderaOscura: con(nogal, 1.5),
    peldano: con(marmol(), 0),
    barandilla: new MeshLambertMaterial({ color: '#7d5a24', emissive: '#2a1a05' }),
    tela: con(tela(), 3),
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
      ...piezasMesas().visual,
      ...iluminacion().bronce,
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
    ...estructura(),
    ...escalera,
    ...cierresEscalera(),
    ...barandillas().colision,
    ...volumenes,
    ...fustes,
    ...mobiliarioCine().colision,
    ...piezasMesas().colision,
    ...iluminacion().colision,
  ]);
}

/** Perfil de una columna con basa, fuste con éntasis y capitel acampanado (de palma). */
function geometriaColumna(c: Columna): LatheGeometry {
  const r = c.radio;
  const h = c.alto;
  const capitel = Math.min(0.9, h * 0.14);
  const p = (x: number, y: number) => new Vector2(x, y);
  const perfil = [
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
    return new MeshLambertMaterial({ map: m, bumpMap: estrias(20), bumpScale: 5, color: '#e6d8bd' });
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
      geometria: new CylinderGeometry(1, 1, 1, 10),
      material: new MeshLambertMaterial({ map: papiro() }),
      // El cilindro nace vertical: se tumba (giro en Z) y luego se orienta en planta.
      matrices: lista.map((r) => new Matrix4().compose(new Vector3(...r.pos), q.setFromEuler(e.set(0, r.rotY, Math.PI / 2, 'YXZ')).clone(), new Vector3(r.radio, r.largo, r.radio))),
      colores: lista.map((_, i) => new Color().setHSL(0.11, 0.35, 0.62 + ((i * 37) % 10) / 60)),
    };
  }, []);
  return <Instancias geometria={geometria} material={material} matrices={matrices} colores={colores} />;
}

/** InstancedMesh estático a partir de una lista de matrices. */
export function Instancias({ geometria, material, matrices, colores }: { geometria: BufferGeometry; material: MeshLambertMaterial; matrices: Matrix4[]; colores?: Color[] }) {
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
  return <instancedMesh ref={ref} args={[geometria, material, matrices.length]} />;
}

export function Edificio() {
  const geometrias = useGeometriasVisibles();
  const materiales = useMemo(crearMateriales, []);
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
          <mesh key={mat} geometry={g} material={materiales[mat]} />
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
