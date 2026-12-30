import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { DisposalCreatePage } from '../src/features/inventory/pages/DisposalCreatePage'
import { StockCountDetailPage } from '../src/features/inventory/pages/StockCountDetailPage'
import { useAuthStore } from '../src/stores/useAuthStore'

vi.mock('../src/components/ui/ScanPanel', () => ({
  ScanPanel: ({ onCode }: { onCode: (code: string) => void }) =>
    <button onClick={() => onCode('8931234567894')}>Quét thử</button>,
}))

afterEach(() => {
  cleanup()
  useAuthStore.getState().signOut()
  vi.unstubAllGlobals()
})

const product = { id: 9, name: 'Nước', stocks: [{ locationId: 1, qty: 52 }], units: [
  { id: 1, name: 'Chai', factor: 1, isBase: true, isActive: true },
  { id: 2, name: 'Thùng', factor: 24, isActive: true },
] }
const count = { id: 7, code: 'KK7', createdBy: 2, createdAt: new Date().toISOString(), status: 'counting', locationId: 1, lines: [] }
const envelope = (dataResponse: unknown) => Response.json({ dataResponse })
function mount(path: string, barcode?: Promise<Response>, countedQty?: number) {
  useAuthStore.setState({ session: { user: { id: 2, role: 'staff', phone: '0900000002', name: 'An' },
    accessToken: 'test', refreshToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z' } })
  const writes: unknown[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (init.method === 'PUT' || init.method === 'POST') {
      writes.push(JSON.parse(String(init.body)))
      return envelope(count)
    }
    if (url.includes('/barcode/')) return barcode ?? envelope({ productId: 9, unitId: 1 })
    if (url === '/api/products/9') return envelope(product)
    if (url === '/api/locations') return envelope([{ id: 1, name: 'Kệ', isActive: true }])
    if (url.startsWith('/api/stock?')) {
      const second = new URLSearchParams(url.split('?')[1]).get('page') === '2'
      return envelope({ items: [{ locationId: 1, lotId: second ? 22 : 11, lotNo: second ? 'B' : 'A', qty: second ? 2 : 50 }], totalPages: 2 })
    }
    if (url === '/api/stock-counts/7') return envelope(countedQty === undefined ? count : { ...count, lines: [{
      id: 1, productId: 9, productName: product.name, locationId: 1, locationName: 'Kệ', baseUnitName: 'Chai',
      units: product.units, countedQty, note: null, systemQty: null,
    }] })
    return envelope({ items: [] })
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/kiem-ke/:id" element={<StockCountDetailPage />} />
    <Route path="/xuat-huy/moi" element={<DisposalCreatePage />} />
  </Routes></MemoryRouter></QueryClientProvider>)
  return writes
}

it('requires an explicit count, accepts zero and focuses the scanned unit', async () => {
  const writes = mount('/kiem-ke/7')
  fireEvent.click(await screen.findByText('Quét thử'))
  const input = await screen.findByLabelText('Chai') as HTMLInputElement
  expect(document.activeElement).toBe(input)
  expect(input.value).toBe('')
  const save = screen.getByText('Lưu số đếm')
  expect(save.hasAttribute('disabled')).toBe(true)
  fireEvent.change(input, { target: { value: '0' } })
  fireEvent.click(save)
  await waitFor(() => expect(writes).toMatchObject([{ countedQty: 0, productId: 9, locationId: 1 }]))
})

it('converts mixed units to base stock', async () => {
  const writes = mount('/kiem-ke/7')
  fireEvent.click(await screen.findByText('Quét thử'))
  fireEvent.change(await screen.findByLabelText('Thùng'), { target: { value: '2' } })
  fireEvent.change(screen.getByLabelText('Chai'), { target: { value: '3' } })
  fireEvent.click(screen.getByText('Lưu số đếm'))
  await waitFor(() => expect(writes).toMatchObject([{ countedQty: 51 }]))
})

it.each([[0, '0', '0'], [51, '2', '3']] as const)('restores a saved count of %i without exposing system stock', async (qty, boxes, bottles) => {
  mount('/kiem-ke/7', undefined, qty)
  fireEvent.click(await screen.findByText('Sửa số đếm'))
  expect((screen.getByLabelText('Thùng') as HTMLInputElement).value).toBe(boxes)
  expect((screen.getByLabelText('Chai') as HTMLInputElement).value).toBe(bottles)
  expect(screen.queryByText(/Hệ thống lúc tạo/)).toBeNull()
})

const prefill = '/xuat-huy/moi?productId=9&locationId=1&qty=3&reason=expired&lotId='
it('preserves a prefilled lot beyond page one and blocks quantities above its balance', async () => {
  mount(prefill + '22')
  await screen.findByRole('option', { name: /Lô B/ })
  expect((screen.getByLabelText('Lô') as HTMLSelectElement).value).toBe('22')
  expect(screen.getByText('Thêm vào phiếu').hasAttribute('disabled')).toBe(true)
  fireEvent.change(screen.getByLabelText('Số Chai cần hủy'), { target: { value: '2' } })
  fireEvent.click(screen.getByText('Thêm vào phiếu'))
  await screen.findByLabelText('Bỏ dòng Nước')
})

it('requires an explicit replacement when the prefilled lot is gone', async () => {
  mount(prefill + '99')
  await screen.findByText(/Lô đã chọn không còn/)
  expect(screen.getByText('Thêm vào phiếu').hasAttribute('disabled')).toBe(true)
  fireEvent.change(screen.getByLabelText('Lô'), { target: { value: '11' } })
  expect(screen.getByText('Thêm vào phiếu').hasAttribute('disabled')).toBe(false)
})

it('blocks disposal submission until the next scan finishes', async () => {
  let resolve!: (response: Response) => void
  mount(prefill + '11', new Promise<Response>(done => { resolve = done }))
  await screen.findByRole('option', { name: /Lô A/ })
  fireEvent.click(screen.getByText('Thêm vào phiếu'))
  fireEvent.click(await screen.findByText('Quét thử'))
  expect(screen.getByText('Gửi chủ tiệm duyệt').hasAttribute('disabled')).toBe(true)
  resolve(envelope({ productId: 9, unitId: 2 }))
  await screen.findByLabelText('Số Thùng cần hủy')
})
