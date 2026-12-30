import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PendingSales } from '../src/features/sales/components/PendingSales'
import { CancelSaleForm } from '../src/features/sales/components/CancelSaleForm'

vi.mock('../src/offline/useOfflineSales', () => ({ useOnline: () => true }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('reports a stale cancellation even after the paid sale leaves the pending list', async () => {
  const posts: unknown[] = []
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const sale = { id: 'a', code: 'CK123', total: 80000, createdAt: new Date().toISOString() }
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.endsWith('/cancel')) {
      posts.push(JSON.parse(String(init.body)))
      return Response.json({ message: 'Hóa đơn đã thay đổi.' }, { status: 409 })
    }
    if (url.endsWith('/updates')) return Response.json({ dataResponse: [
      { saleId: 'a', status: 'underpaid', amount: 65000, difference: 15000, version: 'v1' },
    ] })
    return Response.json({ dataResponse: { items: posts.length ? [] : [sale] } })
  })
  render(<QueryClientProvider client={new QueryClient()}><PendingSales /></QueryClientProvider>)
  await screen.findByText(/Đã nhận 65/)
  fireEvent.click(screen.getByText('Bỏ'))
  await waitFor(() => expect(posts).toMatchObject([{ expectedStatus: 'pending_payment', expectedPaymentVersion: 'v1' }]))
  await waitFor(() => expect(screen.queryByText('CK123')).toBeNull())
  expect(screen.getByRole('alert').textContent).toContain('Hóa đơn đã thay đổi.')
})

it('explicitly requests paid cancellation from the owner form', async () => {
  const posts: unknown[] = []
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    posts.push(JSON.parse(String(init.body)))
    return Response.json({ dataResponse: {} })
  })
  render(<QueryClientProvider client={new QueryClient()}><CancelSaleForm saleId="a" /></QueryClientProvider>)
  fireEvent.click(screen.getByText('Hủy hóa đơn'))
  fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Bán nhầm' } })
  fireEvent.click(screen.getByText('Xác nhận hủy hóa đơn'))
  await waitFor(() => expect(posts).toEqual([{ expectedStatus: 'paid', reason: 'Bán nhầm' }]))
})
