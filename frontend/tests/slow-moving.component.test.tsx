import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, useNavigate } from 'react-router'
import { createElement, type ComponentType } from 'react'
import { useAuthStore } from '../src/stores/useAuthStore'

const api = vi.hoisted(() => ({ getSlowMoving: vi.fn() }))
vi.mock('../src/api/report', () => ({ ...api, getOverview: vi.fn(), getRevenue: vi.fn(), getGrossProfit: vi.fn(), getBestSellers: vi.fn() }))
const item = { productId: 101, name: 'Nước mẫu', categoryId: null, categoryName: null, baseUnitName: 'chai', baseQty: '10', lastPaidAt: null as string | null, idleDays: null as number | null, hasNegativeStock: false }
const response = { date: '2026-12-03', days: 30, windowFrom: '2026-11-04', updatedAt: '2026-12-03T05:00:00Z', page: 1, pageSize: 25, totalCount: 8, totalPages: 1, summary: { productCount: 8, neverSoldProductCount: 2, negativeStockProductCount: 1 }, items: [item,
  { ...item, productId: 109, name: 'SM I', baseQty: '2' },
  { ...item, productId: 108, name: 'SM H', baseQty: '7', lastPaidAt: '2026-11-01T03:00:00Z', idleDays: 32, hasNegativeStock: true },
  { ...item, productId: 110, baseQty: '4', lastPaidAt: '2026-11-01T11:00:00Z', idleDays: 32 },
  { ...item, productId: 112, name: 'SM L', baseQty: '6', lastPaidAt: '2026-11-02T04:00:00Z', idleDays: 31 },
  { ...item, productId: 102, name: 'SM B', baseQty: '24', lastPaidAt: '2026-11-03T16:59:59.999Z', idleDays: 30 },
  { ...item, productId: 113, name: 'SM M', baseQty: '8', lastPaidAt: '2026-11-03T01:00:00Z', idleDays: 30 },
  { ...item, productId: 114, name: 'SM P', baseQty: '1', lastPaidAt: '2026-11-02T23:00:00Z', idleDays: 30 },
] }
const clients: QueryClient[] = []
beforeEach(() => {
  api.getSlowMoving.mockReset().mockImplementation((days: number, page: number, pageSize: number) => Promise.resolve({ ...response, days, page, pageSize }))
  useAuthStore.setState({ session: { accessToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z', refreshToken: 'test', user: { id: 1, name: 'Owner', role: 'owner', phone: '0900000001' } } })
})
afterEach(() => { cleanup(); clients.forEach(c => c.clear()); clients.length = 0 })
function HistoryControls() { const navigate = useNavigate(); return <><button onClick={() => navigate(-1)}>History back</button><button onClick={() => navigate(1)}>History forward</button></> }
async function mount(url = '/bao-cao/ton-lau?days=30&page=1&pageSize=25') {
  const path = '../src/features/report/pages/SlowMovingPage.tsx'
  const feature = await import(/* @vite-ignore */path).catch(() => null) as Record<string, ComponentType> | null
  expect(feature?.SlowMovingPage, 'Chưa có trang Hàng tồn lâu theo contract đã khóa').toBeTypeOf('function')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); clients.push(client)
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[url]}>{createElement(feature!.SlowMovingPage)}<HistoryControls /></MemoryRouter></QueryClientProvider>)
}
it('SM-UI-01 staff guard makes no API request', async () => {
  useAuthStore.setState(s => ({ session: { ...s.session!, user: { ...s.session!.user, role: 'staff' } } }))
  await mount(); expect(screen.getByRole('alert').textContent).toContain('chủ tiệm'); expect(api.getSlowMoving).not.toHaveBeenCalled()
})
it('SM-UI-02/10/11 F1 summary, units, never and negative note', async () => {
  await mount(); await screen.findByTestId('sm-product-count'); expect(screen.getByTestId('sm-product-count').textContent).toBe('8')
  expect(screen.getByTestId('sm-never-count').textContent).toBe('2'); expect(screen.getByTestId('sm-negative-count').textContent).toBe('1')
  expect(screen.getAllByText(/7 chai/).length).toBeGreaterThan(0); expect(screen.getAllByText('Chưa từng bán').length).toBeGreaterThan(0)
  expect(screen.getByText(/Hàng chưa từng bán có thể là hàng mới/)).toBeTruthy(); expect(screen.getAllByText(/Có dòng tồn âm/).length).toBeGreaterThan(0)
  expect(api.getSlowMoving).toHaveBeenCalledWith(30, 1, 25, expect.any(AbortSignal))
})
it('SM-UI-03 draft only applies on submit and resets page', async () => {
  await mount('/bao-cao/ton-lau?days=30&page=2&pageSize=25'); await screen.findByTestId('sm-product-count'); const calls = api.getSlowMoving.mock.calls.length
  fireEvent.change(screen.getByLabelText('Số ngày không bán'), { target: { value: '31' } }); expect(api.getSlowMoving.mock.calls.length).toBe(calls)
  fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' })); await waitFor(() => expect(api.getSlowMoving).toHaveBeenLastCalledWith(31, 1, 25, expect.any(AbortSignal)))
})
it('SM-UI-04 repeated preset resets draft', async () => {
  await mount(); await screen.findByTestId('sm-product-count'); fireEvent.change(screen.getByLabelText('Số ngày không bán'), { target: { value: '31' } })
  fireEvent.click(screen.getByRole('button', { name: '30 ngày' })); expect((screen.getByLabelText('Số ngày không bán') as HTMLInputElement).value).toBe('30')
})
it.each(['days=0', 'days=bad', 'page=-1', 'pageSize=26'])('SM-UI-05 invalid URL %s', async query => {
  await mount('/bao-cao/ton-lau?' + query); expect(api.getSlowMoving).not.toHaveBeenCalled(); expect(screen.getByRole('alert').textContent).toContain('hợp lệ')
})
it('SM-UI-06 loading and late response cannot overwrite new filter', async () => {
  let old: (data: unknown) => void = () => {}
  api.getSlowMoving.mockImplementationOnce(() => new Promise(resolve => { old = resolve })).mockResolvedValue({ ...response, days: 7, totalCount: 9, summary: { ...response.summary, productCount: 9 } })
  await mount(); expect(screen.getAllByText(/Đang tải/).length).toBeGreaterThan(0); fireEvent.click(screen.getByRole('button', { name: '7 ngày' }))
  await waitFor(() => expect(screen.getByTestId('sm-product-count').textContent).toBe('9')); old(response)
  await waitFor(() => expect(screen.getByTestId('sm-product-count').textContent).toBe('9'))
})
it('SM-UI-07 refresh has visible cache status and disabled button', async () => {
  api.getSlowMoving.mockResolvedValueOnce(response).mockImplementation(() => new Promise(() => {})); await mount(); await screen.findByTestId('sm-product-count')
  fireEvent.click(screen.getByRole('button', { name: 'Làm mới' })); await waitFor(() => expect(screen.getByText(/Đang cập nhật… Số liệu bên dưới/).className).not.toContain('sr-only'))
  expect((screen.getByRole('button', { name: 'Làm mới' }) as HTMLButtonElement).disabled).toBe(true)
})
it('SM-UI-08 first error retries without fake empty', async () => {
  api.getSlowMoving.mockRejectedValueOnce(new Error('Mạng test')).mockResolvedValue(response); await mount(); await screen.findByRole('alert')
  expect(screen.queryByTestId('sm-product-count')).toBeNull(); fireEvent.click(screen.getByRole('button', { name: 'Thử lại' })); await screen.findByTestId('sm-product-count')
})
it('SM-UI-09 refresh error labels cached values', async () => {
  api.getSlowMoving.mockResolvedValueOnce(response).mockRejectedValue(new Error('Mạng test')); await mount(); await screen.findByTestId('sm-product-count'); fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }))
  const alert = await screen.findByRole('alert'); expect(alert.textContent).toContain('lần tải thành công gần nhất'); expect(screen.getByTestId('sm-product-count').textContent).toBe('8')
})
it('SM-UI-10 empty differs from never-sold stock', async () => {
  api.getSlowMoving.mockResolvedValue({ ...response, totalCount: 0, totalPages: 0, summary: { productCount: 0, neverSoldProductCount: 0, negativeStockProductCount: 0 }, items: [] })
  await mount(); await screen.findByText(/Không có sản phẩm đủ điều kiện/); expect(screen.getByTestId('sm-product-count').textContent).toBe('0')
})
it('SM-UI-12 page size resets page and out-of-range has recovery', async () => {
  api.getSlowMoving.mockResolvedValue({ ...response, page: 3, totalCount: 26, totalPages: 2, items: [] }); await mount('/bao-cao/ton-lau?days=30&page=3&pageSize=25')
  fireEvent.click(await screen.findByRole('button', { name: 'Về trang 1' })); await waitFor(() => expect(api.getSlowMoving).toHaveBeenLastCalledWith(30, 1, 25, expect.any(AbortSignal)))
  fireEvent.change(await screen.findByLabelText('Sản phẩm mỗi trang'), { target: { value: '50' } }); await waitFor(() => expect(api.getSlowMoving).toHaveBeenLastCalledWith(30, 1, 50, expect.any(AbortSignal)))
})
it('SM-UI-13 refresh shrinking last page resets to first', async () => {
  api.getSlowMoving.mockResolvedValueOnce({ ...response, page: 2, totalCount: 26, totalPages: 2, items: [item] }).mockImplementation((days: number, page: number, pageSize: number) => Promise.resolve({ ...response, days, page, pageSize, totalCount: 1, totalPages: 1, items: page === 1 ? [item] : [] }))
  await mount('/bao-cao/ton-lau?days=30&page=2&pageSize=25'); await screen.findByTestId('sm-product-count'); fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }))
  await waitFor(() => expect(api.getSlowMoving).toHaveBeenLastCalledWith(30, 1, 25, expect.any(AbortSignal)))
})
it('SM-UI-15/16 long names and precise BigInt quantity', async () => {
  api.getSlowMoving.mockResolvedValue({ ...response, items: [{ ...item, name: 'Tên dài '.repeat(20), baseQty: '4000000000' }] }); await mount(); await screen.findByTestId('sm-product-count')
  expect(screen.getAllByText(/4\.000\.000\.000 chai/).length).toBeGreaterThan(0); expect(screen.getAllByText(/#101/).length).toBeGreaterThan(0)
})


it('SM-UI-18 status distinguishes total from rows displayed', async () => {
  api.getSlowMoving.mockResolvedValue({ ...response, totalCount: 26, totalPages: 2, items: Array.from({ length: 25 }, (_, index) => ({ ...item, productId: index + 1 })) })
  await mount(); await screen.findByTestId('sm-product-count')
  expect(screen.getByRole('status').textContent).toContain('Tìm thấy 26 sản phẩm')
  expect(screen.getByRole('status').textContent).toContain('Đang hiển thị 25 sản phẩm')
})
it('SM-UI-04/14 history restores applied filter and discards unrelated draft', async () => {
  await mount(); await screen.findByTestId('sm-product-count')
  fireEvent.click(screen.getByRole('button', { name: '60 ngày' })); await waitFor(() => expect((screen.getByLabelText('Số ngày không bán') as HTMLInputElement).value).toBe('60'))
  fireEvent.change(screen.getByLabelText('Số ngày không bán'), { target: { value: '90' } })
  expect(screen.getByText(/Đang xem: 60 ngày/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'History back' })); await waitFor(() => expect((screen.getByLabelText('Số ngày không bán') as HTMLInputElement).value).toBe('30'))
  fireEvent.click(screen.getByRole('button', { name: 'History forward' })); await waitFor(() => expect((screen.getByLabelText('Số ngày không bán') as HTMLInputElement).value).toBe('60'))
  expect(screen.getByRole('button', { name: '60 ngày' }).getAttribute('aria-pressed')).toBe('true')
})
