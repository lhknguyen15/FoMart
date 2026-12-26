import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { router } from '../src/app/router'
import { useAuthStore } from '../src/stores/useAuthStore'

const path = '/cai-dat/nhan-vien'
const owner = { id: 1, name: 'O', phone: '0900000001', role: 'owner' as const, isActive: true }
const staff = { id: 2, name: 'An', phone: '0901100001', role: 'staff' as const, version: 'a', isActive: true }
const users = [owner, staff, { ...staff, id: 3, phone: '0901100002', isActive: false },
  { ...staff, id: 4, name: 'Bình', phone: '0901100003' }]
const response = (dataResponse: unknown, status = 200) => Response.json({ dataResponse, statusCode: status, message: 'Lỗi thử nghiệm' }, { status })
const read = vi.fn(async () => response(users))
const write = vi.fn<(url: string, data: unknown) => Promise<Response>>(async () => response(staff))
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const mount = (user: typeof staff | typeof owner = owner) => {
  useAuthStore.setState({ session: { user, accessToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z', refreshToken: 'test' } })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const memory = createMemoryRouter(router.routes, { initialEntries: [path] })
  render(<QueryClientProvider client={client}><RouterProvider router={memory} /></QueryClientProvider>)
}
beforeEach(() => {
  read.mockClear()
  write.mockClear()
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url === '/api/users?includeInactive=true') return read()
    if (url.startsWith('/api/users')) return write(url, JSON.parse(String(init.body)))
    return response({ name: 'Tiệm' })
  })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('U01 staff cannot query users on direct navigation', async () => {
  mount(staff)
  expect((await screen.findByRole('alert')).textContent).toMatch(/chủ tiệm/i)
  expect(read).not.toHaveBeenCalled()
  expect(screen.queryByRole('link', { name: 'Nhân viên' })).toBeNull()
})
it('U02 error retry and F0', async () => {
  read.mockResolvedValueOnce(response(null, 500)).mockResolvedValueOnce(response([owner]))
  mount()
  fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }))
  await screen.findByText(/Chưa có nhân viên/)
  expect(button(/Thêm nhân viên/)).toBeTruthy()
})
it('matches unaccented Vietnamese names and formatted phone numbers within the selected status', async () => {
  read.mockResolvedValueOnce(response([...users, { ...staff, id: 5, name: 'Đỗ Mỹ Hạnh', phone: '0901234567' }]))
  mount()
  await screen.findByText('Đỗ Mỹ Hạnh')
  fill('Tìm tên hoặc số điện thoại', 'do  MY hanh')
  expect(screen.getByText('0901234567')).toBeTruthy()
  expect(screen.queryByText('Bình')).toBeNull()
  fill('Tìm tên hoặc số điện thoại', '0901 234-567')
  expect(screen.getByText('Đỗ Mỹ Hạnh')).toBeTruthy()
  fill('Trạng thái', 'locked')
  expect(screen.queryByText('Đỗ Mỹ Hạnh')).toBeNull()
  fill('Tìm tên hoặc số điện thoại', '---')
  expect(screen.queryByText('An')).toBeNull()
})
it('U03 duplicate names, filters and empty search', async () => {
  mount()
  await screen.findByText('Bình')
  fill('Tìm tên hoặc số điện thoại', 'An')
  expect(screen.getAllByText('An')).toHaveLength(2)
  fill('Trạng thái', 'locked')
  expect(screen.queryByText(staff.phone)).toBeNull()
  expect(screen.getByText('0901100002')).toBeTruthy()
  fill('Tìm tên hoặc số điện thoại', '11111111')
  await screen.findByText(/Không tìm thấy/)
})
it('U04 U05 validate, single POST, preserve phone and clear PIN after conflict', async () => {
  write.mockResolvedValueOnce(response(null, 409))
  mount()
  await screen.findByText('Bình')
  fireEvent.click(button(/Thêm nhân viên/))
  fill('Họ tên', ' Đào ')
  fill('PIN', '001234')
  fill('Nhập lại PIN', '1234')
  fill('Số điện thoại', '0901100004')
  fireEvent.click(button('Tạo'))
  await screen.findByText(/PIN chưa khớp/)
  await waitFor(() => expect(button('Tạo').hasAttribute('disabled')).toBe(false))
  expect(write).not.toHaveBeenCalled()
  fill('Nhập lại PIN', '001234')
  for (const phone of ['090+1100004', '++901100004']) {
    fill('Số điện thoại', phone)
    fireEvent.click(button('Tạo'))
    await screen.findByText(/Chỉ nhập chữ số/)
    await waitFor(() => expect(button('Tạo').hasAttribute('disabled')).toBe(false))
    expect(write).not.toHaveBeenCalled()
  }
  fill('Số điện thoại', '+84901100004')
  fireEvent.click(button('Tạo'))
  fireEvent.click(button('Tạo'))
  await screen.findByText(/điện thoại.*đã/i)
  expect(write).toHaveBeenCalledTimes(1)
  expect(write).toHaveBeenCalledWith('/api/users', { name: 'Đào', phone: '+84901100004', role: 'staff', pin: '001234' })
  expect((screen.getByLabelText('PIN') as HTMLInputElement).value).toBe('')
  expect((screen.getByLabelText('Số điện thoại') as HTMLInputElement).value).toBe('+84901100004')
})
it('U06 U07 cancel, hide PIN and submit version for lock', async () => {
  mount()
  await screen.findByText('Bình')
  fireEvent.click(button(/Quản lý.*0901100001/))
  fireEvent.click(button('Đặt lại PIN'))
  fill('PIN', '000056')
  expect((screen.getByLabelText('PIN') as HTMLInputElement).type).toBe('password')
  fireEvent.click(button('Hủy'))
  expect(write).not.toHaveBeenCalled()
  fireEvent.click(button(/Quản lý.*0901100001/))
  fireEvent.click(button('Khóa tài khoản'))
  fireEvent.click(button('Xác nhận khóa'))
  await waitFor(() => expect(write).toHaveBeenCalledWith('/api/users/2', { name: 'An', isActive: false, version: 'a' }))
})

it.each(['network', '500'])('U05 no automatic resubmit on %s', async failure => {
  if (failure === 'network') write.mockRejectedValueOnce(new TypeError('offline'))
  else write.mockResolvedValueOnce(response(null, 500))
  mount()
  await screen.findByText('Bình')
  fireEvent.click(button(/Thêm nhân viên/))
  fill('Họ tên', 'Đào')
  fill('Số điện thoại', '0901100004')
  fill('PIN', '001234')
  fill('Nhập lại PIN', '001234')
  fireEvent.click(button('Tạo'))
  await screen.findByText(/tải lại danh sách/i)
  expect(write).toHaveBeenCalledTimes(1)
  expect((screen.getByLabelText('PIN') as HTMLInputElement).value).toBe('')
  expect((screen.getByLabelText('Nhập lại PIN') as HTMLInputElement).value).toBe('')
  expect((screen.getByLabelText('Họ tên') as HTMLInputElement).value).toBe('Đào')
})
