import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { SalePage } from '../src/features/sales/pages/SalePage'
import { cartTotal, useCartStore } from '../src/stores/useCartStore'

vi.mock('../src/components/ui/ScanPanel', () => ({
  ScanPanel: ({ onCode }: { onCode: (code: string) => void }) =>
    <button onClick={() => onCode('123456789012')}>Quét thử</button>,
}))

afterEach(() => {
  cleanup()
  useCartStore.getState().reset()
  vi.unstubAllGlobals()
})

function setup() {
  const fetch = vi.fn(async () => Response.json({ dataResponse: { items: [] } }))
  vi.stubGlobal('fetch', fetch)
  const store = useCartStore.getState()
  store.addDeclared({ unitId: 1, productName: 'Sữa', unitName: 'Hộp', unitPrice: 8000 })
  store.addUndeclared('Trà', 5000, 3)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><MemoryRouter><SalePage /></MemoryRouter></QueryClientProvider>)
  return fetch
}

it('previews a typed quantity without committing invalid input or processing new scans', () => {
  const fetch = setup()
  const id = useCartStore.getState().saleId
  fireEvent.click(screen.getByLabelText('Số lượng 1'))
  const dialog = within(screen.getByRole('dialog'))
  const input = dialog.getByLabelText('Số lượng')
  fetch.mockClear()
  fireEvent.click(screen.getByText('Quét thử'))
  expect(fetch).not.toHaveBeenCalled()
  for (const value of ['', '0', '-1', '1.5', '1e2', '10000']) {
    fireEvent.change(input, { target: { value } })
    expect(dialog.getByText('Cập nhật').hasAttribute('disabled')).toBe(true)
    expect(cartTotal(useCartStore.getState().lines)).toBe(23000)
  }
  fireEvent.change(input, { target: { value: '12' } })
  expect(dialog.getByText(/96\.000/)).toBeTruthy()
  fireEvent.submit(input.closest('form')!)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(useCartStore.getState().saleId).toBe(id)
  expect(cartTotal(useCartStore.getState().lines)).toBe(111000)
  expect(screen.getByLabelText('Số lượng 12')).toBeTruthy()
})

it('discards the draft and removes only the selected undeclared line in one action', () => {
  setup()
  fireEvent.click(screen.getByLabelText('Số lượng 3'))
  const dialog = within(screen.getByRole('dialog'))
  fireEvent.change(dialog.getByLabelText('Số lượng'), { target: { value: '9999' } })
  fireEvent.click(dialog.getByText('Thôi'))
  expect(screen.getByLabelText('Số lượng 3')).toBeTruthy()
  fireEvent.click(screen.getByLabelText('Bỏ Trà khỏi giỏ'))
  expect(useCartStore.getState().lines.map(line => line.key)).toEqual(['u1'])
})
