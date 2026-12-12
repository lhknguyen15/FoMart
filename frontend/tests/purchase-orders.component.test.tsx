import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { router } from '../src/app/router'
import { useAuthStore } from '../src/stores/useAuthStore'

// UC-03, plan 63c19d5. Mock only HTTP and browser capabilities.
const root = '/dat-hang'
const create = root + '/tao'
const suggestions = root + '/goi-y'
const api = '/api/purchase-orders'
const session = { accessToken: 'fixture', accessTokenExpiresAt: '2099-01-01T00:00:00Z', refreshToken: 'fixture',
  user: { id: 1, name: 'O', role: 'owner' as const, phone: '0900000001' } }
const message = 'Đặt hàng An – DH00000001\n1. Nước cam – 4 lốc (6 lon/lốc)\n2. Mì gà – 2 thùng (30 gói/thùng)'
const detail = {
  id: 7, code: 'DH00000001', supplierId: 10, supplierName: 'An', createdBy: 1, status: 'ordered',
  createdAt: '2026-12-12T05:00:00Z', note: 'Gọi trước khi giao', hasSnapshot: true, lineCount: 2, message,
  lines: [
    { id: 71, lineNo: 1, productId: 101, productName: 'Nước cam', unitId: 1012, unitName: 'lốc',
      baseUnitName: 'lon', factor: 6, qty: 4, baseQty: 24, receivedQty: 0 },
    { id: 72, lineNo: 2, productId: 103, productName: 'Mì gà', unitId: 1032, unitName: 'thùng',
      baseUnitName: 'gói', factor: 30, qty: 2, baseQty: 60, receivedQty: 0 },
  ],
}
const suppliers = [{ id: 10, name: 'An', isActive: true }, { id: 20, name: 'Bình', isActive: true }]
function product(id: number, name: string, base: string, pack: string, factor: number, supplier: number | null, stock: number) {
  const unit = (index: number, label: string, size: number) => ({
    id: id * 10 + index, name: label, factor: size, barcode: null, isBase: index === 1,
    isActive: true, isDefaultPurchase: index === (factor === 1 ? 1 : 2), salePrice: size * 1000, hasTransactions: false,
  })
  const units = [unit(1, base, 1)]
  if (factor > 1) units.push(unit(2, pack, factor))
  if (id === 101) units.push(unit(3, 'thùng', 24))
  return { id, name, baseUnitName: base, minStock: 10, totalStock: stock, status: 'active', units,
    defaultSupplierId: supplier, defaultSupplierName: suppliers.find(s => s.id === supplier)?.name ?? null,
    stocks: [{ locationId: 1, locationName: 'Kệ bán', qty: stock }], needsCount: false }
}
const orange = product(101, 'Nước cam', 'lon', 'lốc', 6, 10, 3)
const milk = product(102, 'Sữa tươi', 'hộp', 'lốc', 6, 10, 2)
const tea = product(104, 'Trà xanh', 'chai', 'chai', 1, null, 1)
const products = [orange, milk, product(103, 'Mì gà', 'gói', 'thùng', 30, 20, 50), tea,
  product(105, 'Nước cam', 'lon', 'lốc', 4, 20, 0)]
const suggestion = (p: typeof orange, qty: string, sold: string, avg: string, days: string) => {
  const unit = p.units.find(u => u.isDefaultPurchase)!
  return { productId: p.id, productName: p.name, supplierId: p.defaultSupplierId, supplierName: p.defaultSupplierName,
    supplierStatus: p.defaultSupplierId ? 'active' : 'missing', minStock: p.minStock, stock: String(p.totalStock),
    needsCount: false, baseUnitName: p.baseUnitName, soldBaseQty: sold, dailyAverage: avg, daysLeft: days,
    unitId: unit.id, unitName: unit.name, factor: unit.factor, unitSource: 'default', suggestedQty: qty, status: 'suggested' }
}
const f1 = [suggestion(orange, '3', '32', '2.29', '1.31'), suggestion(milk, '2', '28', '2.00', '1.00'),
  suggestion(tea, '3', '7', '0.50', '2.00')]
