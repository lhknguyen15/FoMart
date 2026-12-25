import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { router } from '../src/app/router'
import { useAuthStore } from '../src/stores/useAuthStore'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); useAuthStore.setState({ session: null }) })
function show(role: 'staff' | 'owner', route: string, items: unknown[] = []) {
  useAuthStore.setState({ session: { loginId: 'test', user: { id: 1, role, name: 'Test', phone: '0900000001' },
    accessToken: 'mock', refreshToken: 'mock', accessTokenExpiresAt: '2099-01-01T00:00:00Z' } })
  const read = vi.fn(async (url: string) => Response.json({ statusCode: 200, dataResponse:
    url.includes('/auth/session') ? { serverNow: new Date().toISOString(), idleExpiresAt: new Date(Date.now() + 900000).toISOString(), idleLockMinutes: 15 }
      : url.includes('stores/settings') ? { name: 'Test', payment: null, sePayReady: false, version: '1', expiryWarnDays: 7, reorderCoverDays: 7, staffCanSeeCost: false }
      : url.includes('payments') ? { items, total: items.length, totalPages: 1 } : [] }))
  vi.stubGlobal('fetch', read)
  render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={createMemoryRouter(router.routes, { initialEntries: [route] })} /></QueryClientProvider>)
  return read
}
it('U01 shows the SePay switch without collecting secrets', async () => {
  show('owner', '/cai-dat/cua-hang')
  expect((await screen.findByRole('checkbox', { name: /SePay/ }) as HTMLInputElement).checked).toBe(false)
  expect(screen.queryByLabelText(/secret|khóa bí mật/i)).toBeNull()
})
it('U04 owner sees empty reconciliation queue', async () => {
  show('owner', '/doi-soat')
  expect(await screen.findByText(/Không có giao dịch/)).toBeTruthy()
})
it('U04 staff cannot query reconciliation', async () => {
  const read = show('staff', '/doi-soat')
  expect(await screen.findByText(/Chỉ chủ tiệm/)).toBeTruthy()
  expect(read.mock.calls.some(([path]) => path.includes('/api/payments'))).toBe(false)
})

it('U04 keeps a reopened assignment form blank and usable when the old close event arrives late', async () => {
  show('owner', '/doi-soat', ['901003', '901004'].map(id => ({
    id, amount: 80000, status: 'unmatched', occurredAt: '2026-12-25T02:00:00Z', conflict: false,
  })))
  const [first, second] = await screen.findAllByRole('button', { name: 'Chọn hóa đơn' })
  const dialog = document.querySelector('dialog')!
  dialog.showModal = () => { dialog.open = true }
  fireEvent.click(first)
  fireEvent.change(screen.getByLabelText('Mã hóa đơn'), { target: { value: 'HD00000011' } })
  fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Giao dịch trước' } })
  // Native close hides the dialog immediately but dispatches the close event later.
  dialog.open = false
  fireEvent.click(second)
  fireEvent(dialog, new Event('close'))
  expect(screen.getByText('Gán giao dịch #901004')).toBeTruthy()
  expect((screen.getByLabelText('Mã hóa đơn') as HTMLInputElement).value).toBe('')
  expect((screen.getByLabelText('Lý do') as HTMLInputElement).value).toBe('')
})
