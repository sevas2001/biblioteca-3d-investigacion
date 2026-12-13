import type { InstancedMesh, Object3D } from 'three';
import { create } from 'zustand';
import type { Catalogo } from './catalogo/esquema';
import type { Colocacion, Distribucion } from './escena/distribucion';
import { cargarCatalogo } from './catalogo/cargar';
import { guardarSitio, leerColocacion, quitarSitio, vaciarColocacion } from './catalogo/colocacion';
import { claveHueco, distribuir } from './escena/distribucion';
import { huecos as calcularHuecos, type Hueco, type ModoEscalera } from './escena/planos';

export type Vista = 'portada' | 'paseo' | 'lista';

export interface EstadoCine {
  /** Elemento del catálogo que se proyecta. */
  indice: number | null;
  /** Película de Jellyfin que se proyecta (entonces `indice` es null). */
  jellyfin?: { id: string; nombre: string; convertida: boolean } | null;
  estado: 'vacio' | 'cargando' | 'reproduciendo' | 'pausa' | 'terminado' | 'error';
  error?: string;
  duracion: number;
  /** Ancho / alto del vídeo. */
  proporcion: number;
  volumen: number;
  silencio: boolean;
}

interface Estado {
  catalogo: Catalogo | null;
  origen: 'local' | 'ejemplo';
  aviso?: string;
  distribucion: Distribucion | null;
  huecos: Hueco[];
  modoEscalera: ModoEscalera;
  vista: Vista;
  /** Elemento con la ficha abierta. */
  seleccionado: number | null;
  /** Desde dónde se abrió la ficha, para volver allí al cerrarla. */
  fichaDesde: Vista;
  /** Elemento al que apunta la retícula. */
  mirando: number | null;
  /** La retícula apunta a la pantalla del cine. */
  mirandoPantalla: boolean;
  /** La retícula apunta al atril del catálogo de vídeos. */
  mirandoAtril: boolean;
  /** Asiento al que apunta la retícula (índice en asientos()). */
  mirandoAsiento: number | null;
  /** Asiento en el que se está sentado. */
  sentado: number | null;
  /** Ventana para elegir vídeo abierta. */
  cartelera: boolean;
  cine: EstadoCine;
  pantalla: Object3D | null;
  metricasVisibles: boolean;
  /** Libros cambiados de estante a mano (id del elemento → sitio). */
  colocacion: Colocacion;
  /** Libro que se lleva en la mano para dejarlo en otra balda. */
  llevando: number | null;
  /** Balda a la que apunta la retícula mientras se lleva un libro. */
  apuntado: { hueco: number; balda: number } | null;
  avisoColocar?: string;
  /** Mensaje pasajero: la biblioteca se acaba de actualizar sola. */
  avisoCatalogo?: string;
  /** Vídeo que acaba de llegar a una carpeta (una descarga, una grabación): se ofrece proyectarlo. */
  videoNuevo?: { id: string; nombre: string };
  /** Ids de los vídeos llegados en esta sesión, el más reciente primero (la cartelera los pone arriba). */
  videosNuevos: string[];
  /** Lleva la vela en la mano al pasear (tecla F). */
  velaEnMano: boolean;
  errorPuntero?: string;
  /** Referencias de la escena compartidas con la interacción. */
  mallaLibros: InstancedMesh | null;
  oclusores: Object3D[];
  /** Pide bloquear el puntero y entrar a pasear (lo rellena Jugador). */
  entrar: () => void;
  /** (Re)carga el catálogo y vuelve a repartir los libros. */
  recargar: () => Promise<void>;
  abrirFicha: (indice: number, desde: Vista) => void;
  cerrarFicha: () => void;
  /** Coge un libro para llevarlo a otra balda (y entra a pasear). */
  llevar: (indice: number) => void;
  /** Deja el libro que se lleva en la balda apuntada. */
  dejar: () => void;
  /** Devuelve un libro (o todos, sin índice) al sitio que le toca en el reparto. */
  devolver: (indice?: number) => void;
}

