import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { DraftReceipt } from '../src/features/purchasing/components/DraftReceipt'
import type { GoodsReceiptResponse } from '../src/api/purchasing'
import { useAuthStore } from '../src/stores/useAuthStore'

vi.mock('../src/components/ui/ScanPanel', () => ({
  ScanPanel: ({ onCode }: { onCode: (code: string) => void }) =>
    <button onClick={() => onCode('123456789012')}>Quét thử</button>,
}))

afterEach(() => {
  cleanup()
  useAuthStore.getState().signOut()
  vi.unstubAllGlobals()
})

function setup(order = false, missing = false) {
  useAuthStore.getState().signIn({
    accessToken: 'test', refreshToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z',
    refreshTokenExpiresAt: '2099-02-01T00:00:00Z', user: { id: 2, role: 'staff', phone: '0900000002', name: 'An' },
    serverNow: new Date().toISOString(), idleLockMinutes: 15, idleExpiresAt: new Date(Date.now() + 900000).toISOString(),
  }, 'password')
  const posts: unknown[] = []
  const urls: string[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    urls.push(url)
    if (url.includes('/barcode/')) return Response.json({ message: 'Chưa có mã' }, { status: 404 })
    if (init.method === 'POST') {
      const body = JSON.parse(String(init.body))
      posts.push(body)
      return Response.json({ dataResponse: { ...body, id: 3, units: [{ ...body.units[0], id: 42, isActive: true }] } })
    }
    return Response.json({ dataResponse: [] })
  })
  const receipt = { id: 1, supplierId: 10, locationId: 1, status: 'draft', total: null,
    pricesHidden: true, purchaseOrderId: order ? 2 : null, missingPriceLines: missing ? 1 : 0,
    lines: missing ? [{ id: 1, unitPrice: null, qty: 2, productName: 'Trà' }] : [] } as GoodsReceiptResponse
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><MemoryRouter><DraftReceipt receipt={receipt} /></MemoryRouter></QueryClientProvider>)
  return { posts, urls }
}

it('lets staff create a pending product without assigning a supplier or automatically adding a receipt line', async () => {
  const { posts, urls } = setup()
  fireEvent.click(screen.getByText('Quét thử'))
  await screen.findByText('0123456789012')
  expect(screen.queryByText('Quét thử')).toBeNull()
  for (const [label, value] of [['Tên sản phẩm', 'Sữa'], ['Đơn vị', 'Chai'], ['Giá bán (đồng)', '15000']])
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  fireEvent.click(screen.getByText('Tạo và nhập'))
  await screen.findByText('Số Chai')
  expect(screen.queryByText(/Giá nhập mỗi/)).toBeNull()
  expect(urls.some(url => url.includes('last-price'))).toBe(false)
  expect(urls.some(url => url.endsWith('/products/quick'))).toBe(true)
  expect(posts).toMatchObject([{ defaultSupplierId: null, units: [{ barcode: '0123456789012', salePrice: 15000 }] }])
})

it('blocks unknown barcodes on an order', async () => {
  setup(true)
  fireEvent.click(screen.getByText('Quét thử'))
  await screen.findByText(/Mã chưa có trong danh mục/)
  expect(screen.queryByText('Tạo và nhập')).toBeNull()
})

it('blocks completion for a direct receipt missing a cost', () => {
  setup(false, true)
  expect(screen.getByText('Hoàn tất nhập kho').hasAttribute('disabled')).toBe(true)
})
