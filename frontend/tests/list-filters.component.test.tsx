import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { StockListPage } from '../src/features/inventory/pages/StockListPage'
import { StockDetailPage } from '../src/features/inventory/pages/StockDetailPage'
import { SaleListPage } from '../src/features/sales/pages/SaleListPage'

vi.mock('../src/components/ui/ScanPanel', () => ({
  ScanPanel: ({ onCode }: { onCode: (raw: string) => void }) => <button onClick={() => onCode('123456789012')}>Quét thử</button>,
}))

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

function open(path: string) {
  const calls: URL[] = []
  vi.stubGlobal('fetch', async (address: string) => {
    const url = new URL(address, 'http://localhost')
    calls.push(url)
    const page = { items: [] as unknown[], totalCount: 0, page: 1, totalPages: 1 }
    let data: unknown = page
    if (url.pathname === '/api/categories') data = [{ id: 4, name: 'Sữa', isActive: true }]
    if (url.pathname === '/api/locations') data = []
    if (url.pathname === '/api/products') data = { ...page, totalCount: 1, items: [
      { id: 8, name: 'Sữa hộp', categoryName: 'Sữa', status: 'active', totalStock: 1, minStock: 2, baseUnitName: 'Hộp' },
    ] }
    if (url.pathname === '/api/products/8') return Response.json({ message: 'Missing' }, { status: 404 })
    if (url.pathname === '/api/sales/sellers') data = [{ id: 12, name: 'Lan' }, { id: 13, name: 'Lan' }]
    return Response.json({ dataResponse: data })
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/ton-kho" element={<StockListPage />} />
      <Route path="/ton-kho/:productId" element={<StockDetailPage />} />
      <Route path="/hoa-don" element={<SaleListPage />} />
    </Routes>
  </MemoryRouter></QueryClientProvider>)
  return (endpoint: string) => Object.fromEntries(calls.filter(c => c.pathname === endpoint).at(-1)?.searchParams ?? [])
}

it('combines stock filters with a scanned UPC and keeps them on return from a missing product', async () => {
  const last = open('/ton-kho?stockFilter=low')
  await screen.findByRole('option', { name: 'Sữa' })
  fireEvent.change(screen.getByRole('combobox', { name: 'Nhóm hàng' }), { target: { value: '4' } })
  fireEvent.change(screen.getByRole('combobox', { name: 'Trạng thái sản phẩm' }), { target: { value: 'active' } })
  fireEvent.click(screen.getByText('Quét mã'))
  fireEvent.click(screen.getByText('Quét thử'))
  await waitFor(() => expect(last('/api/products')).toMatchObject({
    keyword: '0123456789012', categoryId: '4', stockFilter: 'low', status: 'active', page: '1',
  }))
  fireEvent.click(screen.getAllByText('Sữa hộp')[0]!)
  fireEvent.click(await screen.findByText('Về danh sách tồn kho'))
  expect((await screen.findByLabelText('Tìm sản phẩm') as HTMLInputElement).value).toBe('0123456789012')
  fireEvent.click(screen.getByText('Xóa bộ lọc'))
  await waitFor(() => expect(last('/api/products')).toEqual({ page: '1', pageSize: '30' }))
})

it('filters by seller id even for duplicate names and restores date after clearing the code', async () => {
  const last = open('/hoa-don?day=2026-01-01&paymentMethod=cash&status=paid')
  await screen.findByRole('option', { name: 'Lan · #13' })
  fireEvent.change(screen.getByLabelText('Người bán'), { target: { value: '13' } })
  const expected = { createdBy: '13', paymentMethod: 'cash', status: 'paid' }
  await waitFor(() => expect(last('/api/sales')).toMatchObject({ ...expected, from: '2026-01-01' }))
  fireEvent.change(screen.getByLabelText('Mã hóa đơn'), { target: { value: 'HD1' } })
  await waitFor(() => expect(last('/api/sales')).toMatchObject({ ...expected, keyword: 'HD1' }))
  expect(last('/api/sales')).not.toHaveProperty('from')
  fireEvent.change(screen.getByLabelText('Mã hóa đơn'), { target: { value: '' } })
  await waitFor(() => expect(last('/api/sales')).toMatchObject({ ...expected, to: '2026-01-01' }))
})
