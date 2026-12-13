# Decisiones de la noche del 2026-12-10 (para revisar)

Durante la noche decidí yo las dudas que fueron saliendo. Aquí las tienes, junto con lo medido y lo que no se pudo comprobar. Cada punto se puede cambiar.

## Decisiones

1. **Lectura de carpetas: script de Node, no File System Access API.** Funciona en cualquier navegador (la API solo existe en Chromium). Saca el tamaño y las fechas sin pedir permiso carpeta a carpeta. Genera el mismo catálogo JSON que usarán Jellyfin y la escena. *(Actualizado en la segunda tanda: ya no hace falta la terminal; ver abajo.)*
2. **Servidor local de archivos** como plugin de Vite (solo en `dev` y `preview`). Sirve archivos por id del catálogo para la vista previa. Lleva cabeceras `nosniff` y `CSP sandbox` (salvo en PDF) y tiene tests de rutas fuera de la raíz. Sin servidor (por ejemplo, abriendo `dist/` como estático) solo carga el catálogo de ejemplo.
3. **«Qué se puede hacer» según el tipo:** leer texto y código (primeros 200 KB), ver imágenes, leer PDF, escuchar audio, ver vídeo, abrir en pestaña nueva, descargar una copia, copiar ruta y copiar nombre. Lo que **no** hice, a propósito: abrir con el programa del sistema ni ejecutar nada. Desde el navegador eso supone lanzar procesos del sistema y prefiero que lo decidas tú. Los `.exe`, `.msi`, `.dll` y `.apk` no se pueden ni descargar. Los HTML se muestran como código.
4. **«Documentación» del archivo** = documentación del formato: qué es, para qué sirve y con qué programas se abre. Hay unas 90 extensiones en [src/catalogo/tiposArchivo.ts](../src/catalogo/tiposArchivo.ts), con textos generales que escribí yo. Si te referías a otra cosa (por ejemplo, notas tuyas por archivo), dímelo.
5. **Agrupación:** una estantería temática por fuente y primera subcarpeta (por ejemplo, «Apuntes» o «Fotos»), con un rótulo encima. Dentro del grupo, orden por subcarpeta y luego por nombre. Cada grupo empieza en una estantería nueva.
6. **Reparto entre plantas:** cada grupo nuevo va a la planta menos ocupada en proporción, así que la entreplanta también tiene libros aunque haya pocos archivos. Al principio llenaba primero la planta baja, pero con cientos de archivos la escalera llevaba a estanterías vacías.
7. **Capacidad:** 56 estanterías (39 en la planta baja y 17 en la entreplanta; una menos desde que se abrió el arco del cine) de 5 baldas. Probado con 3.012 archivos sin que sobre ninguno. Si no caben empezando cada grupo en estantería nueva, se colocan seguidos. Lo que aun así no cabe solo sale en la lista, con aviso en la portada.
8. **Aspecto del libro:** el grosor crece con el logaritmo del tamaño del archivo; el alto y el fondo varían un poco según el id (estable). El color depende del tipo de archivo, con una leyenda en la portada.
9. **Escalera:** probé las dos colisiones con BVHEcctrl, con teclas simuladas y la posición leída en cada paso:
   - `rampa` (rampa invisible sobre los peldaños, 33,7°): sube de y=0,95 a y=4,95 en unos 3 s, a velocidad constante.
   - `peldanos` (peldaños reales de 20 cm de tabica y 30 de huella): **también sube** y baja, aunque más despacio (unos 4,5 s).
   - Por defecto dejo `rampa`, porque es más suave. Se cambia con `?escalera=peldanos`. Falta que lo pruebes con ratón para ver si los peldaños dan tirones a la cámara.
10. **Herramientas para diseñar el mundo:** de momento ninguna externa. Todo el edificio son cajas generadas por código, en [src/escena/planos.ts](../src/escena/planos.ts). Es fácil de probar, pesa poco y no necesita licencias. Para muebles o decoración, más adelante: **Blender** (gratuito) → exportar a **glTF (.glb)** → convertir a componente con `gltfjsx` (de pmndrs, el mismo ecosistema). Ojo con la incidencia #5 de BVHEcctrl con glb cuantizados: no comprimir con cuantización los modelos que colisionen.
11. **Rendimiento:** un único `InstancedMesh` para todos los libros. Todo el edificio y todas las estanterías van unidos en una geometría por material. Las colisiones usan una geometría aparte, simplificada (sin barrotes ni baldas). Los rótulos son texturas de canvas, sin fuentes descargadas.
12. **Licencia MIT**, para dejar abierta la puerta a publicarlo. No se ha copiado código de LinkWalk (GPL-2.0).
13. **Rama:** `app/prototipo-biblioteca`, que sale de `main`. La he subido a GitHub **sin abrir PR**. La PR #1 sigue sin fusionar.
14. **Corrección de la PR #1:** puse al día en `investigacion/fuentes-pendientes` el Resumen, los estados de los puntos 1, 3, 5 y 6, la tabla de impacto y la nota de capturas, y añadí el aviso de las capturas duplicadas. También actualicé la descripción de la PR. No hice ninguna comprobación nueva.
15. Renombré `edificio.ts` a `planos.ts` porque en Windows chocaba con `Edificio.tsx` (solo cambia la mayúscula).
16. Versiones instaladas (las últimas en npm hoy): three 0.187.0, @react-three/fiber 9.8.2, @react-three/drei 10.7.9, bvhecctrl 0.0.18, React 19.2, Vite 8.4, TypeScript 7.0, Vitest 5.1.

## Medidas (navegador del panel de Claude, Chromium, ventana de 800×600)

