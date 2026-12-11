import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { readBuildInfo } from './scripts/iphone/buildInfo.ts'
import { pagePolicy, withoutHomeScreenTags, withPolicy } from './scripts/iphone/page.ts'

/** `vite build --mode iphone` builds what the iPhone app's native shell bundles (README, "iPhone app"). */
const IPHONE = 'iphone'

/**
 * The iPhone app's page: the Web app's, without what installs it to a home screen, and with the live site's
 * content security policy in the page, since hosting's headers don't reach bundled files (docs/security.md).
 */
function iphonePage(): Plugin {
  let policy = ''
  return {
    name: 'command-iphone-page',
    configResolved(config) {
      policy = pagePolicy(readFileSync(join(config.root, 'customHttp.yml'), 'utf8'))
    },
    transformIndexHtml: { order: 'pre', handler: (html) => withPolicy(withoutHomeScreenTags(html), policy) },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) =>
  mode === IPHONE
    ? {
        plugins: [
          react(),
          iphonePage(),
          // Makes no service worker and no manifest. It is here only so the Refresh banner's import resolves:
          // the iPhone app never renders the banner (App.tsx), so the bundler leaves its code out.
          VitePWA({ disable: true }),
        ],
        // Holds the service worker's push handlers and the home-screen icons, none of which the shell uses.
        publicDir: false,
        define: {
          // Records this build's commit and whether it came from `main` for the iPhone build banner.
          __IPHONE_BUILD__: JSON.stringify(readBuildInfo()),
        },
        build: { outDir: 'dist-iphone' },
      }
    : {
        plugins: [
          react(),
          VitePWA({
            // A new version waits until the user taps Refresh in the update banner (src/components/UpdateBanner.tsx).
            registerType: 'prompt',
            includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
            workbox: {
              // Push notification handlers, added to the generated service worker.
              importScripts: ['push-sw.js'],
              // Precache the app and the Latin Manrope font (so text looks right offline). Leave out the sign-in screen
              // (about 830 KB with its Amplify UI styles): it's only needed signed out, which needs the network anyway.
              globPatterns: ['**/*.{js,css,html}', 'assets/manrope-latin-wght-normal-*.woff2'],
              globIgnores: ['**/node_modules/**/*', 'sw.js', 'workbox-*.js', '**/SignInScreen-*'],
            },
            manifest: {
              name: 'Command Center',
              short_name: 'Command',
              description: 'Daily brief, calendar and tasks.',
              theme_color: '#F3F6F8',
              background_color: '#F3F6F8',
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
      },
)
