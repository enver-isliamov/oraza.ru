import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
      },
      manifest: {
        id: '/',
        name: 'ORAZA — Крымскотатарское приложение',
        short_name: 'ORAZA',
        description: 'Приложение для крымских татар: расписание намазов, этно-календарь, обрядовый гид, Микро-Ярдым и Койдешлер',
        theme_color: '#10B981',
        background_color: '#ffffff',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        prefer_related_applications: false,
        orientation: 'portrait',
        lang: 'ru',
        dir: 'ltr',
        scope: '/',
        start_url: '/',
        categories: ['lifestyle', 'religion', 'education'],
        icons: [
          { src: '/icon-72x72.png', sizes: '72x72', type: 'image/png', purpose: 'any' },
          { src: '/icon-96x96.png', sizes: '96x96', type: 'image/png', purpose: 'any' },
          { src: '/icon-128x128.png', sizes: '128x128', type: 'image/png', purpose: 'any' },
          { src: '/icon-144x144.png', sizes: '144x144', type: 'image/png', purpose: 'any' },
          { src: '/icon-152x152.png', sizes: '152x152', type: 'image/png', purpose: 'any' },
          { src: '/icon-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icon-384x384.png', sizes: '384x384', type: 'image/png', purpose: 'any' },
          { src: '/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          {
            name: 'Расписание намазов',
            short_name: 'Намазы',
            description: '5 намазов, Кибла и Хиджра по городам Крыма',
            url: '/prayer-times',
            icons: [{ src: '/icon-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Микро-Ярдым',
            short_name: 'Ярдым',
            description: 'Срочная взаимопомощь и проверенные сборы',
            url: '/micro-yardym',
            icons: [{ src: '/icon-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Койдешлер 2.0',
            short_name: 'Койдешлер',
            description: 'Встречи сёл, карта Крыма и фотоотчёты',
            url: '/village-meetings',
            icons: [{ src: '/icon-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Режим Рамазан',
            short_name: 'Рамазан',
            description: 'Сухур, ифтар, трекер поста и каза',
            url: '/ramadan',
            icons: [{ src: '/icon-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/react-router-dom/') ||
            id.includes('/node_modules/react-router/') ||
            id.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react'
          }
          if (id.includes('/node_modules/@supabase/')) {
            return 'vendor-supabase'
          }
          if (id.includes('/node_modules/motion/') || id.includes('/node_modules/framer-motion/')) {
            return 'vendor-motion'
          }
          if (
            id.includes('/node_modules/i18next/') ||
            id.includes('/node_modules/react-i18next/') ||
            id.includes('/node_modules/i18next-browser-languagedetector/')
          ) {
            return 'vendor-i18n'
          }
          if (
            id.includes('/node_modules/@base-ui/') ||
            id.includes('/node_modules/lucide-react/') ||
            id.includes('/node_modules/sonner/') ||
            id.includes('/node_modules/date-fns/') ||
            id.includes('/node_modules/swr/')
          ) {
            return 'vendor-ui'
          }
          return undefined
        },
      },
    },
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    hmr: process.env.DISABLE_HMR === 'true' ? false : {
      protocol: 'wss',
      clientPort: 443,
    },
  },
})
