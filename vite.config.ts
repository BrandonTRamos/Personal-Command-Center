import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // A new version waits until the user taps Refresh in the update banner (src/components/UpdateBanner.tsx).
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      // Push notification handlers, added to the generated service worker.
      workbox: { importScripts: ['push-sw.js'] },
      manifest: {
        name: 'Command Center',
        short_name: 'Command',
        description: 'Daily brief, calendar and tasks.',
        theme_color: '#F6F6F4',
        background_color: '#F6F6F4',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          // Renamed from icon-*.png when the icon changed, so installed apps pick up the new one.
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
