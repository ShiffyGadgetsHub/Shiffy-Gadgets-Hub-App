import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/**
 * Builds the two "install as app" manifests — one for admins, one for
 * staff — so each gets its own home-screen icon that opens straight to
 * its own sign-in page.
 *
 * The start URL carries the login access key (see src/lib/area.ts), which
 * is why these are generated from the env at build time instead of living
 * in /public. The key is already in the shipped JS bundle, so this adds no
 * new exposure; the manifest link itself is only added to the page for
 * signed-in users or a correctly-keyed login page (src/lib/appManifest.ts).
 */
function appManifests(): Plugin {
  let env: Record<string, string> = {}

  const manifest = (area: 'admin' | 'staff') => {
    const key = area === 'admin' ? env.VITE_ADMIN_ACCESS_KEY : env.VITE_STAFF_ACCESS_KEY
    const label = area === 'admin' ? 'Admin' : 'Staff'
    return JSON.stringify(
      {
        id: `/${area}`,
        name: `Shiffy Gadgets Hub ${label}`,
        short_name: `Shiffy ${label}`,
        description: 'Inventory, sales and customer balances for Shiffy Gadgets Hub.',
        start_url: `/${area}/login${key ? `?key=${encodeURIComponent(key)}` : ''}`,
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#f6f7fb',
        theme_color: '#0054e6',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      null,
      2
    )
  }

  return {
    name: 'app-manifests',
    configResolved(config) {
      env = loadEnv(config.mode, config.envDir || process.cwd(), 'VITE_')
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = req.url?.match(/^\/manifest-(admin|staff)\.webmanifest/)
        if (!m) return next()
        res.setHeader('Content-Type', 'application/manifest+json')
        res.end(manifest(m[1] as 'admin' | 'staff'))
      })
    },
    generateBundle() {
      for (const area of ['admin', 'staff'] as const) {
        this.emitFile({ type: 'asset', fileName: `manifest-${area}.webmanifest`, source: manifest(area) })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), appManifests()],
})
