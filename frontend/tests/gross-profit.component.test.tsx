import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { createElement, type ComponentType } from 'react'
import { useAuthStore } from '../src/stores/useAuthStore'

const api = vi.hoisted(() => ({ getGrossProfit: vi.fn() }))
vi.mock('../src/api/report', () => ({ ...api, getOverview: vi.fn(), getRevenue: vi.fn() }))
const summary = { revenue: 61000, paidCount: 7, lineCount: 7, knownRevenue: 41000, unknownRevenue: 20000, unknownLineCount: 2, isComplete: false, knownCost: 33000, knownProfit: 8000, cost: null, profit: null }
const complete = { revenue: 1000, paidCount: 1, lineCount: 1, knownRevenue: 1000, unknownRevenue: 0, unknownLineCount: 0, isComplete: true, knownCost: 0, knownProfit: 1000, cost: 0, profit: 1000 }
const response = { from: '2026-11-29', to: '2026-11-30', updatedAt: '2026-12-01T03:00:00Z', summary,
  products: [{ kind: 'product', id: 1, name: 'Sản phẩm test', totals: summary }], categories: [{ kind: 'uncategorized', id: null, name: 'Chưa phân nhóm', totals: summary }, { kind: 'undeclared', id: null, name: 'Hàng chưa khai báo', totals: summary }], productAdjustment: { cost: 0, profit: 0 }, categoryAdjustment: { cost: 0, profit: 0 } }
