import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router'
import { router } from '../src/app/router'
import { RequireAuth } from '../src/app/RequireAuth'
import { AppNav } from '../src/app/AppNav'
import { StockListPage } from '../src/features/inventory/pages/StockListPage'
import { useAuthStore } from '../src/stores/useAuthStore'

const path = '/dat-hang/goi-y'
const endpoint = '/api/purchase-orders/suggestions'
const a = {
  productId: 101, productName: 'A', supplierId: 10, supplierName: 'An', supplierStatus: 'active',
  minStock: 10, stock: '3', needsCount: true, baseUnitName: 'lon', soldBaseQty: '32',
  dailyAverage: '2.29', daysLeft: '1.31', unitId: 1012, unitName: 'lốc', factor: 6,
  unitSource: 'default', suggestedQty: '3', status: 'suggested',
}
const b = { ...a, productId: 102, productName: 'B', needsCount: false, minStock: 8, stock: '2',
  soldBaseQty: '28', dailyAverage: '2.00', daysLeft: '1.00', suggestedQty: '2', unitId: 1022 }
const c = { ...b, productId: 103, productName: 'C', minStock: 9, stock: '5', soldBaseQty: '10',
  dailyAverage: '0.71', daysLeft: '7.00', suggestedQty: null, status: 'not_needed', unitId: 1031, factor: 1, unitName: 'lon' }
const h = { ...c, productId: 108, productName: 'H', minStock: 5, stock: '1', soldBaseQty: '12',
  dailyAverage: '0.86', daysLeft: '1.17', unitId: null, unitName: null, factor: null, unitSource: 'missing', status: 'missing_unit' }
const d = { ...b, productId: 104, productName: 'D', supplierId: 20, supplierName: 'Bình', minStock: 5,
  stock: '0', soldBaseQty: '1', dailyAverage: '0.07', daysLeft: '0.00', unitId: 1042, factor: 24, unitName: 'thùng', suggestedQty: '1' }
const e = { ...d, productId: 105, productName: 'E', minStock: 4, stock: '-3', needsCount: true,
  soldBaseQty: '0', dailyAverage: '0.00', daysLeft: null, unitId: 1052, factor: 6, unitName: 'lốc' }
const f = { ...c, productId: 106, productName: 'F', minStock: 3, stock: '1', soldBaseQty: '7', dailyAverage: '0.50',
  daysLeft: '2.00', supplierId: null, supplierName: null, supplierStatus: 'missing', unitSource: 'base',
  unitId: 1061, suggestedQty: '3', status: 'suggested' }
const g = { ...f, productId: 107, productName: 'G', minStock: 2, stock: '0', soldBaseQty: '14',
  dailyAverage: '1.00', daysLeft: '0.00', supplierStatus: 'inactive', unitId: 1071, suggestedQty: '7' }
const fixture = {
  from: '2026-11-29', to: '2026-12-12', updatedAt: '2026-12-12T05:00:00Z', coverDays: 7,
  page: 1, pageSize: 25, totalCount: 8, suggestedCount: 6, items: [a,b,c,h,d,e,f,g],
}
const session = { accessToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z', refreshToken: 'test',
  user: { id: 1, name: 'Owner', role: 'owner' as const, phone: '0900000001' } }
const response = (data: unknown) => Response.json({ dataResponse: data, statusCode: 200, message: 'OK' })
const api = vi.fn<(url: string) => Promise<Response>>()
let client: QueryClient
let memory: ReturnType<typeof createMemoryRouter> | undefined
beforeEach(() => {
  useAuthStore.setState({ session })
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60000 } } })
  api.mockReset().mockImplementation(async () => response(fixture))
  vi.stubGlobal('fetch', api)
})
afterEach(() => {
  cleanup()
  memory?.dispose()
  memory = undefined
  client.clear()
  onlineManager.setOnline(true)
  vi.unstubAllGlobals()
  useAuthStore.setState({ session: null })
})

// Exercise the actual lazy route and request client. Only the HTTP boundary is stubbed.
function mount(search = '') {
  const route = router.routes.find(r => r.path === '/')?.children?.find(r => r.path === path.slice(1))
  expect(route, 'Thiếu route /dat-hang/goi-y theo 8438dcf').toBeDefined()
  memory = createMemoryRouter([{ ...route!, path, hydrateFallbackElement: <p>Opening</p> }], { initialEntries: [path + search] })
  render(<QueryClientProvider client={client}><RouterProvider router={memory} /></QueryClientProvider>)
  return memory
}
const button = (name: string) => screen.getByRole('button', { name })
const body = () => document.body.textContent ?? ''
const loaded = () => waitFor(() => expect(body()).toContain('2,29'))

