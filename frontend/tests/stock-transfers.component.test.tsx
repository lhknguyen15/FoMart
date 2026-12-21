import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { router } from '../src/app/router'
import { useAuthStore } from '../src/stores/useAuthStore'

const locations = [
  { id: 1, name: 'Kệ bán', type: 'shelf', isDefaultSale: true, isActive: true },
  { id: 2, name: 'Kho sau', type: 'storage', isDefaultSale: false, isActive: true },
]
const item = { productId: 9, productName: 'Sữa A', unitId: 5, unitName: 'hộp', availableQty: 12, shelfQty: 3, minShelfStock: 12, suggestedQty: 9 }
const envelope = (dataResponse: unknown, status = 200) => Response.json({ dataResponse, statusCode: status, message: 'Không đủ Sữa A' }, { status })
const post = vi.fn(async (body: unknown) => envelope(body,409))
function mount(count = 2) {
  useAuthStore.setState({ session: { user: { id: 2, name: 'S', phone: '0900000002', role: 'staff' },
    accessToken:'test', refreshToken:'test', accessTokenExpiresAt:'2099-01-01T00:00:00Z' } })
  vi.stubGlobal('fetch',async (path: string, init: RequestInit) => {
    if (path === '/api/locations') return envelope(locations.slice(0,count))
    if (path.startsWith('/api/transfers/suggestions')) return envelope({ items:[item], totalCount:1, page:1,pageSize:25 })
    if (path === '/api/transfers' && init.method === 'POST') return post(JSON.parse(String(init.body)))
    return envelope({ name:'Test' })
  })
  const memory = createMemoryRouter(router.routes,{initialEntries:['/chuyen-kho']})
  render(<QueryClientProvider client={new QueryClient({ defaultOptions:{ queries:{ retry:false } } })}><RouterProvider router={memory} /></QueryClientProvider>)
}
const button = (name: string) => screen.getByRole('button',{name})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks() })
it('U01 one location hides creation and navigation',async () => {
  mount(1)
  await screen.findByText(/ít nhất hai vị trí/i)
  expect(screen.queryByRole('link',{name:'Chuyển kho'})).toBeNull()
  expect(post).not.toHaveBeenCalled()
})
it('U02 U04 edit, cancel review, retain quantity on 409', async () => {
  mount()
  fireEvent.click(await screen.findByRole('button',{name:'Thêm 9 hộp'}))
  fireEvent.change(screen.getByLabelText('Số lượng Sữa A (hộp)'),{target:{value:'7'}})
  fireEvent.click(button('Kiểm tra phiếu'))
  fireEvent.click(button('Quay lại'))
  expect(post).not.toHaveBeenCalled()
  fireEvent.click(button('Kiểm tra phiếu'))
  fireEvent.click(button('Xác nhận chuyển'))
  await screen.findByText('Không đủ Sữa A')
  expect(post).toHaveBeenCalledWith(expect.objectContaining({ fromLocationId:2,toLocationId:1,lines:[{unitId:5,qty:7}] }))
  expect((screen.getByLabelText('Số lượng Sữa A (hộp)') as HTMLInputElement).value).toBe('7')
})
it('U04 ambiguous failure replays the same key and contents', async () => {
  mount()
  post.mockRejectedValueOnce(new Error('offline'))
  fireEvent.click(await screen.findByRole('button',{name:'Thêm 9 hộp'}))
  fireEvent.click(button('Kiểm tra phiếu'))
  fireEvent.click(button('Xác nhận chuyển'))
  fireEvent.click(await screen.findByRole('button',{name:'Gửi lại cùng phiếu'}))
  await screen.findByText('Không đủ Sữa A')
  expect(post).toHaveBeenCalledTimes(2)
  expect(post.mock.calls[1][0]).toEqual(post.mock.calls[0][0])
})
