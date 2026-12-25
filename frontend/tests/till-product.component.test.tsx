import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { StockDetailPage } from '../src/features/inventory/pages/StockDetailPage'
import { useAuthStore } from '../src/stores/useAuthStore'
import { SalePage } from '../src/features/sales/pages/SalePage'
import { useCartStore } from '../src/stores/useCartStore'

vi.mock('../src/components/ui/ScanPanel', () => ({
  ScanPanel: ({ onCode }: { onCode: (code: string) => void }) =>
    <button onClick={() => onCode('123456789012')}>Quét thử</button>,
}))

afterEach(() => {
  cleanup()
  useAuthStore.getState().signOut()
  useCartStore.getState().reset()
  vi.unstubAllGlobals()
})

it('offers both options for an unknown code and adds exactly one returned base unit', async () => {
  const posts: string[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.includes('/barcode/')) return Response.json({ message: 'Chưa có mã' }, { status: 404 })
    if (init.method === 'POST') {
      posts.push(url)
      const body = JSON.parse(String(init.body))
      return Response.json({ dataResponse: { ...body, id: 3, units: [{ ...body.units[0], id: 42 }] } })
    }
    return Response.json({ dataResponse: { items: [], page: 1, totalCount: 0 } })
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><MemoryRouter><SalePage /></MemoryRouter></QueryClientProvider>)
  fireEvent.click(screen.getByText('Quét thử'))
  await screen.findByText('Bán như hàng chưa khai báo')
  fireEvent.click(screen.getByText('Tạo nhanh sản phẩm'))
  expect(screen.getByText('0123456789012')).toBeTruthy()
  for (const [label, value] of [['Tên sản phẩm', 'Sữa'], ['Đơn vị', 'Chai'], ['Giá bán (đồng)', '15000']])
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  fireEvent.click(screen.getByText('Tạo và thêm vào giỏ'))
  await waitFor(() => expect(useCartStore.getState().lines).toHaveLength(1))
  expect(useCartStore.getState().lines[0]).toMatchObject({ unitId: 42, productName: 'Sữa', unitPrice: 15000, qty: 1 })
  expect(posts).toHaveLength(1)
  expect(posts[0]).toMatch(/\/api\/products\/quick$/)
})

it('submits the displayed price and base unit for owner approval', async () => {
  useAuthStore.getState().signIn({
    accessToken: 'test', refreshToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z',
    refreshTokenExpiresAt: '2099-02-01T00:00:00Z', user: { id: 1, role: 'owner', phone: '0900000001', name: 'Chủ' },
    serverNow: new Date().toISOString(), idleLockMinutes: 15, idleExpiresAt: new Date(Date.now() + 900000).toISOString(),
  }, 'password')
  let sent: unknown
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.endsWith('/api/products/3/approve-price')) sent = JSON.parse(String(init.body))
    if (url.includes('/api/products/3')) return Response.json({ dataResponse: {
      id: 3, name: 'Sữa', status: sent ? 'active' : 'incomplete', stocks: [],
      units: [{ id: 42, isBase: true, isActive: true, name: 'Chai', factor: 1, salePrice: 15000 }],
    } })
    return Response.json({ dataResponse: { items: [], totalCount: 0, page: 1, totalPages: 0 } })
  })
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/3']}>
    <Routes><Route path="/:productId" element={<StockDetailPage />} /></Routes>
  </MemoryRouter></QueryClientProvider>)
  fireEvent.click(await screen.findByRole('button', { name: /Duyệt giá 15.000đ/ }))
  await screen.findByText('Đã duyệt giá bán.')
  expect(sent).toEqual({ unitId: 42, salePrice: 15000 })
})
