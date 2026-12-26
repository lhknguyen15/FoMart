import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { CatalogPage } from '../src/features/catalog/pages/CatalogPage'
import { useAuthStore } from '../src/stores/useAuthStore'

vi.mock('../src/components/ui/ScanPanel', () => ({
  ScanPanel: ({ onCode }: { onCode: (code: string) => void }) => <button onClick={() => onCode('123456789012')}>Quét thử</button>,
}))

afterEach(() => { cleanup(); useAuthStore.getState().signOut(); vi.unstubAllGlobals() })

function open(role: 'owner' | 'staff') {
  useAuthStore.getState().signIn({
    accessToken: 'test', refreshToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z',
    refreshTokenExpiresAt: '2099-02-01T00:00:00Z', user: { id: 1, role, phone: '0900000001', name: 'Chủ' },
    serverNow: new Date().toISOString(), idleLockMinutes: 15, idleExpiresAt: new Date(Date.now() + 900000).toISOString(),
  }, 'password')
  const writes: unknown[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.includes('/barcode/')) return Response.json({ message: 'Mã mới' }, { status: 404 })
    if (init.method === 'POST') writes.push(JSON.parse(String(init.body)))
    const dataResponse = init.method === 'POST' ? { id: 3 } : url.includes('/products') ?
      { items: [], totalCount: 0, page: 1, totalPages: 0 } : []
    return Response.json({ dataResponse })
  })
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><CatalogPage /></MemoryRouter></QueryClientProvider>)
  return writes
}

it('hides owner actions for staff even with a direct link', () => {
  open('staff')
  expect(screen.getByRole('alert')).toBeTruthy()
  expect(screen.queryByText('Thêm sản phẩm')).toBeNull()
})

it('creates the base unit with factor one and preserves barcode zeros', async () => {
  const writes = open('owner')
  fireEvent.click(await screen.findByText('Thêm sản phẩm'))
  await screen.findByText('Thông tin sản phẩm', {}, { timeout: 5000 })
  for (const [label, value] of [['Tên sản phẩm','Sữa'], ['Tên đơn vị','Chai'], ['Mã vạch','00123456789'], ['Giá bán (đ)','12000']])
    fireEvent.change(await screen.findByLabelText(label), { target: { value } })
  fireEvent.click(screen.getByText('Lưu sản phẩm'))
  await screen.findByText('Đã lưu sản phẩm.')
  expect(writes[0]).toMatchObject({ name: 'Sữa', units: [{ name: 'Chai', factor: 1, isBase: true, salePrice: 12000, barcode: '00123456789' }] })
})

it('prefills a new base barcode only after the lookup returns 404', async () => {
  open('owner')
  fireEvent.click(screen.getByText('Quét mã'))
  fireEvent.click(screen.getByText('Quét thử'))
  const code = await screen.findByLabelText('Mã vạch', {}, { timeout: 5000 })
  expect((code as HTMLInputElement).value).toBe('0123456789012')
})

it('creates a supplier with a leading zero in the phone number', async () => {
  const writes = open('owner')
  fireEvent.click(screen.getByText('Nhà cung cấp'))
  fireEvent.click(await screen.findByText('Thêm nhà cung cấp'))
  fireEvent.change(await screen.findByLabelText('Tên nhà cung cấp'), { target: { value: 'Minh' } })
  fireEvent.change(screen.getByLabelText('Điện thoại'), { target: { value: '0900000001' } })
  fireEvent.click(screen.getByText('Lưu nhà cung cấp'))
  await screen.findByText('Đã lưu nhà cung cấp.')
  expect(writes[0]).toMatchObject({ phone: '0900000001', name: 'Minh' })
})
