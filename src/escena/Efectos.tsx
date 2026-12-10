import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, HalfFloatType, type Points, Vector2, WebGLRenderTarget } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { halo } from './texturas';

/** Viñeta (bordes más oscuros) y un grano muy leve, como de película. */
const VINETA = {
  uniforms: { tDiffuse: { value: null }, tiempo: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float tiempo;
    varying vec2 vUv;
    float azar(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float d = distance(vUv, vec2(0.5));
      c.rgb *= mix(1.0, 0.42, smoothstep(0.32, 0.86, d));
      c.rgb += (azar(vUv * 913.0 + tiempo) - 0.5) * 0.022;
      gl_FragColor = c;
    }`,
};

/**
 * Postprocesado (solo en calidad alta): resplandor de llamas y pantalla,
 * viñeta y grano. Usa los pases que trae three.js; sustituye al dibujado
 * normal de react-three-fiber (por eso el `useFrame` con prioridad 1).
 */
export function Efectos() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const vineta = useRef<ShaderPass | null>(null);

  const composer = useMemo(() => {
    const destino = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
    const c = new EffectComposer(gl, destino);
    c.addPass(new RenderPass(scene, camera));
    c.addPass(new UnrealBloomPass(new Vector2(256, 256), 0.38, 0.55, 1.0));
    const v = new ShaderPass(VINETA);
    vineta.current = v;
    c.addPass(v);
    c.addPass(new OutputPass());
    return c;
  }, [gl, scene, camera]);

  useEffect(() => {
    composer.setPixelRatio(dpr);
    composer.setSize(size.width, size.height);
  }, [composer, size, dpr]);
  useEffect(() => () => composer.dispose(), [composer]);

  // gl.info se pondría a cero en cada pase: se reinicia a mano una vez por fotograma para que las métricas cuenten todo.
  useEffect(() => {
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = true;
    };
  }, [gl]);

  useFrame(({ clock }) => {
    gl.info.reset();
    if (vineta.current) vineta.current.uniforms.tiempo.value = clock.elapsedTime % 10;
    composer.render();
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
