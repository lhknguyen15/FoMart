import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { QuickButtonSettings } from '../src/features/catalog/components/QuickButtonSettings'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('preserves edits when collapsed and sends the original order alongside the new order', async () => {
  const first = { id: 1, name: 'Trứng', status: 'active' }
  const next = { id: 2, name: 'Chanh', status: 'active', baseUnitName: 'quả', baseSalePrice: 2000 }
  let sent: unknown
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (init.method === 'PUT') sent = JSON.parse(String(init.body))
    const dataResponse = url.endsWith('quick-buttons') ? sent ? [next, first] : [first] : { items: [next] }
    return Response.json({ dataResponse })
  })
  render(<QueryClientProvider client={new QueryClient()}><QuickButtonSettings /></QueryClientProvider>)
  const toggle = screen.getByRole('button', { name: /Nút bán nhanh/ })
  fireEvent.click(toggle)
  fireEvent.change(await screen.findByLabelText('Thêm sản phẩm'), { target: { value: 'Chanh' } })
  fireEvent.click(await screen.findByText(/Thêm Chanh/))
  fireEvent.click(screen.getByRole('button', { name: 'Đưa lên Chanh' }))
  fireEvent.click(toggle)
  fireEvent.click(toggle)
  fireEvent.click(screen.getByText('Lưu nút bán nhanh'))
  await screen.findByText(/Đã lưu/)
  expect(sent).toEqual({ expected: [1], ids: [2, 1] })
})
