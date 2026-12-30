import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { SalePage } from '../src/features/sales/pages/SalePage'
import { useCartStore } from '../src/stores/useCartStore'
import { useAuthStore } from '../src/stores/useAuthStore'
import { remember } from '../src/offline/db'
import { receiptAccount } from '../src/offline/useOfflineSales'

afterEach(() => {
  cleanup()
  useAuthStore.getState().signOut()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function checkout(cached = false, id = 1) {
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  useAuthStore.getState().signIn({
    accessToken: 'test', refreshToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z',
    refreshTokenExpiresAt: '2099-02-01T00:00:00Z', user: { id, role: 'staff', phone: '0900000002', name: 'A' },
    serverNow: new Date().toISOString(), idleLockMinutes: 15, idleExpiresAt: new Date(Date.now() + 900000).toISOString(),
  }, 'pin')
  const read = vi.fn(async (url: string) => url.includes('offline-catalog')
    ? cached ? Response.json({ statusCode: 200, dataResponse: { generatedAt: new Date().toISOString(), locationId: 1, items: [] } })
      : new Response(null, { status: 503 })
    : Response.json({ statusCode: 200, dataResponse: { items: [], total: 0 } }))
  vi.stubGlobal('fetch', read)
  useCartStore.getState().addUndeclared('Túi', 2000, 2)
  const saleId = useCartStore.getState().saleId
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><MemoryRouter><SalePage /></MemoryRouter></QueryClientProvider>)
  return { id: saleId, read, reconnect() {
    online.mockReturnValue(true)
    act(() => { window.dispatchEvent(new Event('online')) })
  }, disconnect() {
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

async function ready(id: number) {
  const till = checkout(true, id)
  await screen.findByText(/giá cập nhật|danh mục đã tải|sẵn sàng bán ngoại tuyến/i)
  till.disconnect()
  const cash = await screen.findByRole('button', { name: /Thu tiền mặt và lưu trên máy/i })
  return { ...till, cash }
}

it('sorts quick buttons and adds the base unit twice offline without a lookup', async () => {
  const till = await ready(87)
  const item = { productId: 1, productName: 'Trứng', unitId: 5, unitName: 'Quả', trackExpiry: false,
    salePrice: 3000, barcode: null, factor: 1, quickButtonOrder: 2 }
  await remember(receiptAccount(87), { generatedAt: new Date().toISOString(), locationId: 1, items: [
    item, { ...item, productId: 2, unitId: 6, productName: 'Chanh', quickButtonOrder: 1 },
    { ...item, unitId: 7, unitName: 'Vỉ', factor: 10, quickButtonOrder: null },
  ] })
  const grid = await screen.findByRole('group', { name: 'Bán nhanh' })
  const buttons = grid.querySelectorAll('button')
  expect(buttons).toHaveLength(2)
  expect(buttons[0].textContent).toContain('Chanh')
  till.read.mockClear()
  fireEvent.click(buttons[1])
  fireEvent.click(buttons[1])
  expect(useCartStore.getState().lines.find(l => l.unitId === 5)?.qty).toBe(2)
  expect(till.read).not.toHaveBeenCalled()
})

it('U03 double checkout persists one cash receipt and a different cashier cannot see it', async () => {
  const till = await ready(21)
  fireEvent.click(till.cash)
  fireEvent.click(till.cash)
  await screen.findByText(/Đã lưu trên máy/i)
  expect(useCartStore.getState().saleId).not.toBe(till.id)
  expect(await screen.findByText(/Chờ gửi 1/i)).toBeTruthy()
  cleanup()
  useAuthStore.getState().signOut()
  await ready(22)
  expect(screen.queryByText(/Chờ gửi 1/i)).toBeNull()
})

it('U03 quota failure leaves the original sale and cart available', async () => {
  const till = await ready(23)
  vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(() => {
    throw new DOMException('Full', 'QuotaExceededError')
  })
  fireEvent.click(till.cash)
  await screen.findByText(/không lưu được.*máy/i)
  expect(screen.queryByText(/đã lưu trên máy/i)).toBeNull()
  expect(useCartStore.getState().saleId).toBe(till.id)
  expect(useCartStore.getState().lines).toHaveLength(1)
})

it('U05 conflict is retained for review without a new ID or automatic retries', async () => {
  const till = await ready(24)
  fireEvent.click(till.cash)
  await screen.findByText(/Đã lưu trên máy/i)
  till.read.mockImplementation(async url => url.endsWith('/sales/offline')
    ? Response.json({ message: 'Giá đã đổi' }, { status: 409 })
    : Response.json({ statusCode: 200, dataResponse: { items: [], total: 0 } }))
  till.reconnect()
  await screen.findByText(/Giá đã đổi/i)
  expect(till.read.mock.calls.filter(([url]) => url.endsWith('/sales/offline'))).toHaveLength(1)
  expect(screen.getByText(/không thu lại/i)).toBeTruthy()
})
