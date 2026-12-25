import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { SalePage } from '../src/features/sales/pages/SalePage'
import { useCartStore } from '../src/stores/useCartStore'
import { useAuthStore } from '../src/stores/useAuthStore'

afterEach(() => {
  cleanup()
  useAuthStore.getState().signOut()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function checkout() {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  useAuthStore.getState().signIn({
    accessToken: 'test', refreshToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z',
    refreshTokenExpiresAt: '2099-02-01T00:00:00Z', user: { id: 1, role: 'staff', phone: '0900000002', name: 'A' },
    serverNow: new Date().toISOString(), idleLockMinutes: 15, idleExpiresAt: new Date(Date.now() + 900000).toISOString(),
  }, 'pin')
  const read = vi.fn(async (url: string) => url.includes('offline-catalog')
    ? new Response(null, { status: 503 })
    : Response.json({ statusCode: 200, dataResponse: { items: [], total: 0 } }))
  vi.stubGlobal('fetch', read)
  useCartStore.getState().addUndeclared('Túi', 2000, 2)
  const id = useCartStore.getState().saleId
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><MemoryRouter><SalePage /></MemoryRouter></QueryClientProvider>)
  return { id, disconnect() {
    online.mockReturnValue(false)
    act(() => { window.dispatchEvent(new Event('offline')) })
  } }
}

it('U02 online checkout remains available with a nonempty cart', () => {
  checkout()
  expect((screen.getByRole('button', { name: 'Chuyển khoản' }) as HTMLButtonElement).disabled).toBe(false)
  expect((screen.getByRole('button', { name: 'Xong · Tiền mặt' }) as HTMLButtonElement).disabled).toBe(false)
})

it('U02 offline blocks a new transfer without discarding the cart', async () => {
  const cart = checkout()
  cart.disconnect()
  await waitFor(() => expect((screen.getByRole('button', { name: 'Chuyển khoản' }) as HTMLButtonElement).disabled).toBe(true))
  expect(useCartStore.getState().saleId).toBe(cart.id)
  expect(useCartStore.getState().lines[0].qty).toBe(2)
})

it('U01 missing local catalog prevents cash collection and explains why', async () => {
  const cart = checkout()
  cart.disconnect()
  expect(await screen.findByText(/chưa có danh mục|chưa tải.*danh mục|không có danh mục/i)).toBeTruthy()
  expect((screen.getByRole('button', { name: /tiền mặt/i }) as HTMLButtonElement).disabled).toBe(true)
  expect(useCartStore.getState().saleId).toBe(cart.id)
})