const f3 = Array.from({ length: 26 }, (_, i) => product(201 + i, 'Hàng ' + (i + 1), 'lon', 'lốc', 6, 10, 3))
const response = (dataResponse: unknown, statusCode = 200, message = 'OK') =>
  Response.json({ dataResponse, statusCode, message, timestamp: detail.createdAt }, { status: statusCode })
const submit = vi.fn<(body: unknown) => Promise<Response>>()
function posted(index: number) {
  const call = submit.mock.calls[index]
  if (!call) throw new Error('Thiếu lần gửi phiếu số ' + (index + 1))
  return call[0]
}
const write = vi.fn<(value: string) => Promise<void>>()
const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
const fetchApi = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()
let items = f1
let saved: (Omit<typeof detail, 'message'> & { message: string | null }) | null
let orders: typeof detail[]
let client: QueryClient
let memory: ReturnType<typeof createMemoryRouter> | undefined

async function serve(url: string, init?: RequestInit) {
  const { pathname, searchParams } = new URL(url, 'https://example.test')
  const page = Number(searchParams.get('page') ?? 1)
  const paged = (rows: unknown[]) => ({ items: rows.slice((page - 1) * 25, page * 25), totalCount: rows.length, page, pageSize: 25 })
  if (pathname === api + '/suggestions') return response({ ...paged(items), from: '2026-11-29', to: '2026-12-12',
    updatedAt: detail.createdAt, coverDays: 7, suggestedCount: items.length })
  if (pathname === api && init?.method === 'POST') return submit(JSON.parse(String(init.body)))
  if (pathname === '/api/auth/refresh') return response({ ...session, accessToken: 'refreshed', refreshToken: 'rotated' })
  if (pathname === api) return response(paged(orders.filter(o =>
    (!searchParams.has('status') || o.status === searchParams.get('status')) &&
    (!searchParams.has('supplierId') || o.supplierId === Number(searchParams.get('supplierId'))))))
  if (pathname.startsWith(api + '/requests/')) return saved ? response(saved) : response(null, 404, 'Chưa tìm thấy')
  if (pathname === api + '/7') return saved ? response(saved) : response(null, 404, 'Không tìm thấy phiếu')
  if (pathname === '/api/suppliers') return response(suppliers)
  if (pathname === '/api/products') {
    const keyword = searchParams.get('keyword')?.toLowerCase() ?? ''
    return response(paged([...products, ...f3].filter(p => p.name.toLowerCase().includes(keyword))))
  }
  if (pathname.startsWith('/api/products/')) return response([...products, ...f3].find(p => pathname.endsWith('/' + p.id)))
  if (pathname.startsWith('/api/stores')) return response({ name: 'Tiệm thử' })
  return response(null, 404, 'Unexpected URL ' + pathname)
}

