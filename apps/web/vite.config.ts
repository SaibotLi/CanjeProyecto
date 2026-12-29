import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { platformBrand } from './src/config/platform'
import { commercialHtml } from './marketing-build'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    commercialHtml(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/app.svg', 'icons/apple-touch.png'],
      manifest: {
        name: `${platformBrand.name} — Cartas digitales`,
        short_name: platformBrand.name,
        description: 'Cartas digitales independientes para cada comercio.',
        lang: 'es-AR',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#090d12',
        theme_color: '#090d12',
        icons: [
          { src: '/icons/app-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/app-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/app-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          {
            src: '/icons/app.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        // Activate new shells without keeping every open tab on an obsolete build.
        // Do not claim/reload an existing page: edits and sessions stay in place;
        // the next navigation/reload uses the newly activated worker.
        skipWaiting: true,
        clientsClaim: false,
        globPatterns: ['**/*.{js,css,html,svg,woff2,webp,png,jpg}'],
        // The commercial website is deliberately outside the SPA fallback.
        // Its screenshots, logo and documents must not be downloaded by QR visits.
        globIgnores: [
          'assets/valhalla-table-poster-*.webp',
          'assets/{catalog,illustration-grid}-*.{js,css}',
          '**/menu-library/**', '**/marketing/**', '**/frames/**', '**/ranking/**', 'index.html', 'planes/**', 'contacto/**', 'privacidad/**',
          // These chunks are lazy routes or their feature-only dependencies.
          // A first QR scan must not install the admin/camera/reward UI. Offline
          // access to an unvisited private route fails explicitly at RouteErrorPage.
          'assets/{plus-jakarta-sans,playfair-display,space-grotesk}-*.woff2',
          'assets/{QuickProfileEditor,AvatarEditor,PurchaseRequests,AdminLayout,AdminPage,AdminCatalogPage,BusinessSettingsPage,AchievementSettingsPanel,BusinessSharePage,BusinessMetricsPage,PlatformPage,MfaPage,AccountInformationPage,PointsPage,RewardsPage,RankingPage,ProfilePage,OperatorPage,CardPaletteEditor,admin,loyalty,rewards,useLoyaltyRead,useAdminCatalog,rankingData,rewardData,browser,index}-*.{js,css}',
        ],
        navigateFallback: 'app.html',
        // /auth/* are SPA pages, not Auth API responses. API/private responses
        // are never runtime-cached; only the static application shell is cached.
        navigateFallbackDenylist: [
          /^\/api\//,
          /^\/$/,
          /^\/planes(?:\/|$)/,
          /^\/(?:contacto|privacidad)\/?$/,
          /^\/(?:sw\.js|manifest\.webmanifest|robots\.txt|sitemap\.xml)$/,
        ],
        runtimeCaching: [],
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  build: {
    rollupOptions: {
      output: { manualChunks(id) { if (/node_modules[\\/](?:react|react-dom|scheduler)[\\/]/.test(id)) return 'react-vendor' } },
      input: {
        index: resolve(process.cwd(), 'index.html'),
        app: resolve(process.cwd(), 'app.html'),
      },
    },
  },
})
