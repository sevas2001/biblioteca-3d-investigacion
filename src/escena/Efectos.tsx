import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  type Camera,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  type Points,
  type Scene,
  ShaderMaterial,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { ALTA, GRAFICA, RESOLUCION_FIJA } from '../calidad';
import { halo } from './texturas';

const VERTICE = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** Se queda solo con lo que brilla más que el blanco (llamas, pantalla) y lo reduce a un cuarto de tamaño. */
const BRILLO = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 texel;
  varying vec2 vUv;
  vec3 brillo(vec2 uv) {
    vec3 c = texture2D(tDiffuse, uv).rgb;
    return c * smoothstep(1.0, 1.05, dot(c, vec3(0.299, 0.587, 0.114)));
  }
  void main() {
    vec3 s = brillo(vUv + texel * vec2(-1.0, -1.0)) + brillo(vUv + texel * vec2(1.0, -1.0)) + brillo(vUv + texel * vec2(-1.0, 1.0)) + brillo(vUv + texel * vec2(1.0, 1.0));
    gl_FragColor = vec4(min(s * 0.25, vec3(8.0)), 1.0);
  }`;

/** Desenfoque en una dirección (9 muestras con 5 lecturas). */
const DESENFOQUE = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 paso;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tDiffuse, vUv).rgb * 0.2270270270;
    c += (texture2D(tDiffuse, vUv + paso * 1.3846153846).rgb + texture2D(tDiffuse, vUv - paso * 1.3846153846).rgb) * 0.3162162162;
    c += (texture2D(tDiffuse, vUv + paso * 3.2307692308).rgb + texture2D(tDiffuse, vUv - paso * 3.2307692308).rgb) * 0.0702702703;
    gl_FragColor = vec4(c, 1.0);
  }`;

