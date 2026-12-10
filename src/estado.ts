import type { InstancedMesh, Object3D } from 'three';
import { create } from 'zustand';
import type { Catalogo } from './catalogo/esquema';
import type { Distribucion } from './escena/distribucion';
import { cargarCatalogo } from './catalogo/cargar';
import { distribuir } from './escena/distribucion';
import { huecos as calcularHuecos, type Hueco, type ModoEscalera } from './escena/planos';

export type Vista = 'portada' | 'paseo' | 'lista';

export interface EstadoCine {
  /** Elemento del catálogo que se proyecta. */
  indice: number | null;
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
  /** Ventana para elegir vídeo abierta. */
  cartelera: boolean;
  cine: EstadoCine;
  pantalla: Object3D | null;
  metricasVisibles: boolean;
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
}

export const useEstado = create<Estado>()((set) => ({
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
  cartelera: false,
  cine: { indice: null, estado: 'vacio', duracion: 0, proporcion: 16 / 9, volumen: 0.8, silencio: false },
  pantalla: null,
  metricasVisibles: new URLSearchParams(location.search).has('metricas'),
  velaEnMano: true,
  mallaLibros: null,
  oclusores: [],
  entrar: () => {},
  recargar: async () => {
    const { catalogo, origen, aviso } = await cargarCatalogo();
    const huecos = calcularHuecos();
    set({ catalogo, origen, aviso, huecos, distribucion: distribuir(catalogo, huecos), seleccionado: null, mirando: null });
  },
  abrirFicha: (indice, desde) => set({ seleccionado: indice, fichaDesde: desde }),
  cerrarFicha: () => set((s) => ({ seleccionado: null, vista: s.fichaDesde === 'lista' ? 'lista' : 'portada' })),
}));
