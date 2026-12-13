# Plan de la noche (2026-12-10): primer prototipo de la biblioteca 3D

Rama: `app/prototipo-biblioteca` (sale de `main`). La PR #1 de investigación no se toca salvo la corrección de textos pedida, y no se fusiona.

## Objetivo
Un prototipo que se pueda abrir en el navegador del ordenador, recorrer en primera persona por un edificio con dos plantas unidas por una escalera, ver los archivos de unas carpetas como libros en estanterías y abrir cada libro para ver su información, su documentación y lo que se puede hacer según su tipo.

## Pasos
1. **Proyecto base.** Vite + React + TypeScript; three, @react-three/fiber, @react-three/drei, bvhecctrl. Scripts `dev`, `build`, `test`, `catalogo`.
2. **Catálogo JSON.** Esquema común (`src/catalogo/esquema.ts`) pensado para carpetas ahora y películas de Jellyfin después. Script Node `scripts/generar-catalogo.mjs <carpeta> [...]` que recorre carpetas y escribe `catalogo/catalogo.json` (ignorado por git: contiene rutas privadas). Catálogo de ejemplo con datos inventados en `public/catalogo-ejemplo.json`.
3. **Tipos de archivo.** Registro extensión → categoría, color, descripción del formato y acciones posibles (vista previa de texto, imagen, PDF, audio, vídeo; copiar ruta; descargar).
4. **Servidor local de archivos.** Middleware de Vite solo en `localhost` que sirve el contenido de un archivo por su `id` del catálogo (nunca por ruta), para la vista previa.
5. **Escena.** Edificio: planta baja, entreplanta, escalera con barandilla, estanterías agrupadas por carpeta con rótulo. Libros en un único `InstancedMesh` (color por tipo). Paredes y estanterías con pocas mallas.
6. **Personaje.** BVHEcctrl con `StaticCollider` para el edificio; cámara en primera persona con `PointerLockControls`; WASD relativo a la mirada.
7. **Interacción.** Retícula central; clic o E sobre un libro abre la ficha (información, documentación del tipo, acciones). Esc la cierra.
8. **Lista accesible.** Modo lista (tecla L o botón) con búsqueda y filtro por carpeta y tipo; abre la misma ficha.
9. **Métricas.** Panel F3 con fps, draw calls, triángulos y número de libros.
10. **Verificación.** `npm run build` sin errores, tests (vitest) del catálogo, los tipos y la distribución, y ejecución en el navegador: carga sin errores en consola, draw calls medidas, el personaje sube la escalera (probado con teclas simuladas y la posición expuesta en modo depuración).
11. **Documentación.** `README.md` (cómo usarlo), `docs/DECISIONES.md` (dudas decididas por mí, para revisar), commit y subida de la rama (sin PR ni fusión).

## Condición de terminado
Todo esto se cumple a la vez:
- `npm run build` y `npm test` terminan sin errores.
- En el navegador, con el catálogo de ejemplo y con uno generado desde una carpeta real de prueba, la escena carga sin errores en consola y muestra los libros.
- La ficha de un libro se abre desde la escena y desde la lista, con información, documentación del tipo y acciones.
- Hay una medida de draw calls apuntada en `docs/DECISIONES.md`.
- Se ha intentado subir la escalera con el controlador y el resultado (sube o no) está apuntado.
- `README.md` y `docs/DECISIONES.md` escritos; rama confirmada y subida.

## Fuera de alcance esta noche
Jellyfin (la sala de cine con vídeos locales se hizo en la segunda tanda, ver docs/DECISIONES.md), colocar libros a mano (idea de Reggente 2019), minimapa, modelos 3D externos.
