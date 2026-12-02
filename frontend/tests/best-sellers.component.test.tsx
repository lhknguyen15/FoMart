import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { createElement, type ComponentType } from 'react'
import { useAuthStore } from '../src/stores/useAuthStore'

const api = vi.hoisted(() => ({ getBestSellers: vi.fn() }))
vi.mock('../src/api/report', () => ({ ...api, getOverview: vi.fn(), getRevenue: vi.fn(), getGrossProfit: vi.fn() }))
const item = { rank: 1, productId: 101, name: 'Nước mẫu', categoryId: null, categoryName: null, baseUnitName: 'chai', baseQty: '26', revenue: '264000', paidCount: 1, lineCount: 2, unknownQuantityLineCount: 0 }
const summary = { revenue: '959000', declaredRevenue: '914000', undeclaredRevenue: '45000', topRevenue: '914000', otherRevenue: '0', paidCount: 6, lineCount: 7, productCount: 5, undeclaredLineCount: 1, undeclaredPaidCount: 1, unknownQuantityLineCount: 0, unknownQuantityProductCount: 0 }
const response = { from: '2026-11-29', to: '2026-11-30', metric: 'quantity', limit: 10, updatedAt: '2026-12-02T01:00:00Z', summary, items: [item] }
const clients: QueryClient[] = []
beforeEach(() => {
  api.getBestSellers.mockReset().mockResolvedValue(response)
  useAuthStore.setState({ session: { accessToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z', refreshToken: 'test', user: { id: 1, name: 'Owner', role: 'owner', phone: '0900000001' } } })
})
afterEach(() => { cleanup(); clients.forEach(c => c.clear()); clients.length = 0 })
async function mount(url = '/bao-cao/ban-chay?from=2026-11-29&to=2026-11-30&metric=quantity&limit=10') {
  const path = '../src/features/report/pages/BestSellersPage.tsx'
  const feature = await import(/* @vite-ignore */path).catch(() => null) as Record<string, ComponentType> | null
  expect(feature?.BestSellersPage, 'Chưa có trang bán chạy theo contract đã khóa').toBeTypeOf('function')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); clients.push(client)
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[url]}>{createElement(feature!.BestSellersPage)}</MemoryRouter></QueryClientProvider>)
}
it('BS-UI-01 staff blocked without API request', async () => {
  useAuthStore.setState(s => ({ session: { ...s.session!, user: { ...s.session!.user, role: 'staff' } } }))
  await mount(); expect(screen.getByRole('alert').textContent).toContain('chủ tiệm'); expect(api.getBestSellers).not.toHaveBeenCalled()
})
it('BS-UI-02 summary and quantity retain units', async () => {
  await mount(); await screen.findByTestId('bs-total-revenue'); expect(screen.getByTestId('bs-total-revenue').textContent).toBe('959.000đ')
  expect(screen.getAllByText(/26 chai/).length).toBeGreaterThan(0)
  expect(api.getBestSellers).toHaveBeenCalledWith('2026-11-29', '2026-11-30', 'quantity', 10, expect.any(AbortSignal))
})
it('BS-UI-03/06 draft persists while metric and top change applied range', async () => {
  await mount(); await screen.findByTestId('bs-total-revenue'); const calls = api.getBestSellers.mock.calls.length
  fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-11-28' } })
  expect(screen.getByText('Ngày đã chọn: 28/11/2026')).toBeTruthy(); expect(api.getBestSellers.mock.calls.length).toBe(calls)
  fireEvent.click(screen.getByRole('button', { name: 'Doanh thu' }))
  await waitFor(() => expect(api.getBestSellers).toHaveBeenLastCalledWith('2026-11-29', '2026-11-30', 'revenue', 10, expect.any(AbortSignal)))
  expect((screen.getByLabelText('Từ ngày') as HTMLInputElement).value).toBe('2026-11-28')
  fireEvent.change(screen.getByLabelText('Số sản phẩm'), { target: { value: '20' } })
  await waitFor(() => expect(api.getBestSellers).toHaveBeenLastCalledWith('2026-11-29', '2026-11-30', 'revenue', 20, expect.any(AbortSignal)))
  fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }))
  await waitFor(() => expect(api.getBestSellers).toHaveBeenLastCalledWith('2026-11-28', '2026-11-30', 'revenue', 20, expect.any(AbortSignal)))
})
it.each(['from=bad&to=2026-11-30', 'from=2026-11-29&to=2026-11-30&limit=11', 'from=2026-11-29&to=2026-11-30&metric=bad'])('BS-UI-04 invalid query blocks request: %s', async query => {
  await mount('/bao-cao/ban-chay?' + query); expect(api.getBestSellers).not.toHaveBeenCalled(); expect(screen.getByRole('alert').textContent).toContain('hợp lệ')
})
it('BS-UI-05 repeated preset resets draft', async () => {
  await mount(); fireEvent.click(screen.getByRole('button', { name: 'Tháng này' })); const value = (screen.getByLabelText('Từ ngày') as HTMLInputElement).value
  fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2020-01-01' } }); fireEvent.click(screen.getByRole('button', { name: 'Tháng này' }))
  expect((screen.getByLabelText('Từ ngày') as HTMLInputElement).value).toBe(value)
})
it('BS-UI-07 top change refreshes reconciliation', async () => {
  api.getBestSellers.mockResolvedValueOnce({ ...response, summary: { ...summary, topRevenue: '64000', otherRevenue: '1000' } }).mockResolvedValue({ ...response, limit: 20, summary: { ...summary, topRevenue: '65000', otherRevenue: '0' } })
  await mount(); await waitFor(() => expect(screen.getByTestId('bs-other-revenue').textContent).toBe('1.000đ'))
  fireEvent.change(screen.getByLabelText('Số sản phẩm'), { target: { value: '20' } })
  await waitFor(() => expect(screen.getByTestId('bs-top-revenue').textContent).toBe('65.000đ'))
  expect(screen.getByTestId('bs-other-revenue').textContent).toBe('0đ')
})
it('BS-UI-08 undeclared-only is not no-invoice empty', async () => {
  api.getBestSellers.mockResolvedValue({ ...response, items: [], summary: { ...summary, revenue: '45000', declaredRevenue: '0', topRevenue: '0', paidCount: 1 } })
  await mount(); await screen.findByTestId('bs-total-revenue'); expect(screen.getByTestId('bs-undeclared-revenue').textContent).toContain('45.000đ')
  expect(screen.queryByText(/Không có hóa đơn/)).toBeNull(); expect(screen.getByText(/Không có sản phẩm đủ điều kiện/)).toBeTruthy()
})
it('BS-UI-09 unknown quantity is not zero', async () => {
  api.getBestSellers.mockResolvedValue({ ...response, items: [{ ...item, baseQty: null, unknownQuantityLineCount: 1 }], summary: { ...summary, unknownQuantityLineCount: 1, unknownQuantityProductCount: 1 } })
  await mount(); await screen.findByTestId('bs-total-revenue'); expect(screen.getAllByText(/Chưa xác định số lượng/).length).toBeGreaterThan(0)
  expect(screen.getByRole('note').textContent).toContain('1 sản phẩm')
})
it('BS-UI-10 delayed old response cannot replace new metric', async () => {
  let resolveOld: (data: unknown) => void = () => {}
  api.getBestSellers.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve })).mockResolvedValue({ ...response, metric: 'revenue', summary: { ...summary, revenue: '10' } })
  await mount(); fireEvent.click(screen.getByRole('button', { name: 'Doanh thu' }))
  await waitFor(() => expect(screen.getByTestId('bs-total-revenue').textContent).toBe('10đ')); resolveOld(response)
  await waitFor(() => expect(screen.getByTestId('bs-total-revenue').textContent).toBe('10đ'))
})
it('BS-UI-11 initial loading is announced', async () => {
  api.getBestSellers.mockImplementation(() => new Promise(() => {})); await mount(); expect(screen.getByRole('status').textContent).toContain('Đang tải')
})
it('BS-UI-11 refresh visibly marks cached totals while waiting for updated data', async () => {
  api.getBestSellers.mockResolvedValueOnce(response).mockImplementation(() => new Promise(() => {}))
  await mount(); await screen.findByTestId('bs-total-revenue'); fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }))
  expect(await screen.findByText('Đang cập nhật… Số liệu bên dưới là lần tải thành công gần nhất.')).toBeTruthy()
  expect(screen.getByTestId('bs-total-revenue').textContent).toBe('959.000đ')
})
it('BS-UI-12 error retry and BS-UI-13 empty', async () => {
  api.getBestSellers.mockRejectedValueOnce(new Error('Mạng lỗi')).mockResolvedValue({ ...response, items: [], summary: { ...summary, paidCount: 0, revenue: '0' } })
  await mount(); fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' })); expect(await screen.findByText(/Không có hóa đơn/)).toBeTruthy()
})
it('BS-UI-16 BigInt money and quantity remain exact', async () => {
  api.getBestSellers.mockResolvedValue({ ...response, items: [{ ...item, baseQty: '4000000000' }], summary: { ...summary, revenue: '9007199254740993' } })
  await mount(); await waitFor(() => expect(screen.getByTestId('bs-total-revenue').textContent).toBe('9.007.199.254.740.993đ'))
  expect(screen.getAllByText(/4.000.000.000 chai/).length).toBeGreaterThan(0)
})
