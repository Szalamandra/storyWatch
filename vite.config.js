import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // MapLibre is most of the bundle and is needed on the first screen.
  build: { chunkSizeWarningLimit: 1600 },
  // Watching these keeps their folders open, and Capacitor and the browser tests then cannot replace them.
  server: { watch: { ignored: ['**/android/**', '**/dist-e2e/**', '**/test-results/**'] } },
  test: { include: ['tests/unit/**/*.test.js'] },
});