const clients: QueryClient[] = []
beforeEach(() => {
  api.getGrossProfit.mockReset().mockResolvedValue(response)
  useAuthStore.setState({ session: { accessToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z', refreshToken: 'test', user: { id: 1, name: 'Owner', role: 'owner', phone: '0900000001' } } })
})
afterEach(() => { cleanup(); for (const client of clients) client.clear(); clients.length = 0 })
async function mount(url = '/bao-cao/lai-gop?from=2026-11-29&to=2026-11-30') {
  const featurePath = '../src/features/report/pages/GrossProfitPage.tsx'
  const feature = await import(/* @vite-ignore */featurePath).catch(() => null) as Record<string, ComponentType> | null
  // Assertion red thực sự: module tính năng chưa có, không phải lỗi discover/build môi trường.
  expect(feature?.GrossProfitPage, 'GrossProfitPage theo hợp đồng chưa được implement').toBeTypeOf('function')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); clients.push(client)
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[url]}>{createElement(feature!.GrossProfitPage)}</MemoryRouter></QueryClientProvider>)
}
describe('Gross profit acceptance components: expected locked before implementation', () => {
  it('date selection has an unambiguous Vietnamese preview before applying the draft', async () => {
    await mount(); await screen.findByTestId('known-profit')
    expect(screen.getByText('Ngày đã chọn: 29/11/2026').id).toBe('gp-from-preview')
    expect(screen.getByLabelText('Từ ngày').getAttribute('aria-describedby')).toContain('gp-from-preview')
    expect(screen.getByText('Ngày đã chọn: 30/11/2026').id).toBe('gp-to-preview')
    const calls = api.getGrossProfit.mock.calls.length
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-11-28' } })
    await waitFor(() => expect(screen.getByText('Ngày đã chọn: 28/11/2026')).toBeTruthy())
    expect(api.getGrossProfit.mock.calls.length).toBe(calls)
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '' } })
    await waitFor(() => expect(screen.queryByText('Ngày đã chọn: 28/11/2026')).toBeNull())
  })
  it('UI-01 staff blocked, no request', async () => {
    useAuthStore.setState(state => ({ session: { ...state.session!, user: { ...state.session!.user, role: 'staff' } } }))
    await mount(); expect(screen.getByRole('alert').textContent).toContain('chủ tiệm'); expect(api.getGrossProfit).not.toHaveBeenCalled()
  })
  it('UI-02/07 F1 marks full profit unknown and partial profit 8000', async () => {
    await mount(); await waitFor(() => expect(screen.getByTestId('full-profit').textContent).toBe('Chưa xác định đầy đủ'))
    expect(screen.getByTestId('known-profit').textContent).toBe('8.000đ'); expect(screen.getByTestId('unknown-revenue').textContent).toContain('20.000đ')
    expect(api.getGrossProfit).toHaveBeenCalledWith('2026-11-29', '2026-11-30', expect.any(AbortSignal))
  })
  it('UI-03/06 invalid URL blocks call and allows correction', async () => {
    await mount('/bao-cao/lai-gop?from=bad&to=2026-11-30'); expect(api.getGrossProfit).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-11-29' } }); fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }))
    await waitFor(() => expect(api.getGrossProfit).toHaveBeenCalled())
  })
  it('UI-04 draft does not load until submit; UI-05 preset resets same range', async () => {
    await mount(); await screen.findByTestId('known-profit'); const before = api.getGrossProfit.mock.calls.length
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2020-01-01' } }); expect(api.getGrossProfit.mock.calls.length).toBe(before)
    fireEvent.click(screen.getByRole('button', { name: 'Tháng này' })); await waitFor(() => expect((screen.getByLabelText('Từ ngày') as HTMLInputElement).value).not.toBe('2020-01-01'))
    const preset = (screen.getByLabelText('Từ ngày') as HTMLInputElement).value
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2020-01-01' } }); fireEvent.click(screen.getByRole('button', { name: 'Tháng này' })); expect((screen.getByLabelText('Từ ngày') as HTMLInputElement).value).toBe(preset)
  })
  it('UI-08 zero cost known', async () => {
    api.getGrossProfit.mockResolvedValue({ ...response, summary: complete }); await mount(); await waitFor(() => expect(screen.getByTestId('full-profit').textContent).toBe('1.000đ'))
  })
  it('UI-08 zero revenue missing cost is incomplete', async () => {
    api.getGrossProfit.mockResolvedValue({ ...response, summary: { ...summary, unknownRevenue: 0, unknownLineCount: 1 } }); await mount(); await waitFor(() => expect(screen.getByTestId('full-profit').textContent).toBe('Chưa xác định đầy đủ'))
  })
  it('UI-09 buckets and UI-17 adjustment come from API', async () => {
    api.getGrossProfit.mockResolvedValue({ ...response, categoryAdjustment: { cost: -1, profit: 1 } }); await mount(); await screen.findByTestId('known-profit')
    fireEvent.click(screen.getByRole('button', { name: 'Theo nhóm hàng' })); expect(screen.getAllByText('Hàng chưa khai báo').length).toBeGreaterThan(0); expect(screen.getAllByText('Chưa phân nhóm').length).toBeGreaterThan(0)
    expect(screen.getByTestId('rounding').textContent).toContain('-1đ')
  })
  it('UI-10 negative profit preserved', async () => {
    api.getGrossProfit.mockResolvedValue({ ...response, summary: { ...complete, knownProfit: -2000, profit: -2000 } }); await mount(); await waitFor(() => expect(screen.getByTestId('full-profit').textContent).toBe('-2.000đ'))
  })
  it('UI-11 delayed old response cannot replace new key', async () => {
    let resolveOld: (value: unknown) => void = () => {}
    api.getGrossProfit.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve })).mockResolvedValue({ ...response, summary: complete })
    await mount(); fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-11-28' } }); fireEvent.click(screen.getByRole('button', { name: 'Xem báo cáo' }))
    await waitFor(() => expect(screen.getByTestId('full-profit').textContent).toBe('1.000đ')); resolveOld(response)
    await waitFor(() => expect(screen.getByTestId('full-profit').textContent).toBe('1.000đ'))
  })
  it('UI-12 error retry and UI-13 empty are distinct', async () => {
    api.getGrossProfit.mockRejectedValueOnce(new Error('Mạng lỗi')).mockResolvedValue({ ...response, products: [], categories: [], summary: { ...complete, revenue: 0, paidCount: 0, lineCount: 0, knownRevenue: 0, knownProfit: 0, profit: 0 } })
    await mount(); const retry = await screen.findByRole('button', { name: 'Thử lại' }); fireEvent.click(retry)
    await waitFor(() => expect(screen.getByText(/Không có hóa đơn/).textContent).toContain('Không có hóa đơn'))
  })
  it('UI-14 loaded status includes applied range', async () => {
    await mount(); await waitFor(() => expect(screen.getAllByRole('status').some(e => e.textContent?.includes('Đã tải'))).toBe(true))
  })
  it('UI-15 pagination 61 groups resets on range change', async () => {
    api.getGrossProfit.mockResolvedValue({ ...response, products: Array.from({ length: 61 }, (_, id) => ({ kind: 'product', id, name: `Nhóm ${id}`, totals: complete })) })
    await mount(); await screen.findByTestId('known-profit'); expect(screen.queryByText('Nhóm 30')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' })); expect(screen.getAllByText('Nhóm 30').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: '7 ngày qua' })); await waitFor(() => expect((screen.getByRole('button', { name: 'Trang trước' }) as HTMLButtonElement).disabled).toBe(true))
  })
  it('UI-15 regression: refresh shrinking groups cannot strand the last page', async () => {
    const products = Array.from({ length: 61 }, (_, id) => ({ kind: 'product', id, name: `Nhóm ${id}`, totals: complete }))
    api.getGrossProfit.mockResolvedValueOnce({ ...response, products }).mockResolvedValue({ ...response, products: products.slice(0, 30) })
    await mount(); await screen.findByTestId('known-profit')
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' })); fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }))
    expect(screen.getAllByText('Nhóm 60').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }))
    await waitFor(() => expect(screen.getAllByText('Nhóm 0').length).toBeGreaterThan(0))
  })
})
