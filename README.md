# Biblioteca 3D

Biblioteca en 3D para el navegador del ordenador, de uso privado y local. Se recorre en primera persona, se sube por una escalera a una entreplanta y cada libro es un archivo de las carpetas que elijas. Al abrir un libro se ve su ficha: información del archivo, documentación del formato y lo que se puede hacer con él según su tipo.

La investigación previa está en la rama `investigacion/fuentes-pendientes` (PR #1).

## Requisitos

- Node.js 20 o superior (probado con 24.12).
- Un navegador de escritorio con WebGL 2 (probado en Edge/Chromium).

## Uso

```powershell
npm install
npm run dev
```

Abre <http://localhost:5180>. En la portada, en **Tus carpetas**, pulsa **Añadir carpeta…** (o pega la ruta) para elegir las carpetas cuyos archivos serán los libros. Sin carpetas se muestra un catálogo de ejemplo con 745 archivos inventados (se fuerza con `?ejemplo`); en ese modo no hay contenido que abrir.

- **Entrar**: captura el ratón. `W A S D` o flechas para andar, `Mayús` correr, `Espacio` saltar, ratón para mirar.
- **Abrir un libro**: apúntalo con la retícula (se ilumina y sale su nombre) y haz clic o pulsa `E`.
- **Cambiar un libro de estante**: en su ficha, **Cambiar de estante**. Lo llevas en la mano; apunta a la balda que quieras (se ilumina) y haz clic o pulsa `E` para dejarlo. `Q` lo devuelve a donde estaba. Se guarda; **Devolver a su sitio** (en la ficha, o en la portada para todos) lo deshace.
- **Farol en la mano**: alumbra lo que tienes cerca; `F` lo guarda o lo saca.
- **Sonido**: pasos según el suelo, abrir y cerrar un libro, dejarlo en una balda, pasar al libro de al lado (`←` `→` en la ficha) y crepitar de velas. Pasos y libros son grabaciones; las velas y el eco los genera el navegador. `N` lo silencia; el volumen está en la portada, en Ajustes.
- **Calidad gráfica**: Alta (sombras, resplandor y materiales físicos: mármol pulido, bronce metálico, reflejos de la sala) o Baja, en Ajustes de la portada o con `?calidad=alta|baja`. Sin elección guardada, empieza en Baja si el navegador usa una gráfica integrada. La resolución se ajusta sola para ir fluido.
- **Sala de cine**: tras el arco de la pared derecha de la planta baja. Apunta a la pantalla y pulsa `E` para elegir uno de los vídeos de tus carpetas. Paseando: `P` pausa, `,` y `.` saltan 10 s, `M` silencia. También se puede proyectar desde la ficha de un vídeo.
- **Jellyfin**: en la misma ventana del cine, abajo, se conecta con un servidor Jellyfin (dirección, usuario y contraseña) y se proyectan sus películas y episodios. Ver más abajo «Jellyfin».
- **Esc** suelta el ratón; **L** abre la lista (búsqueda y filtros, sin 3D); **F3** muestra las métricas (fps, milisegundos de gráfica, resolución, qué gráfica se usa, draw calls, triángulos).
- Parámetros de la URL: `?metricas` (panel abierto al empezar), `?escalera=peldanos` o `?escalera=rampa` (colisión de la escalera; por defecto rampa).

### El catálogo

Las carpetas elegidas se guardan en `biblioteca.config.json` y el catálogo en `catalogo/catalogo.json`. **Ninguno de los dos se sube a git** porque contienen tus rutas. El catálogo se regenera al arrancar el servidor, al añadir o quitar una carpeta, con el botón **Actualizar** y **solo, cuando añades, cambias o borras archivos en esas carpetas**: el servidor las vigila y la página abierta se pone al día en un par de segundos, sin recargar (sale un aviso arriba a la derecha).

**Vídeos nuevos.** Cuando llega un vídeo a una de tus carpetas (una descarga, una grabación de pantalla), aparece como libro y sale un aviso con el botón **Proyectar en el cine**; paseando, la tecla `V` hace lo mismo. En la cartelera del cine sale el primero, marcado «Nuevo». El aviso espera a que el archivo deje de crecer, y las descargas a medias (`.crdownload`, `.part`…) no se cuentan. Para que valga con lo que descargas, añade tu carpeta de Descargas marcando **coger solo los vídeos**: así no se llenan las estanterías con todo lo demás.

Los libros que cambias de estante a mano se guardan en `biblioteca.colocacion.json`, que tampoco se sube.

También desde la terminal: `npm run catalogo` (regenera con las carpetas guardadas) o `npm run catalogo -- <carpeta> [<carpeta>...] [--max 5000]` (sustituye las carpetas).

- Solo lee metadatos (nombre, tamaño, fechas). No abre el contenido.
- No sigue enlaces simbólicos. Ignora archivos ocultos, `node_modules`, `.git`, `__pycache__`, entornos virtuales, `desktop.ini` y `Thumbs.db`.

El formato del catálogo está en [src/catalogo/esquema.ts](src/catalogo/esquema.ts).

### Jellyfin

La página nunca habla con Jellyfin directamente: lo hace el servidor local ([servidor/jellyfin.ts](servidor/jellyfin.ts)). La contraseña se usa una sola vez para pedir una llave de acceso y no se guarda; la llave queda en `biblioteca.jellyfin.json`, **que no se sube a git**, y no llega al navegador. **Desconectar** avisa al servidor y borra ese archivo.

Se pide a Jellyfin el archivo original; si el navegador no sabe leerlo (pasa con algunos MKV o con HEVC), se pide una vez la versión que convierte el propio servidor a MP4. Las películas de Jellyfin salen en la cartelera del cine, no en las estanterías.

Las rutas usadas salen de la especificación oficial de Jellyfin y están listadas al principio de ese archivo. **No se ha probado con un servidor Jellyfin de verdad**, solo con uno falso que responde como dice la especificación. Si el servidor no usa https y está fuera de tu red, la contraseña viaja sin cifrar: la ventana avisa.

### Seguridad

El servidor local (`npm run dev` o `npm run preview`) solo escucha en `localhost` y solo entrega archivos que estén en el catálogo, buscándolos por id (nunca acepta una ruta). Comprueba que la ruta quede dentro de la carpeta catalogada. Los HTML y SVG se entregan con `Content-Security-Policy: sandbox`, así que no pueden ejecutar scripts. Los ejecutables no se ofrecen para descargar ni se abren nunca.

## Scripts

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo en el puerto 5180 |
| `npm run build` | Comprueba tipos y genera `dist/` |
| `npm run preview` | Sirve `dist/` en el puerto 5181, con el servidor de archivos |
| `npm test` | Tests (vitest): planos, distribución, colocación a mano, luz, sonidos, catálogo, servidor y Jellyfin |
| `npm run catalogo` | Genera el catálogo desde carpetas |
| `npm run ejemplo` | Regenera `public/catalogo-ejemplo.json` |

## Estructura

```
scripts/            generador del catálogo (Node) y del catálogo de ejemplo
servidor/           plugin de Vite que sirve el catálogo y los archivos, vigila las carpetas y habla con Jellyfin
src/catalogo/       esquema del catálogo, tipos de archivo, carga
src/escena/         planos del edificio, texturas, reparto de libros, componentes 3D
src/cine/           el proyector (<video> oculto) y el cliente de Jellyfin
src/sonido/         motor de sonido (grabaciones y síntesis)
src/ui/             portada, carpetas, ficha, cartelera y lista accesible
docs/DECISIONES.md  decisiones tomadas y lo que falta comprobar
```

## Tecnología

three.js 0.187 con WebGLRenderer, react-three-fiber 9, drei 10 y BVHEcctrl 0.0.18 para el personaje. La primera persona se monta a mano con `PointerLockControls`. Todos los libros son un único `InstancedMesh`. Vite 8 y TypeScript.


## Rendimiento

Si va lento, lo primero es mirar **qué gráfica usa el navegador** (sale en Ajustes de la portada y en el panel F3). En un portátil con dos gráficas, el navegador suele usar la integrada aunque haya una dedicada mucho más rápida; la portada avisa y dice cómo cambiarlo en Windows.

Lo que hace la aplicación para ir fluida:

- **Luz fija ya calculada** (`src/escena/luzFija.ts`): la luz de lámparas y candelabros se calcula una vez al arrancar y se guarda en una rejilla 3D; solo el farol y la pantalla del cine son luces en tiempo real.
- **Materiales según la calidad** (`src/escena/materiales.ts`): físicos en alta, mate en baja. Los reflejos salen de una foto en 360° del propio edificio que se saca al arrancar (`src/escena/Entorno.tsx`), no de calcular reflejos en cada fotograma.
- **Efectos en un solo pase grande** (`src/escena/Efectos.tsx`): el resplandor se calcula en copias pequeñas de la imagen.
- **Resolución que se ajusta sola**: si la gráfica no llega, se dibuja con menos píxeles (nunca menos de la mitad) y se vuelve a subir cuando sobra. `?res=fija` lo desactiva.
- En una gráfica integrada se quitan el antialias y el suavizado de la sombra.

Para medir: `node scripts/medir.mjs <carpetaPerfil>` abre Chrome sin ventana, entra en la biblioteca y devuelve los milisegundos de gráfica por fotograma (las opciones están al principio del archivo). Las medidas hechas están en [docs/DECISIONES.md](docs/DECISIONES.md).

## Piezas modeladas en Blender

El armario de rollos, la esfera armilar, los atriles, las escaleras de mano y los capiteles de palma salen de un guion de Blender, [scripts/blender/modelar.py](scripts/blender/modelar.py), que los exporta a `public/modelos/taller/`. Los `.glb` ya están en el repositorio: Blender solo hace falta para cambiarlos.

Para regenerarlos (con Blender 4.5 LTS; la ruta de `blender` depende de dónde lo tengas):

```
blender --background --python scripts/blender/modelar.py -- public/modelos/taller
```

Con una carpeta más al final, deja además una imagen de cada pieza para revisarla sin abrir Blender.

## Recursos de terceros

Las texturas de `public/texturas/` y los modelos de `public/modelos/` (estatuas, bustos, leones y vasijas) son de Poly Haven (CC0); las grabaciones de `public/sonidos/` son de Kenney (CC0). El detalle está en [public/texturas/LICENCIA.md](public/texturas/LICENCIA.md), [public/modelos/LICENCIA.md](public/modelos/LICENCIA.md) y [public/sonidos/LICENCIA.md](public/sonidos/LICENCIA.md). El resto de texturas se pinta por código.

## Licencia

MIT. Ver [LICENSE](LICENSE).

## Chess Room

Al fondo de la nave hay una sala de ajedrez para dos jugadores por turnos. Apunta a una pieza y pulsa clic o E para elegirla y otra vez para moverla; Z deshace y R empieza otra partida. Una pantalla en la pared muestra la partida y las jugadas.

## Jugar con más gente (red local)

En la portada, marca «Abrir la biblioteca a los equipos de mi red». Aparece la dirección que la otra persona tiene que escribir en su navegador (algo como `http://192.168.1.20:5180`), estando en la misma wifi. Entra como invitada: pasea, os veis y compartís la partida de ajedrez, pero no ve tus archivos ni puede cambiar nada. Desmarca la casilla para volver a dejarla solo en tu ordenador.
