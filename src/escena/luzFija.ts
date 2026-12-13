import { Color, Data3DTexture, DataUtils, HalfFloatType, LinearFilter, MeshLambertMaterial, MeshStandardMaterial, RGBAFormat, Vector3 } from 'three';
import { ABSIDE, AJEDREZ, CAPILLA, iluminacion, MEDIDAS } from './planos';

/**
 * Luz fija ya calculada.
 *
 * Las lámparas y candelabros no se mueven, así que su luz no hace falta
 * recalcularla en cada píxel y en cada fotograma (era lo más caro de dibujar:
 * diez luces por píxel). Se calcula UNA vez al arrancar y se guarda en una
 * rejilla 3D que cubre el edificio: en cada celda, cuánta luz llega y desde
 * dónde. Al dibujar, cada píxel hace una sola lectura de esa rejilla.
 *
 * Solo quedan como luces «de verdad» las que cambian: el farol que llevas y
 * el reflejo de la pantalla del cine.
 *
 * En cada celda se guarda:
 *   rgb = suma de (luz que llega × dirección hacia la lámpara)
 *   a   = suma de la luz que llega
 * Con eso se reconstruye el sombreado según hacia dónde mira la superficie:
 * con una sola lámpara cerca da lo mismo que la luz normal; con varias
 * alrededor, un término medio suave.
 */

const CELDA = 0.5;
const DECAY = 1.6;
const CINE = MEDIDAS.cine;
const MIN = new Vector3(Math.min(-MEDIDAS.anchoX / 2 - MEDIDAS.pared - ABSIDE.radio, CAPILLA.x0) - 0.5, -0.5, Math.min(-MEDIDAS.fondoZ / 2, CAPILLA.z0, AJEDREZ.z0) - 0.5);
const MAX = new Vector3(CINE.x1 + 0.5, MEDIDAS.nave.arranque + MEDIDAS.nave.flecha + 0.5, MEDIDAS.fondoZ / 2 + 0.5);

/** La misma caída con la distancia que usa three.js en sus luces puntuales. */
export function caida(d: number, alcance: number): number {
  let f = 1 / Math.max(Math.pow(d, DECAY), 0.01);
  if (alcance > 0) {
    const s = Math.min(Math.max(1 - Math.pow(d / alcance, 4), 0), 1);
    f *= s * s;
  }
  return f;
}

/** Luz fija en un punto: [suma de luz × dirección (x, y, z), suma de luz]. */
export function luzEn(x: number, y: number, z: number, luces = iluminacion().luces): [number, number, number, number] {
  let rx = 0;
  let ry = 0;
  let rz = 0;
  let a = 0;
  for (const l of luces) {
    const dx = l.pos[0] - x;
    const dy = l.pos[1] - y;
    const dz = l.pos[2] - z;
    // Muy cerca de la lámpara la luz se dispararía: se trata como si estuviera a 35 cm.
    const d = Math.max(Math.hypot(dx, dy, dz), 0.35);
    const w = l.intensidad * caida(d, l.distancia);
    if (w <= 0) continue;
    const inv = 1 / Math.max(Math.hypot(dx, dy, dz), 1e-4);
    rx += w * dx * inv;
    ry += w * dy * inv;
    rz += w * dz * inv;
    a += w;
  }
  return [rx, ry, rz, a];
}

function crearRejilla(): Data3DTexture {
  const { luces } = iluminacion();
  const nx = Math.ceil((MAX.x - MIN.x) / CELDA);
  const ny = Math.ceil((MAX.y - MIN.y) / CELDA);
  const nz = Math.ceil((MAX.z - MIN.z) / CELDA);
  const datos = new Uint16Array(nx * ny * nz * 4);
  let i = 0;
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let u = 0; u < nx; u++) {
        const v = luzEn(MIN.x + (u + 0.5) * CELDA, MIN.y + (j + 0.5) * CELDA, MIN.z + (k + 0.5) * CELDA, luces);
        datos[i++] = DataUtils.toHalfFloat(v[0]);
        datos[i++] = DataUtils.toHalfFloat(v[1]);
        datos[i++] = DataUtils.toHalfFloat(v[2]);
        datos[i++] = DataUtils.toHalfFloat(v[3]);
      }
  const t = new Data3DTexture(datos, nx, ny, nz);
  t.format = RGBAFormat;
  t.type = HalfFloatType;
  t.minFilter = t.magFilter = LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  // El tamaño real de la rejilla (puede pasarse unos centímetros del edificio).
  MAX.set(MIN.x + nx * CELDA, MIN.y + ny * CELDA, MIN.z + nz * CELDA);
  return t;
}

