import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { pluginArchivos } from './servidor/pluginArchivos.ts';

export default defineConfig({
  plugins: [react(), pluginArchivos(import.meta.dirname)],
  // Solo en este ordenador: el servidor no escucha en la red local.
  server: {
    host: 'localhost',
    port: 5180,
    strictPort: true,
    watch: { ignored: ['**/catalogo/**', '**/biblioteca.config.json', '**/biblioteca.colocacion.json', '**/biblioteca.jellyfin.json'] },
  },
  preview: { host: 'localhost', port: 5181, strictPort: true },
  test: { environment: 'node' },
});
