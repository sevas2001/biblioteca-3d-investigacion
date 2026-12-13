/**
 * Registro de tipos de archivo: categoría, color del cuero del lomo, documentación
 * breve del formato y qué se puede hacer con él desde la biblioteca.
 *
 * Las descripciones son generales y no dependen de ninguna fuente externa.
 */

export type Categoria =
  | 'texto'
  | 'codigo'
  | 'datos'
  | 'documento'
  | 'hoja'
  | 'presentacion'
  | 'imagen'
  | 'audio'
  | 'video'
  | 'comprimido'
  | 'ejecutable'
  | 'otro';

/** Tipo de vista previa que la ficha sabe mostrar. */
export type VistaPrevia = 'texto' | 'imagen' | 'pdf' | 'audio' | 'video' | null;

export interface InfoCategoria {
  nombre: string;
  /** Color base del lomo (hex). */
  color: string;
  descripcion: string;
}

export const CATEGORIAS: Record<Categoria, InfoCategoria> = {
  texto: { nombre: 'Texto', color: '#b39c6c', descripcion: 'Texto plano o con marcas ligeras, legible con cualquier editor.' },
  codigo: { nombre: 'Código', color: '#2c5a41', descripcion: 'Código fuente de un lenguaje de programación. Es texto plano.' },
  datos: { nombre: 'Datos', color: '#275474', descripcion: 'Datos estructurados en texto (tablas, configuraciones, intercambio entre programas).' },
  documento: { nombre: 'Documento', color: '#7a2020', descripcion: 'Documento con formato, maquetado para leer o imprimir.' },
  hoja: { nombre: 'Hoja de cálculo', color: '#4a6e28', descripcion: 'Tablas con fórmulas, propias de programas de hoja de cálculo.' },
  presentacion: { nombre: 'Presentación', color: '#a8591e', descripcion: 'Diapositivas para presentar.' },
  imagen: { nombre: 'Imagen', color: '#4d2f5a', descripcion: 'Imagen de mapa de bits o vectorial.' },
  audio: { nombre: 'Audio', color: '#ad8a24', descripcion: 'Sonido o música.' },
  video: { nombre: 'Vídeo', color: '#243a70', descripcion: 'Vídeo, normalmente con audio.' },
  comprimido: { nombre: 'Comprimido', color: '#57524b', descripcion: 'Archivo que empaqueta y comprime otros archivos.' },
  ejecutable: { nombre: 'Ejecutable', color: '#262220', descripcion: 'Programa o instalador. La biblioteca nunca lo ejecuta.' },
  otro: { nombre: 'Otro', color: '#64492f', descripcion: 'Tipo no reconocido por la biblioteca.' },
};

export interface InfoFormato {
  categoria: Categoria;
  /** Nombre del formato. */
  formato: string;
  /** Documentación breve del formato. */
  doc: string;
  /** Programas habituales para abrirlo. */
  programas?: string;
  vista?: VistaPrevia;
}

const f = (categoria: Categoria, formato: string, doc: string, vista: VistaPrevia = null, programas?: string): InfoFormato => ({
  categoria,
  formato,
  doc,
  vista,
  programas,
});

