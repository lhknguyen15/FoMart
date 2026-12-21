import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { router } from '../src/app/router'
import { useAuthStore } from '../src/stores/useAuthStore'
import { VietQrPanel } from '../src/features/sales/components/VietQrPanel'

const sample = { name: 'Mẫu', address: null, phone: null, payment: null, version: 'v1', idleLockMinutes: 15,
  expiryWarnDays: 7, reorderCoverDays: 7, staffCanSeeCost: false }
const envelope = (dataResponse: unknown, status = 200) => Response.json({ dataResponse, message: 'Lỗi thử nghiệm', statusCode: status }, { status })
const get = vi.fn(async () => envelope(sample))
const put = vi.fn<(data: unknown) => Promise<Response>>(async () => envelope(sample))
const payment = vi.fn(async () => envelope({ bankBin: '970436', accountNo: '0000000000', accountName: 'A' }))
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })
function mount() {
  const memory = createMemoryRouter(router.routes, { initialEntries: ['/cai-dat/cua-hang'] })
  render(<QueryClientProvider client={client()}><RouterProvider router={memory} /></QueryClientProvider>)
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
beforeEach(() => {
  vi.clearAllMocks()
  useAuthStore.setState({ session: { user: { id: 1, role: 'owner', phone: '0900000001', name: 'O' },
    accessToken: 'mock', refreshToken: 'mock', accessTokenExpiresAt: '2099-01-01T00:00:00Z' } })
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    if (path === '/api/stores/payment') return payment()
    if (path === '/api/stores/settings') return init.method === 'PUT' ? put(JSON.parse(String(init.body))) : get()
    return envelope({ name: 'Mẫu' })
  })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('U01 staff has neither navigation nor settings request', async () => {
  const session = useAuthStore.getState().session!
  useAuthStore.setState({ session: { ...session, user: { ...session.user, role: 'staff' } } })
  mount()
  expect((await screen.findByRole('alert')).textContent).toMatch(/chủ tiệm/)
  expect(get).not.toHaveBeenCalled()
  expect(screen.queryByRole('link', { name: 'Cửa hàng' })).toBeNull()
})
it('U02 U03 error, retry, validate and discard', async () => {
  get.mockResolvedValueOnce(envelope(null, 500))
  mount()
  fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }))
  await screen.findByDisplayValue('Mẫu')
  fill('Tên cửa hàng', ' ')
  fill('Số ngày dự trữ', '366')
  fireEvent.click(button('Lưu thay đổi'))
  await waitFor(() => expect(screen.getByLabelText('Tên cửa hàng').getAttribute('aria-invalid')).toBe('true'))
  expect(put).not.toHaveBeenCalled()
  fireEvent.click(button('Hủy thay đổi'))
  await screen.findByDisplayValue('Mẫu')
})
it('U04 bank changes and visibility share one explicit confirmation', async () => {
  mount()
  await screen.findByDisplayValue('Mẫu')
  fireEvent.click(screen.getByLabelText('Bật VietQR'))
  fill('BIN ngân hàng', '970415')
  fill('Số tài khoản', '0000000001')
  fill('Tên người nhận', ' TIEM THU NGHIEM ')
  fireEvent.click(screen.getByLabelText('Cho nhân viên xem giá nhập'))
  fireEvent.click(button('Lưu thay đổi'))
  await screen.findByRole('dialog')
  expect(put).not.toHaveBeenCalled()
  fireEvent.click(button('Quay lại'))
  expect(put).not.toHaveBeenCalled()
  fireEvent.click(button('Lưu thay đổi'))
  fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận lưu' }))
  await waitFor(() => expect(put).toHaveBeenCalledTimes(1))
  expect(put).toHaveBeenCalledWith({ ...sample, staffCanSeeCost: true, payment: {
    bankBin: '970415', accountNo: '0000000001', accountName: 'TIEM THU NGHIEM' } })
})
it.each([409, 500])('U06 no retry on %d', async status => {
  put.mockResolvedValueOnce(envelope(null, status))
  mount()
  await screen.findByDisplayValue('Mẫu')
  fill('Tên cửa hàng', 'Mới')
  fireEvent.click(button('Lưu thay đổi'))
  await screen.findByRole('alert')
  expect(put).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('Đã lưu thay đổi.')).toBeNull()
})
it('U06 discards private fields when save is forbidden', async () => {
  put.mockResolvedValueOnce(envelope(null, 403))
  mount()
  await screen.findByDisplayValue('Mẫu')
  fill('Tên cửa hàng', 'Mới')
  fireEvent.click(button('Lưu thay đổi'))
  await screen.findByRole('alert')
  expect(screen.queryByLabelText('Tên cửa hàng')).toBeNull()
  expect(put).toHaveBeenCalledTimes(1)
})
it('U07 never reuse an earlier QR while rechecking or after failure', async () => {
  const cache = client()
  const draw = () => render(<QueryClientProvider client={cache}><VietQrPanel code="HD01" total={37000} /></QueryClientProvider>)
  const first = draw()
  await screen.findByRole('img')
  first.unmount()
  let finish!: (value: Response) => void
  payment.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  draw()
  expect(screen.queryByRole('img')).toBeNull()
  await waitFor(() => expect(payment).toHaveBeenCalledTimes(2))
  finish(envelope(null,404))
  await screen.findByText('Lỗi thử nghiệm')
  expect(screen.queryByRole('img')).toBeNull()
})
