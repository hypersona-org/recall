import vue from '@vitejs/plugin-vue'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { overnightDocument } from './overnight/agent.mjs'
import { clientDocument } from './scripts/client-document.mjs'
import { legalPages } from './scripts/legal.mjs'

// The browser tests (e2e/) run the app with each kind kept in memory: with RECALL_E2E set, the app's store and the SDK's
// sync resolve to the stand-ins in e2e/. Builds for Pages never set it.
const e2e = (file: string) => fileURLToPath(new URL(`./e2e/${file}`, import.meta.url))
const memoryBoard: Plugin = {
  name: 'recall-e2e-memory-board',
  enforce: 'pre',
  resolveId(source, importer) {
    if (source === '@hypersona-org/sdk/sync') return e2e('fake-sync.ts')
    if (source === './store' && importer?.endsWith('/src/App.vue')) return e2e('fake-store.ts')
  },
}

// The browser tests also run under the content security policy the app is served with (public/_headers), so a screen that
// needs something the policy refuses fails there, and not first for people.
const policy = () => {
  const line = /Content-Security-Policy: (.+)/.exec(readFileSync(new URL('./public/_headers', import.meta.url), 'utf8'))
  if (!line) throw new Error('public/_headers has no Content-Security-Policy')
  return { 'Content-Security-Policy': line[1] }
}

// The app is served from the root of https://recall.hypersona.org/. BASE_PATH serves it from a subpath instead.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    ...(process.env.RECALL_E2E ? [memoryBoard] : []),
    clientDocument('Recall'),
    // The night agent's own identity, a client of its own next to the app (overnight/README.md).
    overnightDocument(),
    legalPages('Recall'),
    vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('hypersona-') } } }),
    VitePWA({
      // Installable, and the app shell opens offline. Only the build's own files and the fonts are cached: the data
      // lives in the person's Hypersona and syncs on its own, so no request to Hypersona goes through the cache.
      // A new version waits until the app is next opened, so it never reloads the page in the middle of a sign-in.
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Recall', short_name: 'Recall', description: 'A board you share with your agents, in your own Hypersona.',
        theme_color: '#ffffff', background_color: '#ffffff', display: 'standalone', start_url: '.', scope: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Each app names its own caches, so apps that share an origin never mix them.
        cacheId: 'recall',
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
        // The legal pages are pages of their own (scripts/legal.mjs), not the app.
        navigateFallbackDenylist: [/\/legal\//],
        runtimeCaching: [
          { urlPattern: /^https:\/\/fonts\.googleapis\.com\//, handler: 'StaleWhileRevalidate', options: { cacheName: 'recall-font-styles' } },
          { urlPattern: /^https:\/\/fonts\.gstatic\.com\//, handler: 'CacheFirst',
            options: { cacheName: 'recall-font-files', expiration: { maxEntries: 20, maxAgeSeconds: 365 * 24 * 3600 }, cacheableResponse: { statuses: [0, 200] } } },
        ],
      },
    }),
  ],
  server: process.env.RECALL_E2E ? { headers: policy() } : {},
  build: { target: 'es2022' },
})
