import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { readPackage } from './scripts/appInfo.js';
import { licencesPlugin } from './scripts/licences.js';

const { version, homepage } = readPackage();

export default defineConfig({
  plugins: [react(), licencesPlugin()],
  // Settings → About shows them; they are set only in package.json.
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __APP_HOMEPAGE__: JSON.stringify(homepage),
  },
  // MapLibre is most of the bundle and is needed on the first screen.
  build: { chunkSizeWarningLimit: 1600 },
  // Watching these keeps their folders open, and Capacitor and the browser tests then cannot replace them.
  server: { watch: { ignored: ['**/android/**', '**/dist-e2e/**', '**/test-results/**'] } },
  test: { include: ['tests/unit/**/*.test.js'] },
});
