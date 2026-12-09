import path from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { pluginArchivos } from './servidor/pluginArchivos.ts';

export default defineConfig({
  plugins: [react(), pluginArchivos(path.resolve(import.meta.dirname, 'catalogo', 'catalogo.json'))],
  // Solo en este ordenador: el servidor no escucha en la red local.
  server: { host: 'localhost', port: 5180, strictPort: true },
  preview: { host: 'localhost', port: 5181, strictPort: true },
  test: { environment: 'node' },
});