/** Un único pase a tamaño completo: suma el resplandor, viñeta, grano, tono y color de pantalla. */
const FINAL = /* glsl */ `
  uniform sampler2D tEscena;
  uniform sampler2D tB1;
  uniform sampler2D tB2;
  uniform sampler2D tB3;
  uniform float fuerza;
  uniform float tiempo;
  varying vec2 vUv;
  float azar(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec3 c = texture2D(tEscena, vUv).rgb;
    c += (texture2D(tB1, vUv).rgb + texture2D(tB2, vUv).rgb + texture2D(tB3, vUv).rgb) * fuerza;
    float d = distance(vUv, vec2(0.5));
    c *= mix(1.0, 0.42, smoothstep(0.32, 0.86, d));
    c += (azar(vUv * 913.0 + tiempo) - 0.5) * 0.022;
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/**
 * Postprocesado de la calidad alta: resplandor de llamas y pantalla, viñeta y grano.
 *
 * Está hecho a mano en vez de con los pases de three.js porque aquellos
 * recorrían la imagen entera cuatro veces con antialias; medido en una
 * gráfica integrada, eso solo costaba más que dibujar la biblioteca. Aquí la
 * escena se dibuja una vez, el resplandor se calcula en copias pequeñas (un
 * cuarto, un octavo y un dieciseisavo) y solo un pase recorre la imagen entera.
 */
function crearTubo(gl: WebGLRenderer) {
  const opciones = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false };
  // El antialias (4 muestras por píxel) es caro en una gráfica integrada: ahí se quita.
  const escena = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: GRAFICA.integrada ? 0 : 4 });
  const niveles = [0, 1, 2].map(() => [new WebGLRenderTarget(1, 1, opciones), new WebGLRenderTarget(1, 1, opciones)] as const);
  const brillo = new ShaderMaterial({ uniforms: { tDiffuse: { value: null }, texel: { value: new Vector2() } }, vertexShader: VERTICE, fragmentShader: BRILLO, toneMapped: false, depthTest: false, depthWrite: false });
  const desenfoque = new ShaderMaterial({ uniforms: { tDiffuse: { value: null }, paso: { value: new Vector2() } }, vertexShader: VERTICE, fragmentShader: DESENFOQUE, toneMapped: false, depthTest: false, depthWrite: false });
  const final = new ShaderMaterial({
    uniforms: { tEscena: { value: escena.texture }, tB1: { value: niveles[0][0].texture }, tB2: { value: niveles[1][0].texture }, tB3: { value: niveles[2][0].texture }, fuerza: { value: 0.38 }, tiempo: { value: 0 } },
    vertexShader: VERTICE,
    fragmentShader: FINAL,
    depthTest: false,
    depthWrite: false,
  });
  const cuadro = new FullScreenQuad(brillo);
  const pasar = (material: ShaderMaterial, destino: WebGLRenderTarget | null) => {
    cuadro.material = material;
    gl.setRenderTarget(destino);
    cuadro.render(gl);
  };
  return {
    tamano(ancho: number, alto: number) {
      escena.setSize(ancho, alto);
      niveles.forEach(([a, b], i) => {
        const w = Math.max(1, Math.round(ancho / (4 << i)));
        const h = Math.max(1, Math.round(alto / (4 << i)));
        a.setSize(w, h);
        b.setSize(w, h);
      });
    },
    /** Prepara los shaders de toda la escena tal como se van a usar aquí (dibujando sobre `escena`). */
    preparar(scene: Scene, camera: Camera) {
      gl.setRenderTarget(escena);
      const listo = gl.compileAsync(scene, camera);
      gl.setRenderTarget(null);
      return listo;
    },
    dibujar(scene: Scene, camera: Camera, tiempo: number) {
      gl.setRenderTarget(escena);
      gl.render(scene, camera);
      // Lo que brilla, a un cuarto de tamaño.
      brillo.uniforms.tDiffuse.value = escena.texture;
      brillo.uniforms.texel.value.set(1 / escena.width, 1 / escena.height);
      pasar(brillo, niveles[0][0]);
      // Cada nivel: desenfoque horizontal (leyendo del nivel anterior) y vertical.
      let origen = niveles[0][0];
      for (const [a, b] of niveles) {
        desenfoque.uniforms.tDiffuse.value = origen.texture;
        desenfoque.uniforms.paso.value.set(1 / a.width, 0);
        pasar(desenfoque, b);
        desenfoque.uniforms.tDiffuse.value = b.texture;
        desenfoque.uniforms.paso.value.set(0, 1 / a.height);
        pasar(desenfoque, a);
        origen = a;
      }
      final.uniforms.tiempo.value = tiempo % 10;
      pasar(final, null);
    },
    liberar() {
      escena.dispose();
      niveles.flat().forEach((t) => t.dispose());
      brillo.dispose();
      desenfoque.dispose();
      final.dispose();
      cuadro.dispose();
    },
  };
}

/**
 * Cronómetro de la gráfica: cuántos milisegundos tarda de verdad en dibujar
 * un fotograma (no cuánto pasa entre dos, que depende de la pantalla). No
 * todos los navegadores lo ofrecen; entonces `ms` se queda en 0.
 */
function crearReloj(gl: WebGLRenderer) {
  const c = gl.getContext() as WebGL2RenderingContext;
  const ext = typeof c.createQuery === 'function' ? c.getExtension('EXT_disjoint_timer_query_webgl2') : null;
  const pendientes: WebGLQuery[] = [];
  let activa: WebGLQuery | null = null;
  let ms = 0;
  return {
    get ms() {
      return ms;
    },
    inicio() {
      if (!ext) return;
      while (pendientes.length && c.getQueryParameter(pendientes[0], c.QUERY_RESULT_AVAILABLE)) {
        const q = pendientes.shift()!;
        if (!c.getParameter(ext.GPU_DISJOINT_EXT)) {
          const v = (c.getQueryParameter(q, c.QUERY_RESULT) as number) / 1e6;
          ms = ms ? ms * 0.85 + v * 0.15 : v;
        }
        c.deleteQuery(q);
      }
      if (pendientes.length > 4) return;
      activa = c.createQuery();
      if (activa) c.beginQuery(ext.TIME_ELAPSED_EXT, activa);
    },
    fin() {
      if (!ext || !activa) return;
      c.endQuery(ext.TIME_ELAPSED_EXT);
      pendientes.push(activa);
      activa = null;
    },
    olvidar() {
      ms = 0;
    },
  };
}

/** Lo que mide el dibujado, para el panel de métricas (F3). */
export const DIBUJO = { gpuMs: 0, escala: 1 };

/** Milisegundos de gráfica por fotograma que se buscan: deja margen para ir a 60 fps. */
const OBJETIVO_MS = 12.5;
const ESCALA_MIN = 0.5;

/**
 * Dibuja cada fotograma (con efectos en calidad alta) y ajusta sola la
 * resolución, como hacen los juegos: si la gráfica no llega, se dibuja con
 * menos píxeles y se estira; cuando sobra, se vuelve a subir. Nunca baja de
 * la mitad ni sube de la resolución de la pantalla.
 */
export function Dibujo() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const setDpr = useThree((s) => s.setDpr);
  const tubo = useMemo(() => (ALTA ? crearTubo(gl) : null), [gl]);
  const reloj = useMemo(() => crearReloj(gl), [gl]);
  const base = useMemo(() => Math.min(Math.max(window.devicePixelRatio || 1, 1), 1.5), []);
  const ctl = useRef({ t: 0, espera: 2, intervalo: 0, buenos: 0, techo: 1, subio: 0 });

  useEffect(() => {
    const v = gl.getDrawingBufferSize(new Vector2());
    tubo?.tamano(v.x, v.y);
  }, [gl, tubo, size, dpr]);
  useEffect(() => () => tubo?.liberar(), [tubo]);

  // Los shaders se preparan todos al cargar, también los de lo que aún no se ve: si no, la primera vez que
  // se mira hacia cada sitio la imagen se queda parada mientras se compilan. Se repite cuando han llegado
  // las texturas y la foto de la sala (Entorno.tsx), que cambian los materiales.
  useEffect(() => {
    const preparar = () => void (tubo ? tubo.preparar(scene, camera) : gl.compileAsync(scene, camera)).catch(() => {});
    const relojes = [600, 2500, 4500, 7500].map((ms) => setTimeout(preparar, ms));
    return () => relojes.forEach(clearTimeout);
  }, [gl, tubo, scene, camera]);

  // gl.info se pondría a cero en cada pase: se reinicia a mano una vez por fotograma para que las métricas cuenten todo.
  useEffect(() => {
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = true;
    };
  }, [gl]);

  useFrame(({ clock }, delta) => {
    gl.info.reset();
    reloj.inicio();
    if (tubo) tubo.dibujar(scene, camera, clock.elapsedTime);
    else gl.render(scene, camera);
    reloj.fin();
    DIBUJO.gpuMs = reloj.ms;

    // --- Resolución que se ajusta sola ---
    if (RESOLUCION_FIJA || delta > 0.25) return; // pestaña en segundo plano o un tirón suelto: no cuenta
    const c = ctl.current;
    c.intervalo = c.intervalo ? c.intervalo * 0.9 + delta * 100 : delta * 1000;
    c.subio += delta;
    if (c.espera > 0) {
      c.espera -= delta;
      return;
    }
    c.t += delta;
    if (c.t < 0.5) return;
    c.t = 0;
    let nueva = DIBUJO.escala;
    if (reloj.ms > 0) {
      // Con cronómetro de gráfica: se sabe cuánto sobra o falta.
      if (reloj.ms > OBJETIVO_MS * 1.15) nueva *= Math.sqrt(OBJETIVO_MS / reloj.ms);
      else if (reloj.ms < OBJETIVO_MS * 0.6 && nueva < 1) nueva = Math.min(nueva * Math.sqrt((OBJETIVO_MS * 0.85) / reloj.ms), nueva + 0.15);
    } else if (c.intervalo > 21) {
      // Sin cronómetro: solo se ve si va lento…
      nueva *= Math.sqrt(16.7 / c.intervalo);
      c.buenos = 0;
      // …y si acababa de subir, esa resolución era demasiado: no volver a probarla en un rato.
      if (c.subio < 4) c.techo = nueva;
    } else if (c.intervalo < 17.5 && nueva < c.techo) {
      // …y para saber si sobra hay que probar a subir tras unos segundos buenos.
      if (++c.buenos >= 6) {
        nueva += 0.1;
        c.buenos = 0;
        c.subio = 0;
      }
    }
    if (c.subio > 60) c.techo = 1;
    nueva = Math.min(1, Math.max(ESCALA_MIN, Math.round(nueva * 20) / 20));
    if (nueva !== DIBUJO.escala) {
      DIBUJO.escala = nueva;
      setDpr(base * nueva);
      c.espera = 1;
      c.intervalo = 0;
      reloj.olvidar();
    }
  }, 1);
  return null;
}

const N_POLVO = 420;

/** Motas de polvo que flotan despacio en la sala principal. */
export function Polvo() {
  const ref = useRef<Points>(null);
  const { geometria, base } = useMemo(() => {
    const p = new Float32Array(N_POLVO * 3);
    for (let i = 0; i < N_POLVO; i++) {
      p[i * 3] = (Math.random() - 0.5) * 22;
      p[i * 3 + 1] = 0.3 + Math.random() * 17;
      p[i * 3 + 2] = -9 + Math.random() * 19;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(p.slice(), 3));
    return { geometria: g, base: p };
  }, []);
  const textura = useMemo(halo, []);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const t = clock.elapsedTime;
    const pos = m.geometry.getAttribute('position') as Float32BufferAttribute;
    for (let i = 0; i < N_POLVO; i++) {
      const k = i * 1.618;
      pos.setXYZ(i, base[i * 3] + Math.sin(t * 0.11 + k) * 0.5, base[i * 3 + 1] + Math.sin(t * 0.07 + k * 2.1) * 0.35, base[i * 3 + 2] + Math.cos(t * 0.09 + k * 1.3) * 0.5);
    }
    pos.needsUpdate = true;
  });
  return (
    <points ref={ref} geometry={geometria} frustumCulled={false}>
      <pointsMaterial map={textura} size={0.035} sizeAttenuation transparent opacity={0.3} depthWrite={false} blending={AdditiveBlending} color="#ffcf90" />
    </points>
  );
}
