/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { landing } from './vite/landing';

// Theme colors repeat tokens `bg` (DESIGN_SYSTEM розд. 3): the manifest
// cannot read CSS variables.
const BG = '#14110e';

export default defineConfig({
  plugins: [
    react(),
    landing(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon-180.png'],
      manifest: {
        name: 'Поклик Підземелля',
        short_name: 'Поклик',
        description: 'Лист персонажа й дашборд майстра для настільних рольових ігор',
        lang: 'uk',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: BG,
        theme_color: BG,
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // App shell incl. bundled fonts, so the app starts offline.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // The picture for messengers is never shown by the app.
        globIgnores: ['preview.png'],
        navigateFallback: '/index.html',
      },
    }),
  ],
  test: {
    // App unit tests only. Firestore rules tests use vitest.config.js (npm test).
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
    css: { modules: { classNameStrategy: 'non-scoped' } },
  },
});
