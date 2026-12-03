import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'

export default defineConfig({
  server: { host: true }, // lets your phone open the dev server over Wi-Fi
  build: {
    rolldownOptions: {
      output: {
        // Big libraries in their own files: after an app update, phones only re-download what changed
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
            { name: 'vendor', test: /node_modules[\\/](zod|i18next|react-i18next|@tanstack|framer-motion|motion-dom|motion-utils)[\\/]/ },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: { importScripts: ['push-sw.js'] }, // push + notification click handlers (public/push-sw.js)
      includeAssets: ['logo.svg', 'icons/apple-touch-icon-180x180.png', 'icons/favicon.ico'],
      manifest: {
        name: 'Depo',
        short_name: 'Depo',
        description: 'Split expenses, track debts and chat with friends.',
        theme_color: '#0F9D8A',
        background_color: '#0B0C0E',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icons/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