| Catálogo | Libros | Draw calls | Triángulos |
|---|---|---|---|
| Ejemplo | 745 | 14 (portada), 7 (cerca de una estantería) | 16,8 k |
| Carpetas de prueba | 3.012 | 18–28 según hacia dónde se mire | 43,7 k |

- La parte fija (edificio, estanterías y libros) son unas 7 draw calls. El resto son rótulos: uno por grupo visible.
- **Fps: sin medir de verdad.** El panel limita la animación a unos 30 fps porque no tiene el foco. Falta medirlo en tu navegador con F3.
- La lista con 3.012 archivos tarda unos 150 ms en abrirse (pinta 200 filas y luego «Mostrar más»).

## Comprobado

- `npm run build` y `npm test` (22 tests) sin errores.
- Escena cargada sin errores en la consola, con el catálogo de ejemplo y con dos catálogos reales generados desde carpetas de prueba creadas por mí (12 archivos de tipos variados, y 3.000 archivos en 25 carpetas). No se ha catalogado ninguna carpeta tuya.
- Andar, subir y bajar la escalera (en los dos modos) y la barandilla de la entreplanta, que frena la caída.
- Retícula, resalte y apertura de la ficha con `E` desde la escena. La retícula no atraviesa el forjado.
- Ficha desde la lista para cada tipo: texto (con recorte a 200 KB), Markdown, JSON, CSV, HTML como texto, PNG, SVG, PDF (se ve el visor), WAV (dura 1 s), `.exe` (sin acciones peligrosas) y archivo sin extensión.
- Nombres con tildes, espacios, `#` y `&`.
- Servidor: rangos, `nosniff`, `sandbox`, rechazo de rutas fuera de la raíz y de métodos que no sean GET/HEAD, y rechazo de peticiones con un `Host` ajeno (403, lo hace Vite).

## Sin comprobar

- **Capturar el ratón de verdad** (Pointer Lock) y mirar con el ratón. El panel del navegador automatizado no lo permite (pasó lo mismo en la investigación). Comprobé que el botón «Entrar» lo pide y que, si falla, sale un aviso. Moverse, mirar y abrir libros los probé con funciones de depuración (`window.__jugador`).
- Fps reales y fluidez en tu máquina.
- Copiar al portapapeles, descargar y abrir en pestaña nueva: el código está escrito, pero no se probó. *(El vídeo ya está probado; ver la segunda tanda.)*
- Uso con lector de pantalla (la lista usa tabla, botones y etiquetas, pero no se ha probado con uno).
- Comportamiento con más de unos 9.000 archivos (no caben en las estanterías y solo saldrían en la lista).

## Avisos conocidos (no son errores)

- En la consola: `THREE.Clock: This module has been deprecated` (viene de react-three-fiber) y `MeshBVH: "maxLeafTris" option has been deprecated` (viene de los valores por defecto de BVHEcctrl).
- Al compilar: aviso de que el paquete JS pesa más de 500 kB (1,28 MB, 352 kB comprimido). Para uso local no importa.

## Para decidir tú

- ¿Quieres la acción «Abrir con el programa del sistema» (Bloc de notas, Acrobat…)? Habría que lanzar procesos desde el servidor local, limitados a tipos no ejecutables.
- ¿Te vale agrupar por primera subcarpeta, o prefieres otra regla (por tipo, por fecha o temas puestos a mano)?
- Siguiente paso propuesto: que puedas **colocar tú los libros** (la idea de Reggente 2019) guardando la posición en el catálogo o en un archivo aparte, y un **minimapa**.

---

# Segunda tanda (2026-12-10): archivos reales, sala de cine y aspecto

## Por qué no se podía leer ningún archivo

No fallaba el visor. La biblioteca estaba mostrando el **catálogo de ejemplo** (archivos inventados, sin contenido), porque el comando del README llevaba una ruta de muestra (`C:\ruta\a\tu\carpeta`) y no llegó a crearse un catálogo propio. Arreglo: las carpetas se eligen ahora en la portada.

## Decisiones

