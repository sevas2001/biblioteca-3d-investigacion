import { describe, expect, it } from 'vitest';
import { esIntegrada } from '../grafica';
import { caida, luzEn } from './luzFija';
import { iluminacion } from './planos';

describe('luz fija ya calculada', () => {
  it('la caída con la distancia baja al alejarse y se anula en el alcance', () => {
    expect(caida(1, 10)).toBeGreaterThan(caida(2, 10));
    expect(caida(10, 10)).toBe(0);
    expect(caida(12, 10)).toBe(0);
  });

  it('con una sola lámpara, la luz viene toda de su dirección', () => {
    const una = [{ pos: [0, 5, 0] as [number, number, number], intensidad: 10, distancia: 20 }];
    const [x, y, z, a] = luzEn(0, 0, 0, una);
    expect(x).toBeCloseTo(0);
    expect(z).toBeCloseTo(0);
    expect(y).toBeCloseTo(a); // toda hacia arriba
    expect(a).toBeCloseTo(10 * caida(5, 20));
  });

  it('dos lámparas iguales y opuestas se anulan en dirección pero suman en cantidad', () => {
    const dos = [
      { pos: [3, 0, 0] as [number, number, number], intensidad: 10, distancia: 20 },
      { pos: [-3, 0, 0] as [number, number, number], intensidad: 10, distancia: 20 },
    ];
    const [x, y, z, a] = luzEn(0, 0, 0, dos);
    expect(Math.hypot(x, y, z)).toBeCloseTo(0);
    expect(a).toBeCloseTo(2 * 10 * caida(3, 20));
  });

  it('pegado a una lámpara no se dispara', () => {
    const l = iluminacion().luces[0];
    const [, , , a] = luzEn(l.pos[0], l.pos[1], l.pos[2]);
    expect(Number.isFinite(a)).toBe(true);
    expect(a).toBeLessThan(60000); // cabe en la textura de media precisión
  });

  it('hay luz en la sala y casi nada lejos de toda lámpara', () => {
    expect(luzEn(0, 1.5, 5)[3]).toBeGreaterThan(0.5);
    expect(luzEn(200, 1.5, 200)[3]).toBe(0);
  });
});

describe('reconocer la gráfica', () => {
  it('integradas', () => {
    expect(esIntegrada('Intel(R) UHD Graphics')).toBe(true);
    expect(esIntegrada('Intel(R) Iris(R) Xe Graphics')).toBe(true);
    expect(esIntegrada('AMD Radeon(TM) Graphics')).toBe(true);
  });
  it('dedicadas y desconocidas', () => {
    expect(esIntegrada('NVIDIA GeForce RTX 3060 Laptop GPU')).toBe(false);
    expect(esIntegrada('AMD Radeon RX 6600')).toBe(false);
    expect(esIntegrada('Intel(R) Arc(TM) A770 Graphics')).toBe(false);
    expect(esIntegrada('')).toBe(false);
  });
});

describe('la luz fija en los materiales físicos', () => {
  it('three.js sigue teniendo los puntos del shader donde se engancha', async () => {
    const { ShaderChunk, ShaderLib } = await import('three');
    for (const lib of [ShaderLib.lambert, ShaderLib.physical]) {
      expect(lib.vertexShader).toContain('#include <project_vertex>');
      expect(lib.fragmentShader).toContain('#include <lights_fragment_begin>');
      expect(lib.fragmentShader).toContain('#include <lights_fragment_maps>');
    }
    expect(ShaderLib.physical.fragmentShader).toContain('#define STANDARD');
    // Lo que usa el brillo de la luz fija y el reflejo de la sala.
    expect(ShaderChunk.lights_physical_pars_fragment).toContain('vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material )');
    expect(ShaderChunk.lights_physical_pars_fragment).toContain('multiScatteringCompensation');
    expect(ShaderChunk.lights_fragment_begin).toContain('vec3 radiance = vec3( 0.0 );');
    expect(ShaderChunk.lights_fragment_begin).toContain('vec3 iblIrradiance = vec3( 0.0 );');
  });
  it('el parche añade brillo y atenúa el reflejo solo en los materiales físicos', async () => {
    const { ShaderLib } = await import('three');
    const { luzFijaEnShader } = await import('./luzFija');
    const s = { uniforms: {}, vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader };
    luzFijaEnShader(s);
    expect(Object.keys(s.uniforms).sort()).toEqual(['luzFijaColor', 'luzFijaFuerza', 'luzFijaInv', 'luzFijaMapa', 'luzFijaMin']);
    expect(s.vertexShader).toContain('vPosLuz = ( modelMatrix * posLuz ).xyz;');
    expect(s.fragmentShader).toContain('reflectedLight.directSpecular += llega * BRDF_GGX');
    expect(s.fragmentShader).toContain('radiance *= luzFijaEntorno;');
    expect(s.fragmentShader.indexOf('#ifdef STANDARD')).toBeGreaterThan(0);
  });
});
