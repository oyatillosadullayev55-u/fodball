import { defineConfig } from 'vite';

export default defineConfig({
  // Nisbiy yo'llar: build'ni istalgan papkaga (GitHub Pages ham) joylash mumkin.
  base: './',
  server: { port: 5173, strictPort: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'three', test: /node_modules[\\/]three/ }],
        },
      },
    },
  },
});
