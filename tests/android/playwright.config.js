import { defineConfig } from '@playwright/test';

// Runs against the real app on the running emulator or connected phone: npm run test:android
// It erases the app's data there.
export default defineConfig({
  testDir: '.',
  workers: 1, // one device
  reporter: 'list',
  timeout: 120_000,
  expect: { timeout: 20_000 },
  globalSetup: './install.js',
});
