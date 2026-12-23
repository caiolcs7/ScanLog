import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// Gera public/relatorio/vendor/stoq-etiqueta.js (window.StoqEtiqueta) para o espelho.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: fileURLToPath(
      new URL('../../public/relatorio/vendor', import.meta.url),
    ),
    emptyOutDir: false,
    minify: true,
    lib: {
      entry: fileURLToPath(new URL('./entrada.ts', import.meta.url)),
      name: 'StoqEtiqueta',
      formats: ['iife'],
      fileName: () => 'stoq-etiqueta.js',
    },
  },
});
