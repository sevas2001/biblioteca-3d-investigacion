#!/usr/bin/env node
// Genera public/catalogo-ejemplo.json con archivos inventados (no existen en disco).
// Sirve para ver la biblioteca sin catalogar carpetas reales. Es determinista.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { idElemento, extensionDe, VERSION_CATALOGO } from './catalogo-lib.mjs';

const raizProyecto = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let semilla = 20261210;
const azar = () => ((semilla = (semilla * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const elegir = (lista) => lista[Math.floor(azar() * lista.length)];

const plan = {
  Apuntes: { sub: ['Física', 'Matemáticas', 'Estadística', 'Inglés'], ext: ['pdf', 'pdf', 'md', 'docx', 'txt', 'tex'], n: 180 },
  Proyectos: { sub: ['web', 'web/src', 'analisis', 'scripts'], ext: ['ts', 'tsx', 'py', 'json', 'md', 'csv', 'ipynb', 'css'], n: 220 },
  Fotos: { sub: ['2024', '2025', '2026/verano'], ext: ['jpg', 'jpg', 'png', 'heic', 'webp'], n: 160 },
  Musica: { sub: ['', 'Directos'], ext: ['mp3', 'flac', 'm4a'], n: 70 },
  Documentos: { sub: ['', 'Trabajo', 'Facturas de ejemplo'], ext: ['pdf', 'xlsx', 'docx', 'pptx', 'zip', 'odt'], n: 90 },
  Videos: { sub: [''], ext: ['mp4', 'mkv', 'webm', 'mov'], n: 25 },
};
const palabras = ['tema', 'resumen', 'practica', 'informe', 'notas', 'borrador', 'final', 'datos', 'grafica', 'clase', 'ejercicios', 'version', 'copia', 'escena', 'paisaje', 'retrato', 'cancion', 'directo', 'plantilla', 'modelo'];
const tamanoPorExt = { pdf: 2e6, md: 6e3, docx: 8e4, txt: 4e3, tex: 2e4, ts: 5e3, tsx: 6e3, py: 7e3, json: 3e4, csv: 4e5, ipynb: 3e5, css: 4e3, jpg: 3e6, png: 1.5e6, heic: 2e6, webp: 4e5, mp3: 6e6, flac: 3e7, m4a: 5e6, xlsx: 1e5, pptx: 4e6, zip: 5e7, odt: 5e4, mp4: 7e8, mkv: 1.4e9, webm: 2e8, mov: 9e8 };

const fuente = { id: 'ejemplo0', tipo: 'carpeta', nombre: 'Ejemplo' };
const elementos = [];
const usados = new Set();
const base = Date.UTC(2023, 0, 1);
for (const [carpeta, { sub, ext, n }] of Object.entries(plan)) {
  for (let i = 0; i < n; i++) {
    const s = elegir(sub);
    const e = elegir(ext);
    let nombre;
    do nombre = `${elegir(palabras)}-${elegir(palabras)}-${String(Math.floor(azar() * 100)).padStart(2, '0')}.${e}`;
    while (usados.has(`${carpeta}/${s}/${nombre}`));
    usados.add(`${carpeta}/${s}/${nombre}`);
    const dirRel = s ? `${carpeta}/${s}` : carpeta;
    const rel = `${dirRel}/${nombre}`;
    const t = base + Math.floor(azar() * 3.4 * 365 * 864e5);
    elementos.push({
      id: idElemento(fuente.id, rel),
      fuente: fuente.id,
      tipo: 'archivo',
      nombre,
      extension: extensionDe(nombre),
      rutaRelativa: rel,
      carpeta: dirRel,
      tamano: Math.round((tamanoPorExt[e] ?? 1e5) * (0.2 + azar() * 1.8)),
      modificado: new Date(t).toISOString(),
    });
  }
}
elementos.sort((a, b) => a.rutaRelativa.localeCompare(b.rutaRelativa, 'es'));
const catalogo = { version: VERSION_CATALOGO, generado: '2026-12-10T00:00:00.000Z', ejemplo: true, fuentes: [fuente], elementos };
const salida = path.join(raizProyecto, 'public', 'catalogo-ejemplo.json');
await fs.writeFile(salida, JSON.stringify(catalogo), 'utf8');
console.log(`Escrito ${salida}: ${elementos.length} archivos inventados.`);
