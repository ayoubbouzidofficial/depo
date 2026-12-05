import { defineConfig } from '@vite-pwa/assets-generator/config'

// Regenerate icons: npx pwa-assets-generator
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    transparent: { sizes: [64, 192, 512], favicons: [[48, 'favicon.ico']], padding: 0 },
    // Maskable / Apple: black background with safe padding so the D is never clipped
    maskable: { sizes: [512], padding: 0.3, resizeOptions: { background: '#000000' } },
    apple: { sizes: [180], padding: 0.12, resizeOptions: { background: '#000000' } },
  },
  images: ['public/logo.svg'],
})
