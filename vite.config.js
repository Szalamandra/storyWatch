import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // MapLibre is most of the bundle and is needed on the first screen.
  build: { chunkSizeWarningLimit: 1500 },
  test: { include: ['tests/unit/**/*.test.js'] },
});
