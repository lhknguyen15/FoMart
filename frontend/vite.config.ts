import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Dev: HTTPS (camera điện thoại chỉ chạy qua HTTPS) và mở ra mạng LAN để điện thoại cùng Wi-Fi truy cập.
// /api được proxy sang FoMart.Api nên frontend gọi đường dẫn tương đối, không vướng CORS.
export default defineConfig({
  plugins: [react(), tailwindcss(), ...(process.env.FOMART_TEST_HTTP === '1' ? [] : [basicSsl()])],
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
