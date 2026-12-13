import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { archivosDe, GRABACIONES } from './sonido';

const carpeta = path.resolve(__dirname, '../../public/sonidos');
const familias = Object.keys(GRABACIONES) as (keyof typeof GRABACIONES)[];
const esperados = familias.flatMap(archivosDe);

describe('grabaciones de sonido', () => {
  it('cada grabación que pide el código está en public/sonidos y es un Ogg', () => {
    for (const a of esperados) {
      const ruta = path.join(carpeta, a);
      expect(existsSync(ruta), a).toBe(true);
      expect(readFileSync(ruta).subarray(0, 4).toString('latin1'), a).toBe('OggS');
    }
  });
  it('no hay grabaciones sueltas que el código no use', () => {
    const enDisco = readdirSync(carpeta).filter((f) => f.endsWith('.ogg'));
    expect(enDisco.sort()).toEqual([...esperados].sort());
  });
  it('la licencia de la carpeta nombra todas las familias', () => {
    const licencia = readFileSync(path.join(carpeta, 'LICENCIA.md'), 'utf8');
    expect(licencia).toContain('CC0');
    for (const f of familias) expect(licencia, f).toContain(f);
  });
});
