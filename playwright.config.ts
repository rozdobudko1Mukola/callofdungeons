import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const CLEAN_START = 'cleanStart.spec.ts';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
  },
  // Spec розд. 15 п. 8: acceptance runs on a phone and on a tablet
  // (landscape: left column 380 px, two columns; DESIGN_SYSTEM розд. 8).
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] }, testIgnore: CLEAN_START },
    { name: 'tablet', use: { ...devices['Galaxy Tab S4 landscape'] }, testIgnore: CLEAN_START },
    // It empties the emulator, so it waits for all the others.
    { name: 'clean-start', use: { ...devices['Pixel 7'] }, testMatch: CLEAN_START, dependencies: ['phone', 'tablet'] },
  ],
  // Tests run against the production build (service worker, manifest),
  // talking to the Auth and Firestore emulators (`npm run test:e2e` starts them).
  webServer: {
    command: `VITE_FIREBASE_EMULATORS=1 npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
