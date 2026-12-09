# Biblioteca 3D

Biblioteca en 3D para el navegador del ordenador, de uso privado y local. Se recorre en primera persona, se sube por una escalera a una entreplanta y cada libro es un archivo de las carpetas que elijas. Al abrir un libro se ve su ficha: información del archivo, documentación del formato y lo que se puede hacer con él según su tipo.

La investigación previa está en la rama `investigacion/fuentes-pendientes` (PR #1).

## Requisitos

- Node.js 20 o superior (probado con 24.12).
- Un navegador de escritorio con WebGL 2 (probado en Edge/Chromium).

## Uso

```powershell
npm install
npm run catalogo -- "C:\ruta\a\una\carpeta" "C:\otra\carpeta"
npm run dev
```

Abre <http://localhost:5180>. Sin catálogo propio se muestra uno de ejemplo con 745 archivos inventados (se fuerza con `?ejemplo`).

- **Entrar**: captura el ratón. `W A S D` o flechas para andar, `Mayús` correr, `Espacio` saltar, ratón para mirar.
- **Abrir un libro**: apúntalo con la retícula (se ilumina y sale su nombre) y haz clic o pulsa `E`.
- **Esc** suelta el ratón; **L** abre la lista (búsqueda y filtros, sin 3D); **F3** muestra las métricas (fps, draw calls, triángulos).
- Parámetros de la URL: `?metricas` (panel abierto al empezar), `?escalera=peldanos` o `?escalera=rampa` (colisión de la escalera; por defecto rampa).

### El catálogo

`npm run catalogo -- <carpeta> [<carpeta>...] [--max 5000] [--ocultos] [--salida ruta.json]`

- Solo lee metadatos (nombre, tamaño, fechas). No abre el contenido.
- No sigue enlaces simbólicos. Ignora archivos ocultos (salvo `--ocultos`), `node_modules`, `.git`, `__pycache__`, entornos virtuales, `desktop.ini` y `Thumbs.db`.
- Escribe `catalogo/catalogo.json`, que **no se sube a git** porque contiene tus rutas.
- Para actualizar la biblioteca, vuelve a ejecutarlo y recarga la página.

El formato del catálogo está en [src/catalogo/esquema.ts](src/catalogo/esquema.ts). Está pensado para que más adelante entren películas de Jellyfin como otra fuente.

### Seguridad

El servidor local (`npm run dev` o `npm run preview`) solo escucha en `localhost` y solo entrega archivos que estén en el catálogo, buscándolos por id (nunca acepta una ruta). Comprueba que la ruta quede dentro de la carpeta catalogada. Los HTML y SVG se entregan con `Content-Security-Policy: sandbox`, así que no pueden ejecutar scripts. Los ejecutables no se ofrecen para descargar ni se abren nunca.

## Scripts

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo en el puerto 5180 |
| `npm run build` | Comprueba tipos y genera `dist/` |
| `npm run preview` | Sirve `dist/` en el puerto 5181, con el servidor de archivos |
| `npm test` | Tests (vitest): planos, distribución, catálogo, tipos y servidor |
| `npm run catalogo` | Genera el catálogo desde carpetas |
| `npm run ejemplo` | Regenera `public/catalogo-ejemplo.json` |

## Estructura

```
scripts/            generador del catálogo (Node) y del catálogo de ejemplo
servidor/           plugin de Vite que sirve el catálogo y los archivos
src/catalogo/       esquema del catálogo, tipos de archivo, carga
src/escena/         planos del edificio, reparto de libros, componentes 3D
src/ui/             portada, ficha y lista accesible
docs/DECISIONES.md  decisiones tomadas y lo que falta comprobar
```

## Tecnología

three.js 0.187 con WebGLRenderer, react-three-fiber 9, drei 10 y BVHEcctrl 0.0.18 para el personaje. La primera persona se monta a mano con `PointerLockControls`. Todos los libros son un único `InstancedMesh`. Vite 8 y TypeScript.

## Licencia

MIT. Ver [LICENSE](LICENSE).
