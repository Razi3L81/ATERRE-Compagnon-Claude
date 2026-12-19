import { defineConfig } from 'vite';

export default defineConfig({
  clearScreen: false,
  // Ne scanner que l'app principale : VerseTime (public/versetime) a ses propres imports « three ».
  optimizeDeps: { entries: ['index.html'] },
  server: {
    port: 1420,
    strictPort: true,
    // Ne pas surveiller les fichiers de compilation Rust (cause de l'erreur EBUSY sous Windows).
    watch: { ignored: ['**/src-tauri/**', '**/public/versetime/**'] },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
  build: { target: 'es2021', minify: 'esbuild', sourcemap: false },
});
