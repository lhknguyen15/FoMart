import { vi } from 'vitest'

// jsdom không có hub. Mô phỏng riêng lớp truyền tin, giữ nguyên logic cache và phiên.
// realtime.component.test.tsx điều khiển các callback. Playwright dùng hub thật.
vi.mock('../src/app/changeConnection', () => ({ connect: () => () => undefined }))
