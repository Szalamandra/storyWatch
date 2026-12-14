import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // MapLibre is most of the bundle and is needed on the first screen.
  build: { chunkSizeWarningLimit: 1500 },
  // Watching android/ keeps its folders open, and on some drives Capacitor then cannot replace them.
  server: { watch: { ignored: ['**/android/**'] } },
  test: { include: ['tests/unit/**/*.test.js'] },
});