beforeEach(() => {
  items = f1
  orders = []
  saved = detail
  useAuthStore.setState({ session })
  submit.mockReset().mockImplementation(async () => response(detail, 201))
  write.mockReset().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: write } })
  vi.stubGlobal('fetch', fetchApi.mockReset().mockImplementation(serve))
})
function unmount() {
  cleanup()
  memory?.dispose()
  client?.clear()
}
afterEach(() => {
  unmount()
  sessionStorage.clear()
  vi.unstubAllGlobals()
  useAuthStore.setState({ session: null })
  if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
  else Reflect.deleteProperty(navigator, 'clipboard')
})
function mount(path: string) {
  const children = router.routes.find(r => r.path === '/')!.children!
  const route = path.replace(/\?.*$/, '').replace(/^\//, '').replace(/\/\d+$/, '/:id')
  expect(children.some(r => r.path === route), 'Thiếu route ' + route).toBe(true)
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  memory = createMemoryRouter(router.routes, { initialEntries: [path] })
  render(<QueryClientProvider client={client}><RouterProvider router={memory} /></QueryClientProvider>)
  return memory
}
const body = () => document.body.textContent ?? ''
const click = async (name: string | RegExp) => fireEvent.click(await screen.findByRole('button', { name }))
const choose = async (name: RegExp) => fireEvent.click(await screen.findByRole('checkbox', { name }))
const qty = (name: string) => screen.findByLabelText(new RegExp('Số lượng.*' + name, 'i')) as Promise<HTMLInputElement>
async function draft(includeMilk = false) {
  mount(suggestions)
  await choose(/Nước cam/)
  if (includeMilk) await choose(/Sữa tươi/)
  await click(/^Lập phiếu/)
  return qty('Nước cam')
}
async function preview() {
  const input = await draft()
  fireEvent.change(input, { target: { value: '4' } })
  await click('Xem lại')
  return screen.findByRole('button', { name: 'Xác nhận đặt hàng' })
}

it('U01 suggestions expose the order list and manual entry without adding task tabs', async () => {
  mount(suggestions)
  await screen.findByText('Nước cam')
  expect(screen.getAllByRole('link', { name: 'Phiếu đặt' }).some(a => a.getAttribute('href') === root)).toBe(true)
  expect(screen.getByRole('link', { name: 'Lập thủ công' }).getAttribute('href')).toBe(create)
})
it.each([root, create, root + '/7'])('U02 staff cannot read or post %s', async path => {
  useAuthStore.setState({ session: { ...session, user: { ...session.user, role: 'staff' } } })
  mount(path)
  expect((await screen.findByRole('alert')).textContent).toMatch(/chủ tiệm/i)
  expect(fetchApi.mock.calls.some(([url]) => url.includes(api))).toBe(false)
  expect(body()).not.toContain('DH00000001')
})
it('U02 switching roles clears visible owner data', async () => {
  mount(root + '/7')
  await screen.findByText('DH00000001')
  act(() => useAuthStore.setState({ session: { ...session, user: { ...session.user, role: 'staff' } } }))
  expect(body()).not.toContain('DH00000001')
})
it.each(['/7', '?supplierId=10&status=ordered&page=2'])('U03 preserve login return %s', async suffix => {
  useAuthStore.setState({ session: null })
  const r = mount(root + suffix)
  await waitFor(() => expect(r.state.location.pathname).toBe('/dang-nhap'))
  expect(r.state.location.state.from).toBe(root + suffix)
})
it('U04 F3 selection survives page changes and refresh', async () => {
  items = f3.map(p => suggestion(p, '3', '32', '2.29', '1.31'))
  const r = mount(suggestions)
  await choose(/Hàng 1\b/)
  await choose(/Hàng 25/)
  await click('Sau')
  await choose(/Hàng 26/)
  await act(async () => { await r.navigate(-1) })
  await click('Làm mới')
  await waitFor(() => expect(body()).toMatch(/Đã chọn 3/))
  await choose(/Hàng 25/)
  await click(/^Lập phiếu/)
  const input = await qty('Hàng 1')
  fireEvent.change(input, { target: { value: '7' } })
  await act(async () => { await client.invalidateQueries() })
  expect(input.value).toBe('7')
  expect((await qty('Hàng 26')).value).toBe('3')
  expect(screen.queryByLabelText(/Số lượng.*Hàng 25/i)).toBeNull()
})
it('U05 empty suggestions still allow manual orders', async () => {
  items = []
  mount(suggestions)
  fireEvent.click(await screen.findByRole('link', { name: 'Lập thủ công' }))
  await screen.findByRole('heading', { name: /Lập phiếu đặt hàng/ })
  expect(submit).not.toHaveBeenCalled()
})
it('U06 F1 remove milk, add noodles, confirm supplier and exact payload', async () => {
  const input = await draft(true)
  expect(input.value).toBe('3')
  fireEvent.change(input, { target: { value: '4' } })
  await click(/Bỏ.*Sữa tươi/)
  fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'Mì gà' } })
  await click(/Mì gà/)
  fireEvent.change(await qty('Mì gà'), { target: { value: '2' } })
  fireEvent.change(screen.getByLabelText(/Ghi chú nội bộ/), { target: { value: 'Gọi trước khi giao' } })
  expect(body()).toMatch(/24 lon/)
  expect(body()).toMatch(/60 gói/)
  expect(body()).toContain('Bình')
  await click('Xem lại')
  expect(submit).not.toHaveBeenCalled()
  await click('Xác nhận đặt hàng')
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
  expect(posted(0)).toEqual({
    requestId: expect.stringMatching(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i),
    supplierId: 10, note: 'Gọi trước khi giao',
    lines: [{ productId: 101, unitId: 1012, factor: 6, qty: 4 }, { productId: 103, unitId: 1032, factor: 30, qty: 2 }],
  })
  await waitFor(() => expect(memory!.state.location.pathname).toBe('/dat-hang/7'))
  expect(write).not.toHaveBeenCalled()
})
it('U07 no default supplier requires an explicit choice', async () => {
  mount(suggestions)
  await choose(/Trà xanh/)
  await click(/^Lập phiếu/)
  expect((await qty('Trà xanh')).value).toBe('3')
  await click('Xem lại')
  expect(screen.queryByRole('button', { name: 'Xác nhận đặt hàng' })).toBeNull()
  expect(submit).not.toHaveBeenCalled()
})
it('U08 distinguish same names and focus existing row instead of duplicating it', async () => {
  await draft()
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Nước cam' } })
  await screen.findByRole('button', { name: /Nước cam.*4 lon/ })
  await click(/Nước cam.*6 lon/)
  expect(screen.getAllByLabelText(/Số lượng.*Nước cam/i)).toHaveLength(1)
  expect(document.activeElement).toBe(await qty('Nước cam'))
})
it('U09 change unit clears quantity', async () => {
  const input = await draft()
  fireEvent.change(screen.getByLabelText(/Đơn vị.*Nước cam/i), { target: { value: '1013' } })
  expect(input.value).toBe('')
  fireEvent.change(input, { target: { value: '2' } })
  expect(body()).toContain('48 lon')
})
it.each(['', '0', '-1', '1.5', '357913942', '4503599627370497'])('U10 invalid quantity %s blocks review', async value => {
  const input = await draft()
  fireEvent.change(input, { target: { value } })
  await click('Xem lại')
  expect(screen.queryByRole('button', { name: 'Xác nhận đặt hàng' })).toBeNull()
  expect(submit).not.toHaveBeenCalled()
  await waitFor(() => expect(input.getAttribute('aria-invalid')).toBe('true'))
})
it('U11 overlong note and removing the last item', async () => {
  await draft()
  fireEvent.change(screen.getByLabelText(/Ghi chú nội bộ/), { target: { value: 'a'.repeat(501) } })
  await click('Xem lại')
  expect(screen.queryByRole('button', { name: 'Xác nhận đặt hàng' })).toBeNull()
  await click(/Bỏ.*Nước cam/)
  expect(screen.queryByLabelText(/Số lượng.*Nước cam/i)).toBeNull()
  expect(submit).not.toHaveBeenCalled()
})
it('U12 review does not submit or lose edits', async () => {
  await preview()
  await click('Sửa lại')
  expect((await qty('Nước cam')).value).toBe('4')
  expect(submit).not.toHaveBeenCalled()
})
it('U13 existing orders do not reduce the requested amount', async () => {
  orders = [detail, { ...detail, id: 8, code: 'DH00000002', status: 'partial' }]
  const input = await draft()
  await waitFor(() => expect(body()).toMatch(/2 phiếu chưa nhận/))
  expect(input.value).toBe('3')
})
it('U14 double confirmation produces one pending POST', async () => {
  submit.mockImplementation(() => new Promise(() => {}))
  const confirm = await preview()
  fireEvent.click(confirm)
  fireEvent.click(confirm)
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
})
it('U14 auth refresh preserves the order key and all fields', async () => {
  submit.mockResolvedValueOnce(response(null, 401, 'Phiên hết hạn'))
  fireEvent.click(await preview())
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(2))
  expect(fetchApi.mock.calls.filter(([url]) => url === '/api/auth/refresh')).toHaveLength(1)
  expect(posted(0)).toHaveProperty('requestId', expect.any(String))
  expect(posted(1)).toEqual(posted(0))
})
it('U15 unresolved confirmation is cleared on account switch, without persisting credentials', async () => {
  saved = null
  submit.mockRejectedValueOnce(new TypeError('Offline'))
  fireEvent.click(await preview())
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
  const key = (posted(0) as { requestId: string }).requestId
  await waitFor(() => expect(JSON.stringify(sessionStorage)).toContain(key))
  expect(JSON.stringify(sessionStorage)).not.toMatch(/accessToken|refreshToken/)
  act(() => useAuthStore.setState({ session: { ...session, user: { ...session.user, id: 2, role: 'staff' } } }))
  await waitFor(() => expect(JSON.stringify(sessionStorage)).not.toContain(key))
  expect(body()).not.toContain('Nước cam')
})
it('U16 unavailable session storage requires a warning before submitting', async () => {
  const original = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (this === sessionStorage) throw new DOMException('Blocked', 'SecurityError')
    original.call(this, key, value)
  })
  fireEvent.click(await preview())
  await waitFor(() => expect(body()).toMatch(/không thể lưu|không lưu được/i))
  expect(submit).not.toHaveBeenCalled()
})
it('U15 lost response and same-tab reload recover by requestId without another POST', async () => {
  submit.mockRejectedValueOnce(new TypeError('connection reset'))
  saved = null
  fireEvent.click(await preview())
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
  const requestId = (posted(0) as { requestId: string }).requestId
  await waitFor(() => expect(JSON.stringify(sessionStorage)).toContain(requestId))
  unmount()
  saved = detail
  mount(create)
  await waitFor(() => expect(fetchApi.mock.calls.some(([url]) => url.endsWith('/requests/' + requestId))).toBe(true))
  await waitFor(() => expect(body()).toContain(detail.code))
  expect(submit).toHaveBeenCalledTimes(1)
})
it('U15 unresolved retry reuses the exact payload', async () => {
  saved = null
  submit.mockRejectedValueOnce(new TypeError('network error'))
  fireEvent.click(await preview())
  await click(/Thử lại/)
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(2))
  expect(posted(0)).toEqual(posted(1))
})
it.each([400, 404, 409, 500])('U16 POST error %d never claims success', async status => {
  saved = null
  submit.mockResolvedValueOnce(response(null, status, 'Lỗi phiếu thử nghiệm'))
  fireEvent.click(await preview())
  await screen.findByRole('alert')
  expect(body()).toContain('Nước cam')
  expect(body()).not.toContain('DH00000001')
  expect(write).not.toHaveBeenCalled()
})
it('U17 copy the saved text only on click and only announce success after resolution', async () => {
  let finish!: () => void
  write.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  mount(root + '/7')
  await screen.findByRole('button', { name: 'Sao chép tin nhắn' })
  expect(write).not.toHaveBeenCalled()
  await click('Sao chép tin nhắn')
  expect(write).toHaveBeenCalledWith(message)
  expect(body()).not.toMatch(/Đã sao chép/i)
  finish()
  await screen.findByText(/Đã sao chép/i)
})
it.each(['blocked', 'missing'])('U18 manual copy fallback %s', async state => {
  if (state === 'blocked') write.mockRejectedValueOnce(new Error('denied'))
  else Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
  mount(root + '/7')
  await click('Sao chép tin nhắn')
  const area = await screen.findByRole('textbox', { name: /tin nhắn/i }) as HTMLTextAreaElement
  expect(area.readOnly).toBe(true)
  expect(area.value).toBe(message)
  expect(body()).not.toMatch(/Đã sao chép/i)
})
it('U19 filters and page survive a deep link', async () => {
  orders = Array.from({ length: 26 }, (_, i) => ({ ...detail, id: i + 1, code: 'DH' + String(i + 1).padStart(8, '0') }))
  mount(root + '?page=2&supplierId=10&status=ordered')
  await waitFor(() => expect(body()).toContain('DH00000026'))
  const params = fetchApi.mock.calls.map(([url]) => new URL(url, 'https://example.test'))
    .find(url => url.pathname === api && url.searchParams.get('page') === '2')!.searchParams
  expect(params.get('supplierId')).toBe('10')
  expect(params.get('status')).toBe('ordered')
})
it.each([['ordered', false, 'Đã đặt'], ['cancelled', true, 'Đã hủy'], ['partial', true, 'Nhận một phần'],
  ['received', true, 'Đã nhận đủ']] as const)('U20 %s does not expose invalid actions', async (status, hasSnapshot, label) => {
  saved = { ...detail, status, hasSnapshot, message: hasSnapshot && status !== 'cancelled' ? message : null }
  mount(root + '/7')
  await waitFor(() => expect(body()).toContain(label))
  if (!saved.message) expect(screen.queryByRole('button', { name: 'Sao chép tin nhắn' })).toBeNull()
  else expect(body()).toMatch(/ban đầu/i)
  expect(screen.queryByRole('button', { name: /Sửa phiếu/ })).toBeNull()
})
