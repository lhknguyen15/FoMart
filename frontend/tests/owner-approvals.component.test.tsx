import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { OwnerApprovals } from '../src/offline/OwnerApprovals'
import { receiptAccount } from '../src/offline/useOfflineSales'
import { db, enqueue } from '../src/offline/db'
import { useAuthStore } from '../src/stores/useAuthStore'

afterEach(async () => {
  cleanup()
  useAuthStore.getState().signOut()
  vi.unstubAllGlobals()
  await db.receipts.clear()
})

it('keeps ambiguous and mismatched receipts, clears only the matched cash sale of the locked seller', async () => {
  const now = new Date().toISOString()
  useAuthStore.getState().signIn({
    accessToken: 'test', refreshToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z',
    refreshTokenExpiresAt: '2099-02-01T00:00:00Z', user: { id: 1, role: 'owner', phone: '0900000001', name: 'Chủ' },
    serverNow: now, idleLockMinutes: 15, idleExpiresAt: new Date(Date.now() + 900000).toISOString(),
  }, 'password')
  const sale = { id: 'cash', locationId: 1, paymentMethod: 'cash' as const, createdAt: now,
    lines: [{ name: 'Túi', qty: 1, unitPrice: 5000 }] }
  await enqueue(receiptAccount(2), sale, 5000)
  await enqueue(receiptAccount(2), { ...sale, id: 'lookup' }, 5000, true)
  let author = 3
  const send = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('/offline-catalog')) return Response.json({ dataResponse: { items: [] } })
    expect(JSON.parse(String(init.body))).toEqual({ sellerId: 2, sale, reason: 'Cuối ca' })
    return Response.json({ dataResponse: { ...sale, createdBy: author, isOffline: true, total: 5000, status: 'paid',
      code: 'HD01', warnings: [], cashGiven: null, lines: [{ ...sale.lines[0], unitId: null }] } })
  })
  vi.stubGlobal('fetch', send)
  render(<QueryClientProvider client={new QueryClient()}>
    <OwnerApprovals staff={[{ id: 2, name: 'B', phone: '0900000002', role: 'staff', isActive: false, version: 'v' }]} />
  </QueryClientProvider>)
  fireEvent.click(screen.getByText(/Duyệt hóa đơn ngoại tuyến/))
  fireEvent.change(await screen.findByLabelText('Lý do duyệt'), { target: { value: 'Cuối ca' } })
  fireEvent.click(screen.getByRole('checkbox'))
  const submit = screen.getByText(/Duyệt và ghi nhận/) as HTMLButtonElement
  fireEvent.click(submit)
  await screen.findByText(/Chưa xác nhận được/)
  expect(await db.receipts.count()).toBe(2)
  author = 2
  await waitFor(() => expect(submit.disabled).toBe(false))
  fireEvent.click(submit)
  await screen.findByText(/Đã đối chiếu HD01/)
  expect(await db.receipts.toCollection().primaryKeys()).toEqual(['lookup'])
})
