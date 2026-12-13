export interface ConfigBiblioteca {
  carpetas: string[];
  /** Carpetas de las que solo se catalogan los vídeos. */
  soloVideos: string[];
  maximo: number;
  /** La biblioteca también responde a los equipos de la misma red (invitados). */
  redLocal: boolean;
}
export interface ResultadoRegenerar {
  carpetas: string[];
  archivos: number;
  avisos: string[];
}
export const VERSION_CATALOGO: 1;
export const NOMBRE_CONFIG: string;
export const IGNORAR_CARPETAS: Set<string>;
export const IGNORAR_ARCHIVOS: Set<string>;
export const EXTENSIONES_VIDEO: Set<string>;
export const DESCARGA_A_MEDIAS: Set<string>;
export function construirCatalogo(
  raices: string[],
  opciones?: { maximo?: number; ocultos?: boolean; soloVideos?: string[]; avisar?: (m: string) => void },
): Promise<{ version: 1; generado: string; fuentes: { id: string; tipo: 'carpeta'; nombre: string; raiz: string }[]; elementos: { id: string; nombre: string; rutaRelativa: string; [k: string]: unknown }[] }>;
export function leerConfig(raizProyecto: string): Promise<ConfigBiblioteca>;
export function guardarConfig(raizProyecto: string, config: { carpetas: string[]; soloVideos?: string[]; maximo?: number; redLocal?: boolean }): Promise<ConfigBiblioteca>;
export function motivoRechazo(ruta: unknown): Promise<string | null>;
export function regenerarDesdeConfig(raizProyecto: string, avisar?: (m: string) => void): Promise<ResultadoRegenerar>;
export function idFuente(raiz: string): string;
export function idElemento(fuente: string, rutaRelativa: string): string;
export function extensionDe(nombre: string): string;