/** Valores compartidos por todos los materiales: cambiar `fuerza` hace temblar toda la luz fija a la vez. */
export const LUZ_FIJA = {
  mapa: { value: null as Data3DTexture | null },
  min: { value: MIN },
  inv: { value: new Vector3() },
  color: { value: new Color('#ffc78a') },
  fuerza: { value: 1 },
};

interface Programa {
  uniforms: Record<string, { value: unknown }>;
  vertexShader: string;
  fragmentShader: string;
}

/** Añade la lectura de la rejilla a un material con luces (se llama al compilar su shader). */
export function luzFijaEnShader(shader: Programa) {
  if (!LUZ_FIJA.mapa.value) {
    LUZ_FIJA.mapa.value = crearRejilla();
    LUZ_FIJA.inv.value.set(1 / (MAX.x - MIN.x), 1 / (MAX.y - MIN.y), 1 / (MAX.z - MIN.z));
  }
  shader.uniforms.luzFijaMapa = LUZ_FIJA.mapa;
  shader.uniforms.luzFijaMin = LUZ_FIJA.min;
  shader.uniforms.luzFijaInv = LUZ_FIJA.inv;
  shader.uniforms.luzFijaColor = LUZ_FIJA.color;
  shader.uniforms.luzFijaFuerza = LUZ_FIJA.fuerza;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', 'varying vec3 vPosLuz;\n#include <common>').replace(
    '#include <project_vertex>',
    `#include <project_vertex>
    vec4 posLuz = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
      posLuz = instanceMatrix * posLuz;
    #endif
    vPosLuz = ( modelMatrix * posLuz ).xyz;`,
  );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `precision highp sampler3D;
      uniform sampler3D luzFijaMapa;
      uniform vec3 luzFijaMin;
      uniform vec3 luzFijaInv;
      uniform vec3 luzFijaColor;
      uniform float luzFijaFuerza;
      varying vec3 vPosLuz;
      #include <common>`,
    )
    .replace(
      '#include <lights_fragment_begin>',
      `#include <lights_fragment_begin>
      // Cuánto se ve el reflejo de la sala aquí: a oscuras, casi nada.
      float luzFijaEntorno = 1.0;
      #if defined( RE_IndirectDiffuse )
      {
        vec4 lf = texture( luzFijaMapa, ( vPosLuz - luzFijaMin ) * luzFijaInv );
        vec3 nMundo = inverseTransformDirection( normal, viewMatrix );
        // Cuánto «viene de un solo lado» la luz: 1 = una lámpara, 0 = repartida alrededor.
        float unLado = length( lf.rgb ) / max( lf.a, 1e-4 );
        float e = max( dot( nMundo, lf.rgb ), 0.0 ) + 0.25 * ( 1.0 - unLado ) * lf.a;
        irradiance += luzFijaColor * ( e * luzFijaFuerza );
        #ifdef STANDARD
          // Material físico: además del sombreado mate, el brillo de la luz fija,
          // como si toda viniera de su dirección media (misma cuenta que una luz de three.js).
          float haciaUnLado = length( lf.rgb );
          if ( haciaUnLado > 1e-4 ) {
            vec3 dirLuz = normalize( ( viewMatrix * vec4( lf.rgb, 0.0 ) ).xyz );
            vec3 llega = luzFijaColor * ( haciaUnLado * saturate( dot( geometryNormal, dirLuz ) ) * luzFijaFuerza );
            reflectedLight.directSpecular += llega * BRDF_GGX( dirLuz, geometryViewDir, geometryNormal, material ) * material.multiScatteringCompensation;
          }
          luzFijaEntorno = clamp( lf.a * 0.7, 0.06, 1.0 );
        #endif
      }
      #endif`,
    )
    .replace(
      '#include <lights_fragment_maps>',
      `#include <lights_fragment_maps>
      #if defined( STANDARD ) && defined( USE_ENVMAP )
        // De la foto de la sala solo se quiere el reflejo: la luz ambiente ya está puesta a mano.
        radiance *= luzFijaEntorno;
        iblIrradiance = vec3( 0.0 );
      #endif`,
    );
}

let instalada = false;
/**
 * Hace que TODOS los materiales con luces (mate y físicos) lean la rejilla, sin tener que
 * tocarlos uno a uno. Los que ya parchean su shader (los libros) llaman ellos
 * mismos a `luzFijaEnShader`.
 */
export function instalarLuzFija() {
  if (instalada) return;
  instalada = true;
  MeshLambertMaterial.prototype.onBeforeCompile = function (shader) {
    luzFijaEnShader(shader);
  };
  MeshStandardMaterial.prototype.onBeforeCompile = function (shader) {
    luzFijaEnShader(shader);
  };
}
