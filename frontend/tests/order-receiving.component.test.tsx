import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { router } from '../src/app/router'
import { useAuthStore } from '../src/stores/useAuthStore'

// UC-04, 136bf75
const root = '/api/goods-receipts'
const session = { accessToken: 'fixture', accessTokenExpiresAt: '2099-01-01T00:00:00Z', refreshToken: 'fixture',
  user: { id: 1, name: 'Owner', role: 'owner' as const, phone: '0900000001' } }
const order = { id: 7, code: 'DH00000001', supplierId: 10, supplierName: 'An', status: 'partial', hasSnapshot: true,
  createdAt: '2026-12-13T05:00:00Z', lineCount: 2, lines: [{ id: 1, productName: 'Cam', qty: 4, unitName: 'lốc',
    baseQty: 24, baseUnitName: 'lon', factor: 6, receivedQty: 2, receivedBaseQty: 15, remainderBaseQty: 3 }] }
const receipt = { id: 9, code: 'PN00000009', status: 'draft', supplierId: 10, supplierName: 'An', locationId: 2,
  locationName: 'Kho sau', createdAt: order.createdAt, total: 55000, pricesHidden: false, missingPriceLines: 0,
  purchaseOrderId: 7, purchaseOrderCode: order.code, lines: [{ id: 2, productId: 101, productName: 'Cam', unitId: 1,
    unitName: 'lon', qty: 11, factor: 1, baseQty: 11, unitPrice: 5000, lineTotal: 55000, expiryWarning: null }],
  reconciliation: { status: 'partial', reviewVersion: 'opaque-v1', lines: [
    { productId: 101, productName: 'Cam', baseUnitName: 'lon', unitName: 'lốc', factor: 6,
      orderedBaseQty: 24, receivedBaseQty: 15, receiptBaseQty: 11, projectedBaseQty: 26, shortageBaseQty: 0, excessBaseQty: 2 },
    { productId: 103, productName: 'Mì', baseUnitName: 'gói', unitName: 'thùng', factor: 30,
      orderedBaseQty: 60, receivedBaseQty: 30, receiptBaseQty: 0, projectedBaseQty: 30, shortageBaseQty: 30, excessBaseQty: 0 },
  ] } }