it('U01 owner sidebar points at the suggestion route', () => {
  render(<MemoryRouter><AppNav variant="sidebar" /></MemoryRouter>)
  expect(screen.getByRole('link', { name: 'Gợi ý đặt hàng' }).getAttribute('href')).toBe(path)
})
it('U01 four mobile task tabs', () => {
  render(<MemoryRouter><AppNav variant="tabs" /></MemoryRouter>)
  expect(screen.getAllByRole('link')).toHaveLength(4)
})
it('U01 owner can open suggestions from stock', () => {
  api.mockImplementation(() => new Promise(() => {}))
  render(<QueryClientProvider client={client}><MemoryRouter><StockListPage /></MemoryRouter></QueryClientProvider>)
  expect(screen.getByRole('link', { name: 'Gợi ý đặt hàng' }).getAttribute('href')).toBe(path)
})
it('U02 staff cannot see the shortcut', () => {
  useAuthStore.setState({ session: { ...session, user: { ...session.user, role: 'staff' } } })
  render(<MemoryRouter><AppNav variant="sidebar" /></MemoryRouter>)
  expect(screen.queryByRole('link', { name: 'Gợi ý đặt hàng' })).toBeNull()
})
it('U02 switching from owner to staff hides cached data', async () => {
  mount()
  await loaded()
  const calls = api.mock.calls.length
  act(() => useAuthStore.setState({ session: { ...session, user: { ...session.user, role: 'staff' } } }))
  expect((await screen.findByRole('alert')).textContent).toMatch(/chủ tiệm/i)
  expect(body()).not.toContain('2,29')
  expect(api).toHaveBeenCalledTimes(calls)
})
it('U03 authentication keeps the deep link', async () => {
  useAuthStore.setState({ session: null })
  memory = createMemoryRouter([{ path, element: <RequireAuth><p>Đã mở</p></RequireAuth> },
    { path: '/dang-nhap', element: <p>Đăng nhập</p> }], { initialEntries: [path + '?page=2'] })
  render(<RouterProvider router={memory} />)
  await screen.findByText('Đăng nhập')
  const from = memory.state.location.state.from
  expect(from).toBe(path + '?page=2')
  useAuthStore.setState({ session })
  await act(async () => { await memory!.navigate(from) })
  await screen.findByText('Đã mở')
})
it('U04 loading, error and retry without a false empty state', async () => {
  let fail!: (error: Error) => void
  api.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject }))
  mount()
  await waitFor(() => expect(api).toHaveBeenCalled())
  expect(screen.getByRole('status').textContent).toMatch(/đang tải/i)
  fail(new Error('Offline'))
  await screen.findByRole('alert')
  expect(body()).not.toMatch(/không có mặt hàng/i)
  fireEvent.click(button('Thử lại'))
  await loaded()
})
it('U05 no eligible products', async () => {
  api.mockResolvedValueOnce(response({ ...fixture, totalCount: 0, suggestedCount: 0, items: [] }))
  mount()
  await screen.findByText(/không có mặt hàng|không có sản phẩm/i)
  expect(screen.queryByRole('button', { name: 'Về trang 1' })).toBeNull()
})
it('U05 out-of-range page offers recovery', async () => {
  api.mockResolvedValueOnce(response({ ...fixture, page: 99, items: [] }))
  mount('?page=99')
  fireEvent.click(await screen.findByRole('button', { name: 'Về trang 1' }))
  await loaded()
})
it('U06 F1 units and calculation', async () => {
  mount()
  await loaded()
  const url = new URL(api.mock.calls[0][0], 'https://example.test')
  expect(url.pathname).toBe(endpoint)
  expect(url.searchParams.get('page') ?? '1').toBe('1')
  expect(body()).toMatch(/8 mặt hàng dưới mức tối thiểu/)
  expect(body()).toContain('6 có gợi ý')
  expect(body()).toMatch(/3\s*lốc/)
  expect(body()).toContain('1,31')
  expect(body()).toMatch(/phiếu chưa nhận/i)
  fireEvent.click(screen.getAllByText(/Cách tính/i)[0])
  expect(body()).toMatch(/32\s*lon/)
  expect(body()).toContain('14 ngày')
})
it('U07 separate zero cover, no sales and no order', async () => {
  mount()
  await loaded()
  expect(body()).toMatch(/Chưa cần đặt/)
  expect(body()).toMatch(/0,00\s*ngày/)
  expect(body()).toMatch(/Chưa có lượt bán/)
  expect(body()).toMatch(/kiểm kê/i)
})
it('U08 missing configuration has textual reasons', async () => {
  mount()
  await loaded()
  expect(body()).toContain('Cần chọn nhà cung cấp')
  expect(body()).toMatch(/kiểm tra đơn vị/i)
  expect(body()).toMatch(/ngừng/i)
  expect(body()).toMatch(/đơn vị cơ sở/i)
})
it('U09 wide quantities and long name', async () => {
  const name = 'X'.repeat(200)
  api.mockResolvedValueOnce(response({ ...fixture, totalCount: 2, suggestedCount: 2,
    items: [{ ...a, productName: name, unitName: 'lon', factor: 1, stock: '0', soldBaseQty: '9007199254740993',
      dailyAverage: '643371375338642.36', daysLeft: '0.00', suggestedQty: '4503599627370497' },
    { ...e, stock: '-3000000000', factor: 1, unitName: 'lon', suggestedQty: '3000000000' }] }))
  mount()
  await waitFor(() => expect(body()).toContain(name))
  expect(body()).toContain('4.503.599.627.370.497')
  expect(body()).toContain('-3.000.000.000')
})
it.each(['0','bad','1.5','-1','2147483648'])('U10 invalid page %s never queries', async page => {
  mount('?page=' + page)
  expect((await screen.findByRole('alert')).textContent).toMatch(/hợp lệ/i)
  expect(api).not.toHaveBeenCalled()
})
const pageOne = { ...fixture, totalCount: 26, suggestedCount: 26,
  items: Array.from({ length: 25 }, (_, i) => ({ ...a, productId: i + 1, productName: 'Mặt hàng ' + (i + 1) })) }