/** Extensión (minúsculas, sin punto) → formato. */
export const FORMATOS: Record<string, InfoFormato> = {
  // Texto
  txt: f('texto', 'Texto plano', 'Caracteres sin formato, normalmente en UTF-8.', 'texto', 'Bloc de notas, VS Code'),
  md: f('texto', 'Markdown', 'Texto con marcas ligeras (#, *, enlaces) que se convierte en HTML.', 'texto', 'Obsidian, VS Code, Typora'),
  rtf: f('documento', 'Rich Text Format', 'Texto con formato básico en un lenguaje de marcas de Microsoft.', 'texto', 'WordPad, Word, LibreOffice'),
  log: f('texto', 'Registro', 'Líneas de registro escritas por un programa.', 'texto'),
  tex: f('texto', 'LaTeX', 'Fuente de un documento LaTeX; se compila a PDF.', 'texto', 'TeX Live, MiKTeX, Overleaf'),
  // Código
  js: f('codigo', 'JavaScript', 'Lenguaje de la web y de Node.js.', 'texto', 'VS Code'),
  mjs: f('codigo', 'Módulo JavaScript', 'JavaScript con módulos ES.', 'texto', 'VS Code'),
  ts: f('codigo', 'TypeScript', 'JavaScript con tipos estáticos.', 'texto', 'VS Code'),
  tsx: f('codigo', 'TypeScript + JSX', 'Componentes React escritos en TypeScript.', 'texto', 'VS Code'),
  jsx: f('codigo', 'JSX', 'Componentes React escritos en JavaScript.', 'texto', 'VS Code'),
  py: f('codigo', 'Python', 'Código fuente de Python.', 'texto', 'VS Code, PyCharm'),
  ipynb: f('codigo', 'Cuaderno Jupyter', 'Cuaderno con celdas de código y resultados, guardado como JSON.', 'texto', 'Jupyter, VS Code'),
  r: f('codigo', 'R', 'Código fuente del lenguaje estadístico R.', 'texto', 'RStudio'),
  jl: f('codigo', 'Julia', 'Código fuente de Julia.', 'texto', 'VS Code'),
  java: f('codigo', 'Java', 'Código fuente de Java.', 'texto', 'IntelliJ, VS Code'),
  c: f('codigo', 'C', 'Código fuente de C.', 'texto'),
  h: f('codigo', 'Cabecera C', 'Declaraciones de C o C++.', 'texto'),
  cpp: f('codigo', 'C++', 'Código fuente de C++.', 'texto'),
  cs: f('codigo', 'C#', 'Código fuente de C#.', 'texto', 'Visual Studio'),
  go: f('codigo', 'Go', 'Código fuente de Go.', 'texto'),
  rs: f('codigo', 'Rust', 'Código fuente de Rust.', 'texto'),
  m: f('codigo', 'MATLAB / Objective-C', 'Código de MATLAB u Objective-C (misma extensión).', 'texto'),
  sh: f('codigo', 'Script de shell', 'Órdenes para una consola Unix. La biblioteca no lo ejecuta.', 'texto'),
  ps1: f('codigo', 'Script de PowerShell', 'Órdenes de PowerShell. La biblioteca no lo ejecuta.', 'texto'),
  bat: f('codigo', 'Script por lotes', 'Órdenes de la consola de Windows. La biblioteca no lo ejecuta.', 'texto'),
  sql: f('codigo', 'SQL', 'Consultas o esquema de base de datos.', 'texto'),
  css: f('codigo', 'CSS', 'Hojas de estilo de la web.', 'texto'),
  html: f('codigo', 'HTML', 'Página web. Se muestra como código, no se ejecuta.', 'texto', 'Navegador'),
  htm: f('codigo', 'HTML', 'Página web. Se muestra como código, no se ejecuta.', 'texto', 'Navegador'),
  // Datos
  json: f('datos', 'JSON', 'Objetos y listas en texto; formato común de intercambio.', 'texto'),
  csv: f('datos', 'CSV', 'Tabla en texto: filas por línea y columnas separadas por comas o punto y coma.', 'texto', 'Excel, LibreOffice Calc'),
  tsv: f('datos', 'TSV', 'Tabla en texto con columnas separadas por tabuladores.', 'texto'),
  xml: f('datos', 'XML', 'Datos jerárquicos con etiquetas.', 'texto'),
  yaml: f('datos', 'YAML', 'Configuración legible basada en sangrías.', 'texto'),
  yml: f('datos', 'YAML', 'Configuración legible basada en sangrías.', 'texto'),
  toml: f('datos', 'TOML', 'Configuración en tablas con clave = valor.', 'texto'),
  ini: f('datos', 'INI', 'Configuración por secciones con clave = valor.', 'texto'),
  parquet: f('datos', 'Parquet', 'Tabla binaria por columnas, habitual en análisis de datos.', null, 'pandas, DuckDB'),
  db: f('datos', 'Base de datos', 'Base de datos binaria (a menudo SQLite).', null),
  sqlite: f('datos', 'SQLite', 'Base de datos SQLite en un solo archivo.', null, 'DB Browser for SQLite'),
  // Documentos
  pdf: f('documento', 'PDF', 'Portable Document Format: documento maquetado que se ve igual en cualquier equipo.', 'pdf', 'Navegador, Acrobat Reader'),
  doc: f('documento', 'Word 97-2003', 'Documento binario antiguo de Microsoft Word.', null, 'Word, LibreOffice Writer'),
  docx: f('documento', 'Word', 'Documento de Word (Office Open XML: XML dentro de un ZIP).', null, 'Word, LibreOffice Writer'),
  odt: f('documento', 'OpenDocument Texto', 'Documento de texto abierto (XML dentro de un ZIP).', null, 'LibreOffice Writer'),
  epub: f('documento', 'EPUB', 'Libro electrónico (HTML dentro de un ZIP).', null, 'Calibre, lectores de libros'),
  // Hojas de cálculo
  xls: f('hoja', 'Excel 97-2003', 'Hoja de cálculo binaria antigua de Excel.', null, 'Excel, LibreOffice Calc'),
  xlsx: f('hoja', 'Excel', 'Hoja de cálculo de Excel (Office Open XML).', null, 'Excel, LibreOffice Calc'),
  ods: f('hoja', 'OpenDocument Hoja', 'Hoja de cálculo abierta.', null, 'LibreOffice Calc'),
  // Presentaciones
  ppt: f('presentacion', 'PowerPoint 97-2003', 'Presentación binaria antigua.', null, 'PowerPoint, LibreOffice Impress'),
  pptx: f('presentacion', 'PowerPoint', 'Presentación de PowerPoint (Office Open XML).', null, 'PowerPoint, LibreOffice Impress'),
  odp: f('presentacion', 'OpenDocument Presentación', 'Presentación abierta.', null, 'LibreOffice Impress'),
  // Imágenes
  png: f('imagen', 'PNG', 'Imagen sin pérdida, con transparencia.', 'imagen'),
  jpg: f('imagen', 'JPEG', 'Foto comprimida con pérdida.', 'imagen'),
  jpeg: f('imagen', 'JPEG', 'Foto comprimida con pérdida.', 'imagen'),
  gif: f('imagen', 'GIF', 'Imagen de 256 colores, a veces animada.', 'imagen'),
  webp: f('imagen', 'WebP', 'Imagen web con o sin pérdida.', 'imagen'),
  avif: f('imagen', 'AVIF', 'Imagen basada en el códec AV1.', 'imagen'),
  bmp: f('imagen', 'BMP', 'Mapa de bits de Windows, sin comprimir.', 'imagen'),
  svg: f('imagen', 'SVG', 'Gráfico vectorial en XML. Se muestra como imagen, sin ejecutar scripts.', 'imagen'),
  ico: f('imagen', 'Icono', 'Icono de Windows.', 'imagen'),
  heic: f('imagen', 'HEIC', 'Foto en formato HEIF (habitual en iPhone). El navegador puede no mostrarla.', null),
  psd: f('imagen', 'Photoshop', 'Documento de capas de Photoshop.', null, 'Photoshop, GIMP'),
  // Audio
  mp3: f('audio', 'MP3', 'Audio comprimido con pérdida.', 'audio'),
  wav: f('audio', 'WAV', 'Audio sin comprimir.', 'audio'),
  ogg: f('audio', 'Ogg', 'Contenedor abierto, normalmente con audio Vorbis u Opus.', 'audio'),
  opus: f('audio', 'Opus', 'Audio comprimido abierto, pensado para voz y música.', 'audio'),
  m4a: f('audio', 'M4A', 'Audio AAC en contenedor MPEG-4.', 'audio'),
  flac: f('audio', 'FLAC', 'Audio comprimido sin pérdida.', 'audio'),
  // Vídeo
  mp4: f('video', 'MP4', 'Vídeo en contenedor MPEG-4.', 'video'),
  webm: f('video', 'WebM', 'Vídeo abierto para la web (VP8/VP9/AV1).', 'video'),
  mov: f('video', 'QuickTime', 'Vídeo de Apple. El navegador puede no reproducirlo.', 'video'),
  mkv: f('video', 'Matroska', 'Contenedor de vídeo abierto. El navegador puede no reproducirlo.', 'video', 'VLC, mpv'),
  avi: f('video', 'AVI', 'Contenedor de vídeo antiguo de Windows. El navegador no lo reproduce.', null, 'VLC'),
  // Comprimidos
  zip: f('comprimido', 'ZIP', 'Archivo comprimido con varios archivos dentro.', null, 'Explorador de Windows, 7-Zip'),
  rar: f('comprimido', 'RAR', 'Archivo comprimido propietario.', null, '7-Zip, WinRAR'),
  '7z': f('comprimido', '7z', 'Archivo comprimido de 7-Zip.', null, '7-Zip'),
  gz: f('comprimido', 'Gzip', 'Un archivo comprimido con gzip.', null, '7-Zip'),
  tar: f('comprimido', 'Tar', 'Varios archivos empaquetados sin comprimir.', null, '7-Zip'),
  // Ejecutables
  exe: f('ejecutable', 'Ejecutable de Windows', 'Programa de Windows. No se abre desde la biblioteca.', null),
  msi: f('ejecutable', 'Instalador de Windows', 'Paquete de instalación. No se abre desde la biblioteca.', null),
  dll: f('ejecutable', 'Biblioteca DLL', 'Código compartido de Windows.', null),
  apk: f('ejecutable', 'Paquete Android', 'Aplicación de Android.', null),
  lnk: f('otro', 'Acceso directo', 'Acceso directo de Windows a otro archivo o programa.', null),
  url: f('otro', 'Acceso a URL', 'Acceso directo de Windows a una dirección web.', 'texto'),
  // Otros
  ttf: f('otro', 'Fuente TrueType', 'Tipografía.', null),
  otf: f('otro', 'Fuente OpenType', 'Tipografía.', null),
  glb: f('otro', 'glTF binario', 'Modelo 3D en formato glTF empaquetado.', null, 'Blender, visor 3D de Windows'),
  gltf: f('otro', 'glTF', 'Modelo 3D en formato glTF (JSON).', 'texto', 'Blender'),
  obj: f('otro', 'Wavefront OBJ', 'Modelo 3D en texto.', 'texto', 'Blender'),
  blend: f('otro', 'Blender', 'Escena de Blender.', null, 'Blender'),
};

