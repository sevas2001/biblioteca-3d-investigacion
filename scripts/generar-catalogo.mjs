#!/usr/bin/env node
// Uso:
//   npm run catalogo                      → regenera el catálogo con las carpetas ya configuradas
//   npm run catalogo -- <carpeta> [...]   → sustituye las carpetas configuradas por estas y regenera
//   npm run catalogo -- --max 8000        → cambia el máximo de archivos
// Las carpetas se guardan en biblioteca.config.json (también se pueden elegir desde la portada).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { guardarConfig, leerConfig, motivoRechazo, regenerarDesdeConfig } from './catalogo-lib.mjs';

const raizProyecto = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const carpetas = [];
let maximo;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--max') maximo = Number(args[++i]);
  else if (a === '--ayuda' || a === '-h') {
    console.log('Uso: npm run catalogo [-- <carpeta> [<carpeta> ...]] [--max 5000]');
    process.exit(0);
  } else carpetas.push(a);
}
if (maximo !== undefined && (!Number.isFinite(maximo) || maximo < 1)) {
  console.error('--max debe ser un número positivo.');
  process.exit(1);
}

const config = await leerConfig(raizProyecto);
if (carpetas.length) {
  for (const c of carpetas) {
    const motivo = await motivoRechazo(path.resolve(c));
    if (motivo) {
      console.error(`${c}: ${motivo}`);
      console.error('Escribe la ruta real de una carpeta tuya, por ejemplo: npm run catalogo -- "C:\\Users\\tu-nombre\\Documents"');
      process.exit(1);
    }
  }
  config.carpetas = carpetas;
}
if (maximo !== undefined) config.maximo = maximo;
if (!config.carpetas.length) {
  console.error('No hay carpetas configuradas. Elígelas en la portada de la biblioteca o pásalas aquí: npm run catalogo -- "C:\\ruta\\real"');
  process.exit(1);
}
await guardarConfig(raizProyecto, config);
const r = await regenerarDesdeConfig(raizProyecto, (m) => console.warn(`Aviso: ${m}`));
console.log(`Catálogo actualizado: ${r.archivos} archivos de ${r.carpetas.length} carpeta(s).`);
