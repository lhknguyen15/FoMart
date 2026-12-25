import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Chỉ DOM mô phỏng trong Node; không mở trình duyệt hoặc điều khiển UI desktop.
export default defineConfig({ plugins: [react()], test: { environment: 'jsdom', setupFiles: ['./tests/setup.ts'], include: ['tests/**/*.component.test.tsx'], restoreMocks: true } })