export interface TipoResuelto extends InfoFormato {
  info: InfoCategoria;
  conocido: boolean;
}

export function resolverTipo(extension: string): TipoResuelto {
  const ext = extension.toLowerCase().replace(/^\./, '');
  const formato = FORMATOS[ext];
  if (formato) return { ...formato, info: CATEGORIAS[formato.categoria], conocido: true };
  return {
    categoria: 'otro',
    formato: ext ? `.${ext}` : 'Sin extensión',
    doc: 'La biblioteca no conoce este formato.',
    vista: null,
    info: CATEGORIAS.otro,
    conocido: false,
  };
}

export type IdAccion = 'ver' | 'cine' | 'pestana' | 'descargar' | 'copiarRuta' | 'copiarNombre';

export interface Accion {
  id: IdAccion;
  etiqueta: string;
  /** Requiere que el archivo exista en disco (no vale en el catálogo de ejemplo). */
  necesitaArchivo: boolean;
}

const ETIQUETA_VISTA: Record<Exclude<VistaPrevia, null>, string> = {
  texto: 'Leer el contenido',
  imagen: 'Ver la imagen',
  pdf: 'Leer el PDF',
  audio: 'Escuchar',
  video: 'Ver el vídeo',
};

/** Acciones posibles según el tipo de archivo. */
export function accionesPara(tipo: TipoResuelto): Accion[] {
  const acciones: Accion[] = [];
  if (tipo.vista) acciones.push({ id: 'ver', etiqueta: ETIQUETA_VISTA[tipo.vista], necesitaArchivo: true });
  if (tipo.vista === 'video') acciones.push({ id: 'cine', etiqueta: 'Proyectar en la sala de cine', necesitaArchivo: true });
  if (tipo.vista === 'pdf' || tipo.vista === 'imagen' || tipo.vista === 'video' || tipo.vista === 'audio') {
    acciones.push({ id: 'pestana', etiqueta: 'Abrir en una pestaña nueva', necesitaArchivo: true });
  }
  if (tipo.categoria !== 'ejecutable') {
    acciones.push({ id: 'descargar', etiqueta: 'Descargar una copia', necesitaArchivo: true });
  }
  acciones.push({ id: 'copiarRuta', etiqueta: 'Copiar la ruta', necesitaArchivo: false });
  acciones.push({ id: 'copiarNombre', etiqueta: 'Copiar el nombre', necesitaArchivo: false });
  return acciones;
}

/** Tipos MIME que el servidor local puede entregar para la vista previa. */
export const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
  m4a: 'audio/mp4',
  flac: 'audio/flac',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
};
