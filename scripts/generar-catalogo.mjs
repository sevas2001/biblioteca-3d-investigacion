#!/usr/bin/env node
// Uso: npm run catalogo -- <carpeta> [<carpeta> ...] [--max 5000] [--ocultos] [--salida catalogo/catalogo.json]
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { construirCatalogo } from './catalogo-lib.mjs';

const raizProyecto = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const carpetas = [];
let maximo = 5000;
let ocultos = false;
let salida = path.join(raizProyecto, 'catalogo', 'catalogo.json');

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--max') maximo = Number(args[++i]);
  else if (a === '--ocultos') ocultos = true;
  else if (a === '--salida') salida = path.resolve(args[++i]);
  else if (a === '--ayuda' || a === '-h') {
    console.log('Uso: npm run catalogo -- <carpeta> [<carpeta> ...] [--max 5000] [--ocultos] [--salida ruta.json]');
    process.exit(0);
  } else carpetas.push(a);
}

if (!carpetas.length) {
  console.error('Indica al menos una carpeta. Ejemplo: npm run catalogo -- "C:\\Users\\yo\\Documentos\\Apuntes"');
  process.exit(1);
}
if (!Number.isFinite(maximo) || maximo < 1) {
  console.error('--max debe ser un número positivo.');
  process.exit(1);
}

const catalogo = await construirCatalogo(carpetas, { maximo, ocultos, avisar: (m) => console.warn(`Aviso: ${m}`) });
if (!catalogo.fuentes.length) {
  console.error('Ninguna de las carpetas indicadas existe.');
  process.exit(1);
}
await fs.mkdir(path.dirname(salida), { recursive: true });
await fs.writeFile(salida, JSON.stringify(catalogo, null, 1), 'utf8');
console.log(`Catálogo escrito en ${salida}: ${catalogo.elementos.length} archivos de ${catalogo.fuentes.length} carpeta(s).`);
