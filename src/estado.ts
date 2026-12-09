import type { InstancedMesh, Object3D } from 'three';
import { create } from 'zustand';
import type { Catalogo } from './catalogo/esquema';
import type { Distribucion } from './escena/distribucion';
import type { Hueco, ModoEscalera } from './escena/planos';

export type Vista = 'portada' | 'paseo' | 'lista';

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
  metricasVisibles: boolean;
  errorPuntero?: string;
  /** Referencias de la escena compartidas con la interacción. */
  mallaLibros: InstancedMesh | null;
  oclusores: Object3D[];
  /** Pide bloquear el puntero y entrar a pasear (lo rellena Jugador). */
  entrar: () => void;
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
  metricasVisibles: new URLSearchParams(location.search).has('metricas'),
  mallaLibros: null,
  oclusores: [],
  entrar: () => {},
  abrirFicha: (indice, desde) => set({ seleccionado: indice, fichaDesde: desde }),
  cerrarFicha: () => set((s) => ({ seleccionado: null, vista: s.fichaDesde === 'lista' ? 'lista' : 'portada' })),
}));