const pageTwo = { ...pageOne, page: 2, items: [{ ...a, productId: 26, productName: 'Mặt hàng 26' }] }
it('U10 paging follows browser history', async () => {
  api.mockImplementation(async url => response(url.includes('page=2') ? pageTwo : pageOne))
  const r = mount()
  fireEvent.click(await screen.findByRole('button', { name: 'Sau' }))
  await waitFor(() => expect(body()).toContain('Mặt hàng 26'))
  expect(r.state.location.search).toContain('page=2')
  await act(async () => { await r.navigate(-1) })
  await waitFor(() => expect(body()).toContain('Mặt hàng 25'))
  await act(async () => { await r.navigate(1) })
  await waitFor(() => expect(body()).toContain('Mặt hàng 26'))
})
it('U11 a slow first page cannot overwrite page two', async () => {
  let finish!: (res: Response) => void
  api.mockImplementationOnce(() => new Promise(resolve => { finish = resolve })).mockResolvedValueOnce(response(pageTwo))
  const r = mount()
  await waitFor(() => expect(api).toHaveBeenCalled())
  await act(async () => { await r.navigate(path + '?page=2') })
  await waitFor(() => expect(body()).toContain('Mặt hàng 26'))
  await act(async () => { finish(response(pageOne)) })
  expect(body()).toContain('An')
  expect(body()).not.toContain('Mặt hàng 25')
})
it('U12 refresh failure preserves old time until success', async () => {
  api.mockResolvedValueOnce(response(fixture)).mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce(response({ ...fixture, updatedAt: '2026-12-12T05:01:00Z' }))
  mount()
  await loaded()
  fireEvent.click(button('Làm mới'))
  expect((await screen.findByRole('alert')).textContent).toMatch(/lần tải thành công|dữ liệu cũ/i)
  expect(body()).toContain('12:00')
  fireEvent.click(button('Làm mới'))
  await waitFor(() => expect(body()).toContain('12:01'))
})
it('U14 status announcement and accessible controls', async () => {
  mount()
  await loaded()
  expect(screen.getByRole('status').textContent).toMatch(/đã tải/i)
  expect(button('Làm mới').tabIndex).toBe(0)
  expect(screen.getByRole('heading', { name: 'Gợi ý đặt hàng' })).toBeTruthy()
})

it('U04 offline first visit explains why no data is available', async () => {
  onlineManager.setOnline(false)
  mount()
  expect((await screen.findByRole('alert')).textContent).toMatch(/mất kết nối/i)
  expect(api).not.toHaveBeenCalled()
  expect(body()).not.toContain('Đã tải')
})

it('U12 paused refresh labels the last result as stale', async () => {
  mount()
  await loaded()
  onlineManager.setOnline(false)
  fireEvent.click(button('Làm mới'))
  expect((await screen.findByRole('alert')).textContent).toMatch(/dữ liệu cũ/i)
  expect(body()).toContain('12:00')
  expect(body()).not.toContain('Đã tải')
})

it('U14 paging moves focus to the page heading', async () => {
  api.mockImplementation(async url => response(url.includes('page=2') ? pageTwo : pageOne))
  mount()
  const next = await screen.findByRole('button', { name: 'Sau' })
  next.focus()
  fireEvent.click(next)
  await waitFor(() => expect(body()).toContain('Mặt hàng 26'))
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Gợi ý đặt hàng' }))
})