const SIN_GUARDAR = 'No se pudo guardar el cambio de estante: durará hasta que recargues la página.';

export const useEstado = create<Estado>()((set, get) => {
  /** Aplica el cambio en pantalla al momento y después lo guarda en el servidor local. */
  const colocar = (colocacion: Colocacion, guardar: () => Promise<Colocacion | null>) => {
    const { catalogo, huecos } = get();
    if (!catalogo) return;
    set({ colocacion, distribucion: distribuir(catalogo, huecos, colocacion), avisoColocar: undefined, mirando: null, llevando: null, apuntado: null });
    void guardar().then((r) => {
      if (!r) set({ avisoColocar: SIN_GUARDAR });
    });
  };
  return {
  catalogo: null,
  origen: 'ejemplo',
  distribucion: null,
  huecos: [],
  modoEscalera: new URLSearchParams(location.search).get('escalera') === 'peldanos' ? 'peldanos' : 'rampa',
  vista: 'portada',
  seleccionado: null,
  fichaDesde: 'portada',
  mirando: null,
  mirandoPantalla: false,
  mirandoAtril: false,
  mirandoAsiento: null,
  sentado: null,
  cartelera: false,
  cine: { indice: null, estado: 'vacio', duracion: 0, proporcion: 16 / 9, volumen: 0.8, silencio: false },
  pantalla: null,
  metricasVisibles: new URLSearchParams(location.search).has('metricas'),
  videosNuevos: [],
  colocacion: {},
  llevando: null,
  apuntado: null,
  velaEnMano: true,
  mallaLibros: null,
  oclusores: [],
  entrar: () => {},
  recargar: async () => {
    const [{ catalogo, origen, aviso }, guardada] = await Promise.all([cargarCatalogo(), leerColocacion()]);
    const huecos = calcularHuecos();
    const antes = get();
    const colocacion = guardada ?? antes.colocacion;
    // Los índices cambian con el catálogo: la ficha abierta y la película en pantalla se siguen por su id.
    const mismo = (i: number | null) => {
      const id = i !== null ? antes.catalogo?.elementos[i]?.id : undefined;
      const nuevo = id ? catalogo.elementos.findIndex((e) => e.id === id) : -1;
      return nuevo >= 0 ? nuevo : null;
    };
    set({
      catalogo,
      origen,
      aviso,
      huecos,
      colocacion,
      distribucion: distribuir(catalogo, huecos, colocacion),
      seleccionado: mismo(antes.seleccionado),
      // Si la película ya no está en el catálogo, Cine.tsx apaga el proyector.
      cine: { ...antes.cine, indice: mismo(antes.cine.indice) },
      mirando: null,
      llevando: null,
      apuntado: null,
    });
  },
  abrirFicha: (indice, desde) => set({ seleccionado: indice, fichaDesde: desde }),
  cerrarFicha: () => set((s) => ({ seleccionado: null, vista: s.fichaDesde === 'lista' ? 'lista' : 'portada' })),
  llevar: (indice) => {
    set({ llevando: indice, apuntado: null, seleccionado: null });
    get().entrar();
  },
  dejar: () => {
    const s = get();
    const el = s.llevando !== null ? s.catalogo?.elementos[s.llevando] : undefined;
    if (!el || !s.apuntado) return;
    const hueco = claveHueco(s.huecos[s.apuntado.hueco]);
    const { balda } = s.apuntado;
    colocar({ ...s.colocacion, [el.id]: { hueco, balda, orden: Date.now() } }, () => guardarSitio(el.id, hueco, balda));
  },
  devolver: (indice) => {
    const s = get();
    if (indice === undefined) return colocar({}, vaciarColocacion);
    const el = s.catalogo?.elementos[indice];
    if (!el || !(el.id in s.colocacion)) return;
    const resto = { ...s.colocacion };
    delete resto[el.id];
    colocar(resto, () => quitarSitio(el.id));
  },
  };
});