const response = (dataResponse: unknown, status = 200) => Response.json({ statusCode: status, dataResponse, message: 'Dữ liệu đã thay đổi' }, { status })
const paged = (items: unknown[]) => ({ page: 1, pageSize: 25, totalCount: items.length, items })
const post = vi.fn<(url: string, data: unknown) => Promise<Response>>()
let open: unknown[]
let hidden = false
let completed = false
let client: QueryClient
let memory: ReturnType<typeof createMemoryRouter>
function mount(path: string) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  memory = createMemoryRouter(router.routes, { initialEntries: [path] })
  render(<QueryClientProvider client={client}><RouterProvider router={memory} /></QueryClientProvider>)
}
beforeEach(() => {
  open = [order]
  hidden = completed = false
  useAuthStore.setState({ session })
  post.mockReset().mockImplementation(async () => response(receipt, 201))
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const path = url.split('?')[0]
    if (init?.method === 'POST') return post(url, JSON.parse(String(init.body)))
    if (path === '/api/purchase-orders/7') return response(order)
    if (path === '/api/locations') return response([{ id: 2, type: 'storage', name: 'Kho sau', isActive: true }])
    if (path === '/api/suppliers') return response([{ id: 10, name: 'An', isActive: true }])
    if (path === root + '/open-orders') return response(paged(open))
    if (path === root + '/9') {
      if (completed) return response({ ...receipt, status: 'completed', completedAt: order.createdAt, completedByName: 'Owner' })
      if (hidden) return response({ ...receipt, pricesHidden: true, missingPriceLines: 1, total: null,
        lines: receipt.lines.map(l => ({ ...l, unitPrice: null, lineTotal: null })) })
      return response(receipt)
    }
    if (path === '/api/stores') return response({ name: 'Tiệm thử' })
    return response(paged([]))
  })
})
afterEach(() => {
  cleanup()
  memory.dispose()
  client.clear()
  vi.unstubAllGlobals()
  useAuthStore.setState({ session: null })
})
const button = (name: RegExp) => screen.findByRole('button', { name })
const click = async (name: RegExp) => fireEvent.click(await button(name))
const body = () => document.body.textContent ?? ''
it('U01 U11 owner sees base quantity and starts without posting', async () => {
  mount('/dat-hang/7')
  await screen.findByText(order.code)
  expect(body()).toContain('15 lon')
  fireEvent.click(await screen.findByText(/^Nhận hàng$/))
  // Chờ route lazy tải xong cả khi chạy đồng thời với các suite khác.
  await waitFor(() => expect(memory.state.location.pathname).toBe('/nhap-hang'), { timeout: 4000 })
  await button(/Tạo nháp/)
  expect(post).not.toHaveBeenCalled()
})
it.each(['owner','staff'] as const)('U01 U03 %s selects open order explicitly', async role => {
  useAuthStore.setState({session: {...session, user: {...session.user, role}}})
  mount('/nhap-hang')
  await click(/Theo phiếu đặt/)
  const option = await screen.findByRole('option', {name: /DH00000001/})
  fireEvent.change(option.parentElement!, {target: {value:'7'}})
  expect(post).not.toHaveBeenCalled()
  await click(/Tạo nháp/)
  await waitFor(() => expect(post).toHaveBeenCalledWith(root, expect.objectContaining({purchaseOrderId:7, locationId:2})))
})
it('U02 empty list still offers direct receipt', async () => {
  open = []
  mount('/nhap-hang')
  await click(/Theo phiếu đặt/)
  await waitFor(() => expect(body()).toMatch(/không có phiếu đặt|chưa có phiếu đặt/i))
  await button(/Nhập trực tiếp/)
})
it('U07 hidden prices require owner assistance', async () => {
  hidden = true
  useAuthStore.setState({session: {...session, user: {...session.user, role: 'staff'}}})
  mount('/nhap-hang/9')
  expect((await button(/Xem lại trước khi nhập/)).hasAttribute('disabled')).toBe(true)
  expect(body()).toMatch(/chủ tiệm bổ sung giá/i)
  expect(body()).not.toMatch(/55[.,]?000/)
})
it('U09 resolves lost response by reading the same receipt', async () => {
  post.mockImplementation(async () => { completed = true; throw new TypeError('offline') })
  mount('/nhap-hang/9')
  await click(/Xem lại trước khi nhập/)
  fireEvent.click(await screen.findByRole('checkbox', {name: /2 lon.*Cam/i}))
  await click(/^Hoàn tất$/)
  await waitFor(() => expect(screen.queryByRole('button', {name: /^Hoàn tất$/})).toBeNull())
  await waitFor(() => expect(body()).toMatch(/đã nhập|đã hoàn tất|hủy phiếu nhập/i))
  expect(post).toHaveBeenCalledTimes(1)
})
it('U05 U08 unscanned product, excess and no automatic confirmation', async () => {
  mount('/nhap-hang/9')
  await click(/Xem lại trước khi nhập/)
  expect(body()).toMatch(/thiếu 30 gói/i)
  expect(body()).toMatch(/thừa 2 lon/i)
  expect((await button(/^Hoàn tất$/)).hasAttribute('disabled')).toBe(true)
  await click(/Sửa lại/)
  expect(post).not.toHaveBeenCalled()
})
it('U09 U10 version bound to explicit overage, no duplicate, stale review', async () => {
  post.mockImplementation(async () => response(null,409))
  mount('/nhap-hang/9')
  await click(/Xem lại trước khi nhập/)
  fireEvent.click(await screen.findByRole('checkbox', {name: /2 lon.*Cam/i}))
  const finish = await button(/^Hoàn tất$/)
  fireEvent.click(finish)
  fireEvent.click(finish)
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
  expect(post).toHaveBeenCalledWith(root + '/9/complete', expect.objectContaining({reviewVersion:'opaque-v1',confirmOverage:true}))
  await waitFor(() => expect(body()).toMatch(/đã thay đổi/i))
  expect(screen.queryByRole('checkbox', {name:/2 lon.*Cam/i})).toBeNull()
})
