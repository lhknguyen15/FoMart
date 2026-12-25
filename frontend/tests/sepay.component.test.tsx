import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { router } from '../src/app/router'
import { useAuthStore } from '../src/stores/useAuthStore'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); useAuthStore.setState({ session: null }) })
function show(role: 'staff' | 'owner', route: string) {
  useAuthStore.setState({ session: { loginId: 'test', user: { id: 1, role, name: 'Test', phone: '0900000001' },
    accessToken: 'mock', refreshToken: 'mock', accessTokenExpiresAt: '2099-01-01T00:00:00Z' } })
  const read = vi.fn(async (url: string) => Response.json({ statusCode: 200, dataResponse:
    url.includes('/auth/session') ? { serverNow: new Date().toISOString(), idleExpiresAt: new Date(Date.now() + 900000).toISOString(), idleLockMinutes: 15 }
      : url.includes('stores/settings') ? { name: 'Test', payment: null, sePayReady: false, version: '1', expiryWarnDays: 7, reorderCoverDays: 7, staffCanSeeCost: false }
      : url.includes('payments') ? { items: [], total: 0 } : [] }))
  vi.stubGlobal('fetch', read)
  render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={createMemoryRouter(router.routes, { initialEntries: [route] })} /></QueryClientProvider>)
  return read
}
it('U01 shows the SePay switch without collecting secrets', async () => {
  show('owner', '/cai-dat/cua-hang')
  expect((await screen.findByRole('checkbox', { name: /SePay/ }) as HTMLInputElement).checked).toBe(false)
  expect(screen.queryByLabelText(/secret|khóa bí mật/i)).toBeNull()
})
it('U04 owner sees empty reconciliation queue', async () => {
  show('owner', '/doi-soat')
  expect(await screen.findByText(/Không có giao dịch/)).toBeTruthy()
})
it('U04 staff cannot query reconciliation', async () => {
  const read = show('staff', '/doi-soat')
  expect(await screen.findByText(/Chỉ chủ tiệm/)).toBeTruthy()
  expect(read.mock.calls.some(([path]) => path.includes('/api/payments'))).toBe(false)
})
