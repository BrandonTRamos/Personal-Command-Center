import react from '@vitejs/plugin-react'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { readBuildInfo } from './scripts/iphone/buildInfo.ts'
import { pagePolicy, withoutHomeScreenTags, withPolicy } from './scripts/iphone/page.ts'

/** `vite build --mode iphone` builds what the iPhone app's native shell bundles (README, "iPhone app"). */
const IPHONE = 'iphone'

// Keep React cacheable across app edits and group core shared modules without pulling lazy-only domain libs into startup.
const rolldownOptions = {
  output: {
    codeSplitting: {
      groups: [
        { name: 'react', test: /\/node_modules\/(?:react|react-dom|scheduler)\// },
        {
          name: 'common',
          test: /\/src\/(?:lib|components)\/(?!(?:aws|amplifyApps|netWorth|fidelity|holdings|orders|houseView|SettingsSheet|EventSheet))/,
          minShareCount: 3,
        },
      ],
    },
  },
}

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

// A real configuration lets the bundler drop the demo data and local-only hooks in both clients.
// The sandbox also writes a version-only stub. Keep that and dev mode on the runtime check.
export default defineConfig(({ mode, command }) => {
  const file = new URL('./amplify_outputs.json', import.meta.url)
  const configured =
    command === 'build' &&
    process.env.NODE_ENV !== 'development' &&
    existsSync(file) &&
    !!JSON.parse(readFileSync(file, 'utf8').trimStart())?.auth
  const define = { 'import.meta.env.CONFIGURED_BUILD': configured }
  return mode === IPHONE
    ? {
        plugins: [
          react(),
          iphonePage(),
          // Makes no service worker and no manifest. It is here only so the Refresh banner's import resolves:
          // the iPhone app never renders the banner (AppLayout.tsx), so the bundler leaves its code out.
          VitePWA({ disable: true }),
        ],
        // Holds the service worker's push handlers and the home-screen icons, none of which the shell uses.
        publicDir: false,
        define: {
          ...define,
          // Records this build's commit and whether it came from `main` for the iPhone build banner.
          IPHONE_BUILD_INFO: JSON.stringify(readBuildInfo()),
        },
        build: { outDir: 'dist-iphone', rolldownOptions },
      }
    : {
        define,
        build: { rolldownOptions },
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
              // and its styles. Signing in needs the network anyway.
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
      }
})
