import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pluginArchivos } from './servidor/pluginArchivos.ts';

/** La red local solo se abre si el dueño lo ha pedido desde la portada (queda apuntado en biblioteca.config.json). */
function redLocal(): boolean {
  try {
    return (JSON.parse(readFileSync(path.join(import.meta.dirname, 'biblioteca.config.json'), 'utf8')) as { redLocal?: unknown }).redLocal === true;
  } catch {
    return false;
  }
}
const host = redLocal() ? true : 'localhost';

export default defineConfig({
  plugins: [react(), pluginArchivos(import.meta.dirname)],
  // Por defecto solo en este ordenador; con la red local abierta, también para los equipos de la misma red.
  server: {
    host,
    // Archivos privados del proyecto que nunca se sirven tal cual (la página los pide por /api).
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/biblioteca.*.json', '**/catalogo/catalogo.json'] },
    port: 5180,
    strictPort: true,
    watch: { ignored: ['**/catalogo/**', '**/biblioteca.config.json', '**/biblioteca.colocacion.json', '**/biblioteca.jellyfin.json'] },
  },
  preview: { host, port: 5181, strictPort: true },
  test: { environment: 'node' },
});