1. **Carpetas desde la portada.** Panel «Tus carpetas» con selector nativo de Windows (lo abre el servidor local con un comando fijo de PowerShell), campo para pegar la ruta, Quitar y Actualizar. Se guardan en `biblioteca.config.json` (ignorado por git). Se rechazan rutas relativas, inexistentes y raíces de unidad (`C:\`).
2. **Las peticiones que cambian algo** (`POST`) exigen venir de la propia página (cabecera `Origin`) y en JSON, para que otra web abierta en el navegador no pueda tocar tus carpetas.
3. **Carpeta de prueba para el cine:** tu carpeta Vídeos de Windows (dijiste «usa los que quieras»). Quedó configurada; se quita desde la portada.
4. **Cine:** un `<video>` oculto + `THREE.VideoTexture`, como se decidió en la investigación. Sin hls.js (llegará con Jellyfin; el sitio está señalado en `src/cine/video.ts`). La sala es una habitación nueva tras un arco en la pared derecha; por eso se quitó una estantería.
5. **El sonido** suena pleno dentro de la sala y se atenúa al alejarse (no es audio posicional real, solo volumen según la distancia).
6. **Aspecto sin Blender ni recursos externos.** Todo es procedural: texturas pintadas con canvas al arrancar (losas, sillares, madera, artesonado, mármol, cuero de los lomos con filetes dorados), columnas torneadas con capitel de palma, lámparas de aro, candelabros, mesas con rollos de papiro.
7. **Luz barata a propósito:** materiales Lambert, niebla, 9 luces de vela reales y 1 de la pantalla; el resto de llamas son decorativas (instancias + halo). Sin sombras proyectadas. Motivo: que vaya fluido en una gráfica integrada.
8. **Colores de los lomos** más apagados (cuero teñido) en lugar de colores vivos; siguen indicando la categoría.

## Comprobado (navegador del panel de Claude)

- `npm run build` sin errores y `npm test` con 27 pruebas correctas.
- Añadir tu carpeta Vídeos de Windows desde la portada: 6 archivos reales; los 6 vídeos se ven en la ficha (3 MKV y 3 MP4).
- Cine: entrar andando por el arco; apuntar a la pantalla + `E` abre la cartelera; proyectar un MP4 y un MKV (también desde la ficha); `P`, `,`, `.`, `M`; el volumen baja de 0,8 dentro a 0,08 en el vestíbulo y 0,05 en la entreplanta.
- Tras el cambio de aspecto: subir la escalera, chocar con una columna, retícula y ficha de un libro siguen funcionando.
- Medidas con 745 libros: 13–22 draw calls, unos 44.000 triángulos.

## Sin comprobar

- Captura real del ratón y fps reales (el panel de pruebas no deja capturar el ratón y limita a unos 55 fps).
- El selector nativo «Añadir carpeta…» (no puedo pulsar un diálogo de Windows); la vía de pegar la ruta sí.
- Que el sonido se oiga (se comprobó el volumen por código, no con altavoces).
- Rendimiento en tu gráfica con las luces nuevas.
- Vídeos con códecs que Chromium no trae (H.265, AC-3, DTS): previsiblemente no se verán o no sonarán; no había ninguno para probar.
- Otros navegadores (Firefox, Edge).

## Para decidir tú

- **Colocar los libros a mano sigue sin construirse**; solo estaba propuesto.
- Si el aspecto procedural se queda corto, el siguiente escalón serían modelos o texturas CC0 (o Blender). No se usa nada externo sin preguntarte.

---

# Tercera tanda (2026-12-10): sonido, farol y mejora gráfica

Pediste (por voz) el sonido, el farol detallado y las mejoras gráficas, y diste permiso para descargar lo necesario.

## Hecho

- **Sonido** (`src/sonido/sonido.ts`): pasos distintos en piedra, mármol (escalera) y madera (entreplanta), caída tras un salto, abrir y cerrar un libro, pasar página, crepitar de velas según lo cerca que estén y eco de sala. Volumen y silencio en la portada; tecla `N`.
- **Pasar página** = pasar al libro de al lado del estante: botones «Anterior / Siguiente» en la ficha y flechas `←` `→`.
- **Farol** de bronce en la mano en lugar de la vela: anilla, tejadillo, montantes con remaches, cuatro vidrios con cruceta, portezuela y vela dentro. Se mece al andar. Tecla `F`.
- **Calidad alta** (por defecto): la luz del farol proyecta sombras, resplandor en llamas y pantalla, viñeta y grano. **Calidad baja**: sin nada de eso.
- **Polvo** flotando en la sala (en las dos calidades).
- **Texturas fotografiadas CC0** de Poly Haven para suelo, muros, tarima, madera y escalera (10 archivos, unos 6 MB, en `public/texturas/`).

## Decisiones

1. **Los sonidos se generan por código, no se descargaron.** No encontré una fuente CC0 de sonidos con direcciones que pudiera comprobar sin cuenta, y no quise inventarlas. Suenan más sintéticos que una grabación. Si me pasas o apruebas una fuente concreta, se cambian sin tocar el resto.
2. **No se descargaron modelos 3D** (estatuas, ánforas…): el farol y la mano están hechos por código. Queda pendiente.
3. **Sigue sin haber materiales con brillo (PBR):** se mantiene el material mate para no cargar la gráfica; las fotos aportan color y relieve.
4. **Solo la luz del farol proyecta sombras**, no las velas fijas: cada luz con sombra obliga a dibujar la escena seis veces más.
5. **Calidad alta por defecto.** Si va a tirones, Baja está a un clic en la portada.
6. El resplandor usa los pases que ya trae three.js; no se añadió ninguna dependencia.

## Comprobado (navegador del panel de Claude)

- `npm run build` y `npm test` (27 pruebas) correctos.
- Pasos: andando de la entrada a la entreplanta se lanzaron 6 de piedra, 6 de mármol y 11 de madera. Abrir, pasar (2 veces) y cerrar un libro lanzan cada uno su sonido.
- Farol, sombras, resplandor, texturas y calidad baja vistos en capturas.
- Medidas con 745 libros: alta, unas 180 draw calls y 214.000 triángulos (las sombras repiten la escena); baja, unas 100 draw calls y 49.000 triángulos.

## Sin comprobar

- **Cómo suena de verdad:** el panel de pruebas no tiene altavoces; solo se comprobó que cada sonido se lanza cuando toca. Puede que haya que ajustar volúmenes o timbres a tu gusto.
- Fps reales en tu gráfica con la calidad alta.
- Captura del ratón, como en las tandas anteriores.

---

# Cuarta tanda (2026-12-10): estatuas y ánforas

- **Modelos CC0 de Poly Haven** (6 modelos, unos 7 MB, en `public/modelos/`): dos estatuas a los pies de la escalera, cuatro bustos de mármol (dos abajo entre las columnas y dos en la entreplanta), dos cabezas de caballo, una vasija de cerámica y un jarrón de latón sobre las mesas, y dos vasijas en el suelo. Todos sobre pedestales de mármol hechos por código, y con colisión.
- **Ánforas hechas por código** (13, con asas y decoración pintada): Poly Haven no tiene ningún ánfora, así que no se descargaron. Están a los lados de la escalera y en los rincones.
- **Decisiones:** los modelos usan el mismo material mate que el resto (se quitaron sus mapas de brillo) y no proyectan sombra, porque son las mallas más densas y la sombra del farol obligaría a dibujarlas seis veces más.
- **Comprobado:** se cargan sin errores, se ven en capturas, no se pueden atravesar; `npm run build` y `npm test` (27) correctos. En calidad alta la escena pasa a unos 410.000 triángulos.
- **Sin comprobar:** fps en tu gráfica con los modelos (en el panel de pruebas no bajaron).
- **Nota:** la estatua descargada es de estilo gótico, no griego ni egipcio; era la única figura completa disponible con licencia CC0 en esa fuente.

---

# Quinta tanda (2026-12-10): nave monumental

Pediste (por voz) algo grande, alto, con candelabros y vidrieras.

## Hecho

- **Altura:** la sala pasa de 8 m a 23 m en la clave. Los muros suben hasta una **bóveda de cañón** artesonada con seis arcos de piedra.
- **Cuatro columnas gigantes** (22 m) que llegan hasta la bóveda, en lugar de las de 8 m.
- **Galería alta** a 8 m, volada sobre ménsulas, con balaustrada de mármol en los cuatro muros, y **20 estanterías altas** de 4,6 m con unos miles de libros de adorno.
- **Vidrieras:** diez en lo alto de los laterales, tres grandes lancetas en la cabecera (sobre la entreplanta, lo primero que se ve al entrar) y un **rosetón** sobre la entrada. Marcos y parteluces de piedra.
- **Luz de luna** que entra por las vidrieras de la izquierda: haces en el aire y manchas de color en el suelo.
- **Cuatro grandes lámparas de aro** colgadas de la bóveda con cadenas largas; dos de ellas de doble aro.
- Pilastras y cornisas que marcan los tramos.

## Decisiones

1. **Hecho por código, no en Blender:** Blender no está instalado en este ordenador y no instalo nada sin preguntarte.
2. **La parte alta no se puede pisar:** es para mirar. Sus libros son de adorno, no archivos tuyos; tus archivos siguen en las estanterías de abajo y de la entreplanta.
3. **Los haces de luna son planos translúcidos**, no luz real: no cuestan casi nada y dan el efecto.
4. **La planta no cambia** (24 × 20 m), así que el reparto de tus libros y la capacidad son los mismos.
5. Estilo: mezcla de sala hipóstila (columnas de capitel de palma) y nave con vidrieras. La biblioteca real de Alejandría no tenía vidrieras; se añadieron porque las pediste.

## Comprobado

- `npm run build` y `npm test` (27) correctos.
- Capturas de la nave desde la entrada, desde la entreplanta y de los laterales, en calidad alta y baja.
- Siguen funcionando la subida por la escalera y la retícula sobre un libro.
- Medidas con 745 libros: alta, unas 250 draw calls y 570.000 triángulos; baja, unas 165 y 255.000.

## Sin comprobar

- Fps en tu gráfica: la escena pesa bastante más que antes.
- Choque contra las columnas gigantes (usan la misma colisión que las anteriores, pero no hice una prueba específica).

---

# Sexta tanda: piezas modeladas en Blender

## Hecho

- **Blender 4.5.17 LTS** descargado de `download.blender.org` (zip portátil, sin instalador), fuera del repositorio. La suma SHA-256 del zip coincidía con la publicada.
- **Guion de modelado** `scripts/blender/modelar.py`: genera cinco piezas y las exporta a `.glb`.
  - Armario de rollos (nichos con rollos de papiro apilados, varillas y etiquetas).
  - Esfera armilar de bronce sobre pie torneado, inclinada a la latitud de Alejandría.
  - Atril con un rollo abierto.
  - Escalera de mano.
  - Capitel de palma para las cuatro columnas gigantes.
- **Colocación** (`taller()` en `src/escena/planos.ts`, `src/escena/Taller.tsx`): cuatro armarios bajo la entreplanta, dos esferas, dos atriles junto a la entrada, tres escaleras apoyadas en estanterías y cuatro capiteles.
- **Medallón de mármoles** en el suelo, entre la entrada y la escalera (textura generada por código).

## Decisiones

- Los modelos salen de un **guion**, no de modelar a mano: así se pueden regenerar y revisar, y no hay archivos `.blend` binarios en el repositorio.
- Los modelos solo traen el **nombre** del material; la aplicación los viste con los materiales del edificio, para que casen con el resto.
- Las columnas gigantes pierden su capitel de torno y llevan el de Blender; las pequeñas no cambian.
- De la lista de referencias (Biblioteca de Celso, Museo de Alejandría) quedan sin hacer el ábside con estatua, la exedra con bancos y los nichos en el propio muro.

## Comprobado

- `npm run build` y `npm test` (27 tests).
- En el navegador: las cinco piezas y el medallón se ven con sus materiales, en calidad alta y baja; no se puede atravesar el armario, la esfera, el atril ni la columna gigante.

## Sin comprobar

- Fps en la gráfica del usuario (las piezas suman unos 112 000 triángulos más que antes).
- Blender solo se usó sin ventana (`--background`); la interfaz no se abrió.

---

# Séptima tanda: rendimiento

El dueño veía 21 fps en un portátil con una RTX 3060. Antes de tocar nada se midió.

## Qué se midió y cómo

Con Chrome sin ventana (`scripts/medir.mjs`), a 2380 × 1232 píxeles, desde la entrada mirando a la sala, leyendo el cronómetro de la gráfica (`EXT_disjoint_timer_query_webgl2`). El equipo tiene dos gráficas: Intel UHD Graphics (integrada) y NVIDIA GeForce RTX 3060 Laptop GPU.

- **Chrome usa la Intel integrada**, no la 3060, aunque la página pide `powerPreference: 'high-performance'`. Obligándole con `--force_high_performance_gpu` usa la 3060.
- Antes de optimizar, en la Intel: calidad baja 41 ms por fotograma (21,5 fps, lo mismo que veía el dueño); calidad alta 88 ms (10,6 fps). En la 3060: alta 5,6 ms (144 fps, el tope de la pantalla).
- Desglose en la Intel (calidad alta): postprocesado ~39 ms con la escena vacía (resplandor ~15, viñeta ~10, antialias ~10); las diez luces fijas ~27 ms; la sombra del farol ~10–12 ms, casi todo por suavizar el borde en cada píxel (dibujar el mapa de sombra son ~1,6 ms).
- La cantidad de triángulos no era el problema: el coste era por píxel.

## Hecho

- **Luz fija ya calculada** en una rejilla 3D de 0,5 m (`luzFija.ts`): cada píxel hace una lectura en vez de sumar diez luces. Quedan dos luces en tiempo real (farol y pantalla del cine).
- **Postprocesado rehecho** (`Efectos.tsx`): un solo pase a tamaño completo; el resplandor se calcula a 1/4, 1/8 y 1/16.
- **Resolución que se ajusta sola** entre el 50 % y el 100 %, guiada por el cronómetro de la gráfica (objetivo 12,5 ms); sin cronómetro, por el tiempo entre fotogramas.
- **Gráfica integrada**: sin antialias, sombra sin suavizar, y calidad baja por defecto si no hay elección guardada.
- **Aviso en la portada** con la gráfica en uso y cómo decirle a Windows que el navegador use la potente. También sale en el panel F3, con los ms de gráfica y la resolución.
- `scripts/medir.mjs`, el banco de pruebas usado.

## Resultado (misma escena y tamaño)

| | Antes | Después, resolución completa | Después, resolución automática |
|---|---|---|---|
| Intel, baja | 41 ms · 21,5 fps | 21,7 ms · 41 fps | 63 fps al 75 % |
| Intel, alta | 88 ms · 10,6 fps | 25,4 ms · 35 fps | 70 fps al 60 % |
| 3060, alta | 5,6 ms · 144 fps | 2,8 ms · 144 fps | — (ya va al 100 %) |
| 3060, baja | no consta | 1,0 ms · 144 fps | — |

## Decisiones

- No se quitó nada de la escena: se cambió cómo se calcula.
- La luz fija tiembla toda a la vez (antes cada lámpara por su cuenta) y es algo más suave cerca de las lámparas.
- No se cambió la configuración de gráficos de Windows: es un ajuste del sistema y lo decide el dueño.
- No se troceó el edificio para descartar lo que no se ve: medido, dibujar la geometría no era lo caro.

## Comprobado

- `npm run build` y `npm test` (34 tests; 7 nuevos de la luz fija y del reconocimiento de la gráfica).
- En el navegador con la 3060: alta y baja se ven como antes, sin errores en la consola; subir la escalera y entrar al cine funcionan.
- En Chrome sin ventana con la Intel: captura de calidad alta correcta a 61 fps; el aviso de la portada aparece.

## Sin comprobar

- El navegador real del dueño (se midió Chrome sin ventana en el mismo equipo).
- Que el ajuste de gráficos de Windows haga que Chrome use la 3060: lo comprobado es la opción `--force_high_performance_gpu`.
- La resolución automática en navegadores sin cronómetro de gráfica (Firefox, Safari).
- Fps con la pantalla del cine proyectando.

---

# Octava tanda: ábside, colocar a mano, refresco, sonidos, materiales y Jellyfin

Encargo del dueño: aplicar todas las mejoras que quedaban apuntadas.

## Hecho

- **Arquitectura.** Ábside en el muro izquierdo con una estatua de 3,8 m sobre pedestal y cúpula de mosaico; exedra en el derecho con banco corrido y concha; nichos de rollos abiertos en los propios muros. Leones a los pies de la escalera.
- **Colocar libros a mano.** Desde la ficha se coge un libro, se lleva en la mano y se deja en la balda a la que se apunte. El reparto automático rodea a los colocados a mano. Se guarda en `biblioteca.colocacion.json` (fuera de git).
- **Refresco automático.** El servidor vigila las carpetas (`fs.watch` recursivo), agrupa los cambios durante 1,5 s, rehace el catálogo y avisa a la página por `/api/eventos` (Server-Sent Events).
- **Sonidos grabados.** 22 grabaciones CC0 de Kenney (pasos de piedra y de madera, abrir, cerrar y dejar un libro, páginas, crujidos). La versión sintetizada queda de reserva.
- **Materiales físicos** en calidad alta: rugosidad por superficie (con los mapas de Poly Haven), bronce metálico y reflejos de la sala.
- **Jellyfin** en la sala de cine: conexión, lista y proyección, con conversión en el servidor si el navegador no lee el archivo.

## Decisiones

- **La colisión usa los muros sin nichos**, para que no se pueda saltar dentro de uno. El muro derecho tiene dos hojas para que sus nichos no asomen en el cine.
- **Un libro colocado a mano se identifica por la estantería (planta, pared y posición), no por su número**: así sobrevive si cambia el edificio. Si la estantería ya no existe o la balda está llena, el libro vuelve al reparto normal.
- **Los libros a mano van a la izquierda de la balda, por orden de llegada.** No se elige el hueco exacto dentro de la balda.
- **Al refrescar el catálogo, la ficha abierta y la película en pantalla se siguen por su id**; antes, cualquier cambio de catálogo apagaba el proyector.
- **Solo se avisa a la página si el catálogo cambia de verdad** (se compara una huella de ids, tamaños y fechas), y se ignoran los cambios en lo que el catálogo no recoge (ocultos, `node_modules`…).
- **Las velas, el aire de la sala y el eco siguen sintetizados**: no se encontró una grabación CC0 en los paquetes usados. Las grabaciones se usan tal cual, sin recodificar; el volumen se iguala en el código.
- **Materiales físicos solo en alta.** En baja sigue Lambert, que es lo que se midió para la gráfica integrada.
- **De la foto de la sala solo se usa el reflejo**, no su luz ambiente (la iluminación ya estaba ajustada a mano), y se atenúa donde no llega la luz fija para que el cine a oscuras no brille.
- **La luz fija da brillo como una sola luz desde su dirección media.** Es una aproximación: con varias lámparas alrededor el brillo sale de un punto intermedio.
- **Jellyfin pasa siempre por el servidor local**: la llave no llega al navegador ni al repositorio, y no hay que tocar la configuración de CORS del servidor del amigo. La contraseña no se guarda.
- **Sin hls.js**: en la especificación oficial de Jellyfin consultada (`jellyfin-openapi-stable.json`, que se declara versión 12.4.0) **no consta** una ruta de lista HLS de vídeo. Se usan `/Videos/{itemId}/stream` con `static=true` y, de reserva, `/Videos/{itemId}/stream.mp4` con `videoCodec=h264` y `audioCodec=aac`.
- **Las películas de Jellyfin van a la cartelera, no a las estanterías.**
- No se creó ninguna cuenta ni servicio: la conexión con Jellyfin la hace el dueño desde la ventana del cine.

## Comprobado

- `npm run build` y `npm test` (64 tests; 30 nuevos en esta tanda).
- En el navegador (panel de la aplicación, RTX 3060):
  - Ábside, exedra, nichos y leones se ven bien en alta y en baja. No se atraviesan el pedestal, el muro curvo, el banco ni los nichos; se puede rodear el pedestal. Desde el cine no se ven los nichos del muro.
  - Cambiar un libro de estante: se ve en la mano, la balda se ilumina, queda donde se deja, sobrevive a recargar y «Devolver a su sitio» lo deshace.
  - Refresco: al crear un archivo en la carpeta configurada, el libro aparece solo (de 6 a 7) con su aviso; al borrarlo, vuelve a 6.
  - Sonidos: las 22 grabaciones se cargan y se usan al andar por piedra y por tarima.
  - Materiales físicos: ~1–2,6 ms de gráfica por fotograma en alta.
  - Jellyfin, **contra un servidor falso local**: contraseña mala rechazada, conexión, lista, proyección del original, paso automático a la versión convertida, vídeo en la pantalla del cine y desconexión (el archivo de la llave se borra).

## Sin comprobar

- **Jellyfin con un servidor de verdad.** El servidor falso responde como dice la especificación; un Jellyfin real puede diferir (formato exacto de las respuestas, permisos, conversión). No consta en la especificación si la versión convertida permite saltar en el tiempo.
- **Cómo suenan** las grabaciones: se comprobó que se cargan y se disparan, no se han escuchado.
- Los materiales físicos y la arquitectura nueva en la gráfica integrada (ahí se arranca en baja, que no los usa) y el banco de `scripts/medir.mjs` no se han vuelto a pasar.
- La vigilancia de carpetas en unidades de red o discos externos (`fs.watch` puede no avisar ahí; queda el botón Actualizar).
- El navegador real del dueño y mirar con el ratón (las pruebas mueven la cámara por programa).
- El panel de pruebas baja a 1 fotograma por segundo cuando queda tapado; los tirones de ~1 s que se vieron al medir salen igual en baja sin estos cambios y se atribuyen a eso, pero no se ha confirmado en una ventana normal.

---

# Novena tanda: los vídeos recién descargados

Encargo: que al descargar un vídeo nuevo aparezca en la biblioteca para reproducirlo.

## Hecho

- **Carpetas «solo vídeos»** (`soloVideos` en `biblioteca.config.json`): de esas carpetas solo entran MP4, WebM, MOV y MKV. Casilla en «Tus carpetas».
- **Las descargas a medias no cuentan**: se ignoran `.crdownload`, `.part`, `.partial`, `.download` y `.opdownload`, en el catálogo y en la vigilancia.
- **Aviso de vídeo nuevo** (evento `video` de `/api/eventos`): botón «Proyectar en el cine» o tecla `V` paseando; en la cartelera sale el primero con la marca «Nuevo».
- Se añadió la carpeta Descargas del dueño en modo solo vídeos (se quita con su botón «Quitar»).

## Decisiones

- **Un vídeo nuevo se anuncia cuando dos lecturas seguidas de la carpeta dan el mismo tamaño**, para no ofrecer un archivo que aún se está escribiendo (una grabación de pantalla crece durante minutos).
- **«Nuevo» es lo que llega con la biblioteca abierta.** Lo que cambió con el servidor apagado entra sin aviso al arrancar. La marca dura hasta recargar la página.
- **Descargas entra en modo solo vídeos** porque tenía 170 archivos de todo tipo y el encargo hablaba de vídeos.
- El aviso no proyecta solo: empezar un vídeo con sonido sin que nadie lo pida molesta, y el navegador exige un clic o una tecla.

## Comprobado

- `npm run build` y `npm test` (67 tests; 3 nuevos).
- En el navegador: con un vídeo de prueba copiado a Descargas como `.crdownload`, nada cambia; al renombrarlo a `.mp4` aparece en la estantería y sale el aviso; el botón y la tecla `V` lo proyectan; en la cartelera sale el primero con «Nuevo». El archivo de prueba se borró.

## Sin comprobar

- Una descarga de verdad hecha desde el navegador (se simuló copiando y renombrando el archivo, que es lo que hace Chrome al terminar).
- Una grabación de pantalla larga en curso: lo comprobado es la regla de los dos tamaños iguales, en las pruebas.
- Navegadores que descargan sin extensión temporal: el archivo aparecería antes de terminar, aunque el aviso espera igualmente a que deje de crecer.

---

# Décima tanda: columnas más pequeñas

Encargo: «las columnas más pequeñas».

- Las cuatro columnas grandes pasan de 0,9 m de radio a 0,55 m (`RADIO_GIGANTE` en `planos.ts`). El capitel de palma de Blender no se rehace: se encoge en la misma proporción y se baja para que siga rematando arriba. La colisión se estrecha igual.
- Las seis columnas que sostienen la entreplanta (0,24 m) no cambian: ya eran delgadas.
- **Decisión:** el encargo no decía cuánto ni cuáles; se eligieron las grandes porque eran las que ocupaban la nave. La medida es una sola constante por si hay que afinarla.
- **Comprobado:** `npm run build`, `npm test`, y en el navegador (calidad alta): se ven con su capitel encajado y no se pueden atravesar.
- **Sin comprobar:** calidad baja con el cambio (no toca nada propio de esa calidad).

---

# Undécima tanda: la E como tecla de menú y sentarse

Encargo: abrir y cerrar el menú con la E (como el inventario de un juego) y poder sentarse en las sillas de la biblioteca.

## Hecho

- **E** paseando: abre lo apuntado (libro, pantalla) o sienta en el asiento apuntado; sin apuntar a nada abre el menú. **E** desde cualquier menú (portada, ficha, cartelera, lista) lo cierra y vuelve al paseo. En un campo de texto la E sigue siendo una letra.
- **Sillas** en las dos mesas de lectura (ocho, antes no había ninguna) y **sentarse** en ellas, en el banco de la exedra y en los bancos del cine. Sentado se mira con el ratón; andar o saltar levanta.

## Decisiones

- No había sillas: se añadieron a las mesas. Se incluyeron también los bancos que ya existían, sobre todo los del cine, para ver la película sentado.
- Esc sigue soltando el ratón: es del navegador y no se puede cambiar.

## Comprobado

- `npm run build` y `npm test` (71 tests).
- En el navegador: la retícula ofrece sentarse en una silla y en un banco del cine, la vista baja al asiento, andar levanta y deja de pie al lado; la E abre el menú sin apuntar a nada y cierra la cartelera.

## Sin comprobar

- Que al cerrar con la E el ratón vuelva a quedar capturado: el panel de pruebas no deja capturar el ratón, así que solo se vio que el menú se cierra y se pide la captura. Chrome puede negarla si se pulsa E menos de un segundo después de un Esc.
- El banco de la exedra en pantalla (lo cubren las pruebas automáticas).

---

# Duodécima tanda: F para los libros y atril del catálogo de vídeos

- **F** coge el libro apuntado y lo deja en la balda apuntada. La F ya era la de la vela: lo sigue siendo cuando no hay un libro de por medio.
- **Atril del catálogo** (`ATRIL_CINE` en `planos.ts`): en la nave, junto al arco del cine. Con E o clic abre la cartelera. Reutiliza el modelo de atril que ya había.
- **Carátulas**: cada vídeo de la cartelera muestra su primer fotograma (medio segundo dentro, para evitar un arranque en negro). Lo saca el navegador pidiendo solo los metadatos, y solo de las filas que están en pantalla. Si el navegador no sabe leer el vídeo, pone «sin carátula».
- **Comprobado:** `npm run build`, `npm test` (71), y en el navegador: coger y dejar un libro con F; el atril se ve, se señala y abre la cartelera; 11 de 12 carátulas cargadas al abrir (la última estaba fuera de pantalla).
- **Sin comprobar:** carátulas de las películas de Jellyfin (no se han tocado) y el coste con cientos de vídeos.

---

# Decimotercera tanda: capilla del altar

Encargo: una sala propia, como un altar, con las cerca de 50 pegatinas de un amigo, cada una en su marco.

- **Sala nueva** (`CAPILLA` en `planos.ts`): tras la pared izquierda, bajo la entreplanta, de 9 × 8 m. Se entra por una puerta que ocupa el sitio de una estantería (la planta baja pasa de 31 a 30).
- **Altar** al fondo, con gradas, mesa, velas, un cuadro grande con aureola y 52 marcos más por las paredes (53 en total, uno por pegatina distinta del PDF).
- **Las fotos no están en el repositorio.** Son de una persona real: viven en `public/altar/` (ignorada por git) con un `indice.json` que las lista. Sin esa carpeta los marcos salen vacíos. Para cambiarlas, se sustituyen los archivos y se rehace el índice.
- Las fotos se sacaron del PDF recortando una copia de cada fila; son pequeñas (219 px de ancho), que es lo que daba el PDF.
- **Comprobado:** `npm run build`, `npm test` (73), y en el navegador: se entra andando por la puerta, se ven el altar y los cuadros con sus fotos.
- **Sin comprobar:** calidad baja y gráfica integrada con la sala nueva (son 53 texturas y 53 dibujos más).

---

# Decimocuarta tanda: el robot bibliotecario y su gato

Encargo: un robot que recorra la biblioteca limpiando y colocando, pilotado por un gato (el del vídeo) desde una cúpula; autónomo; con un gesto al pasar puertas y un ascensor para subir a la entreplanta.

- **Modelo** en Blender por guion ([scripts/blender/robot.py](../scripts/blender/robot.py)) → `public/modelos/robot/robot_gato.glb`. El diseño se aprobó con las imágenes de `docs/robot/`. El gato es de dibujos, hecho con formas fundidas; no es un retrato del gato real.
- **Ronda** como datos (`src/escena/ronda.ts`): planta baja → capilla (reverencia ante el altar) → estanterías del fondo (plumero, colocar) → ascensor → entreplanta → ascensor → vuelta. Dura unos cuatro minutos y medio y se repite. Depende solo del tiempo, así que se puede probar sin navegador.
- **Ascensor**: plataforma con dos guías junto al borde de la entreplanta, y un hueco de 1,5 m en la barandilla. Es del robot: el visitante no sube en él.
- **Convivencia**: no choca con el visitante; si te pones a metro y medio se para y el gato te mira.

## Decisiones

- **No hace falta agacharse**: con la cúpula mide unos 2,5 m y las puertas miden 3 m o más (dije lo contrario al enseñar el diseño; era un error). Se dejó una inclinación al cruzar la puerta de la capilla, como gesto.
- **No mueve libros de verdad**: colocar y limpiar son animaciones. Cambiar el catálogo o la colocación sin que lo pida nadie sería una sorpresa.
- **No entra al cine**: su ronda es de biblioteca.
- La ruta se trazó a mano y una prueba comprueba que guarda medio metro con todo lo sólido.

## Comprobado

- `npm run build`, `npm test` (77; 4 del robot: circuito cerrado, sin choques, ascensor y hueco en la barandilla, tareas).
- En el navegador (calidad alta): el robot se ve en la nave, ante las estanterías, a media subida en el ascensor, en la entreplanta y en la capilla; las piezas animadas existen en el modelo.

## Sin comprobar

- Una ronda completa vista de principio a fin a velocidad real, y el detalle de las animaciones de brazos (se vieron de espaldas).
- Calidad baja y gráfica integrada con el robot.
- Que el hueco de la barandilla no moleste al pasear por la entreplanta (se puede caer por él).

## Tanda 15: Chess Room (sala de ajedrez)

- **Sala nueva** detrás de la pared del fondo de la nave (puerta centrada, con rótulo «Chess Room»). Para abrir la puerta se quitó la estantería del fondo en x=0 de la planta baja, y la parada del robot en esa estantería pasó a x=2.
- **Reglas propias** en `src/ajedrez/reglas.ts`, sin bibliotecas externas: movimientos legales, jaque, mate, ahogado, enroque, captura al paso, coronación (a elegir pieza) y tablas por triple repetición, 50 movimientos y material insuficiente. Comprobadas con recuentos «perft» conocidos (posición inicial hasta profundidad 4, «kiwipete» hasta 3 y la posición 3 hasta 4).
- **Piezas hechas por código** (perfiles torneados; el caballo, una silueta con grosor), no en Blender ni descargadas: así no hay que comprobar licencias de modelos ajenos y pesan muy poco. Si se quieren más detalladas, se pueden rehacer en Blender más adelante.
- **Cómo se juega**: se apunta a una pieza y con clic o E se elige; las casillas a las que puede ir se marcan (verde, o rojo si captura) y con otro clic o E se mueve. Al coronar se elige con 1 dama, 2 torre, 3 alfil, 4 caballo. Z deshace la última jugada y R empieza otra partida (pide confirmación si hay una a medias). Las teclas Z y R solo actúan dentro de la sala.
- **Pantalla** en la pared del fondo: tablero en 2D, última jugada resaltada, rey en jaque en rojo, de quién es el turno o el resultado, y la lista de jugadas en notación española (R D T A C).
- **Dos jugadores en el mismo ordenador**, por turnos. No hay rival automático ni partida por red: eso queda para cuando se decida el modo en línea. La partida no se guarda al recargar la página.
- No comprobado: calidad «baja» en esta sala; pulsación real de E con el ratón capturado (en la vista de pruebas no se puede capturar el ratón; se probó llamando a la misma función).

## Tanda 16: prueba de multijugador en la red local

- **Interruptor** «Abrir la biblioteca a los equipos de mi red» en la portada, apagado por defecto. Queda apuntado en `biblioteca.config.json` (`redLocal`) y el servidor se reinicia solo al cambiarlo. No sale a internet: solo escucha en la red de casa. La primera vez Windows puede preguntar si se permite el acceso a la red; eso lo acepta el dueño.
- **Quién es invitado**: toda petición que no viene de este mismo ordenador. Lo decide el servidor, no la página.
- **Qué puede un invitado**: pasear, verse con los demás y jugar al ajedrez. No recibe el catálogo ni puede abrir archivos (ve la biblioteca de ejemplo), no ve las carpetas, no llega a Jellyfin, no puede cambiar nada, y se le niegan los archivos privados de la carpeta del proyecto (`biblioteca.*.json`, `catalogo/catalogo.json`, `.git`, `/@fs/`). Sí ve la capilla con sus fotos, que es parte de la sala.
- **Sala compartida** (`servidor/sala.ts`): el servidor guarda quién está, dónde, y la partida de ajedrez. Comprueba cada jugada con las mismas reglas que la página y rechaza la de quien no se ha enterado de que otro movió antes. Todo va por avisos en directo (SSE) y peticiones normales; no se ha añadido ninguna biblioteca. Nada se guarda en disco.
- **Los demás se ven** como una figura con túnica, farol y su nombre encima. El nombre se cambia en la portada.
- **Sin turnos por persona**: cualquiera puede mover el bando al que le toca. Queda por decidir si cada jugador se queda con un color.
- **No se comparte todavía**: el cine (cada uno ve lo suyo), los libros cambiados de estante y la ronda del robot (cada página lleva su reloj).
- La elección de qué vídeos ven los invitados sigue pendiente: de momento, ninguno.
- No comprobado: la entrada desde un segundo equipo real (se probó desde este mismo ordenador entrando por su dirección de red, que el servidor trata como invitado); capturar el ratón en la página de un invitado (va por http sin cifrar).
