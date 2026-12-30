import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { db, enqueue } from '../src/offline/db'
import { receiptAccount } from '../src/offline/useOfflineSales'
import { router } from '../src/app/router'
import { useAuthStore } from '../src/stores/useAuthStore'

afterEach(() => { cleanup(); useAuthStore.getState().signOut(); vi.unstubAllGlobals() })

it('staff reviews the current shift and must review again after a close conflict', async () => {
  useAuthStore.setState({ session: { user: { id: 2, role: 'staff', phone: '0900000002', name: 'An' },
    accessToken: 'test', refreshToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z' } })
  const shift = { id: 'a', sellerId: 2, sellerName: 'An', openedAt: new Date().toISOString(), closedAt: null,
    version: 'v1', current: { paidCount: 1, cash: 80000, transfer: 0, total: 80000, pendingCount: 0, pending: 0 }, changes: [] }
  const posts: unknown[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.endsWith('/close')) {
      posts.push(JSON.parse(String(init.body)))
      return Response.json({ message: 'Ca đã thay đổi.' }, { status: 409 })
    }
    const dataResponse = url.startsWith('/api/shifts') ? { items: [shift], totalPages: 1 } :
      url === '/api/locations' ? [] : { name: 'FoMart' }
    return Response.json({ dataResponse })
  })
  const memory = createMemoryRouter(router.routes, { initialEntries: ['/ca-ban'] })
  render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={memory} /></QueryClientProvider>)
  const close = await screen.findByRole('button', { name: 'Đóng ca' }, { timeout: 5000 })
  await enqueue(receiptAccount(2), { id: 'local', shiftId: 'a', paymentMethod: 'cash', lines: [] }, 80000)
  fireEvent.click(close)
  await screen.findByText(/Còn 1 đơn trên máy này/)
  expect(screen.getByRole('button', { name: 'Xác nhận đóng ca' }).hasAttribute('disabled')).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }))
  await db.receipts.delete('local')
  fireEvent.click(close)
  expect(screen.queryByText('Tất cả nhân viên')).toBeNull()
  expect(posts).toHaveLength(0)
  const confirm = await screen.findByRole('button', { name: 'Xác nhận đóng ca' })
  await waitFor(() => expect(confirm.hasAttribute('disabled')).toBe(false))
  fireEvent.click(confirm)
  await screen.findByText('Ca đã thay đổi.')
  expect(posts).toMatchObject([{ version: 'v1' }])
  expect(screen.queryByRole('dialog')).toBeNull()
})
