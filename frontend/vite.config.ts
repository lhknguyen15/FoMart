import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Dev: HTTPS (camera điện thoại chỉ chạy qua HTTPS) và mở ra mạng LAN để điện thoại cùng Wi-Fi truy cập.
// /api được proxy sang FoMart.Api nên frontend gọi đường dẫn tương đối, không vướng CORS.
export default defineConfig({
  plugins: [
    react(), tailwindcss(), ...(process.env.FOMART_TEST_HTTP === '1' ? [] : [basicSsl()]),
    VitePWA({
      injectRegister: 'script-defer',
      registerType: 'prompt',
      manifest: {
        name: 'FoMart · Bán hàng và tồn kho', short_name: 'FoMart', lang: 'vi',
        start_url: '/', scope: '/', display: 'standalone', background_color: '#f7f9f8', theme_color: '#0f6b54',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
          // The PDF price list needs live catalog data. Keep its fonts and renderer off the offline till.
          globIgnores: ['**/priceList-*.js'],
        globPatterns: ['**/*.{js,css,html,png,svg,woff2,wasm}'],
        maximumFileSizeToCacheInBytes: 5000000,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/(api|health|swagger)(\/|\?|$)/],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        // Tách runtime dùng chung để cache độc lập; giữ ngưỡng cảnh báo bundle mặc định.
        codeSplitting: { groups: [{ name: 'react-runtime', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ }] },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: process.env.FOMART_TEST_API_URL ?? 'http://localhost:5224', changeOrigin: true },
      '/health': { target: process.env.FOMART_TEST_API_URL ?? 'http://localhost:5224', changeOrigin: true },
    },
  },
})
