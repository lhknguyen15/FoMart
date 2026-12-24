import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query'
import { useAuthStore } from '../src/stores/useAuthStore'
import { RealtimeStatus } from '../src/app/RealtimeStatus'

const connect = vi.hoisted(() => vi.fn())
vi.mock('../src/app/changeConnection', () => ({ connect }))
const stop = vi.fn()
function mount() {
  connect.mockReturnValue(stop)
  useAuthStore.setState({ session: { loginId: 'one', user: { id: 1, name: 'A', role: 'staff', phone: '0900000002' },
    accessToken: 'test', refreshToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z' } })
  const client = new QueryClient()
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  render(<QueryClientProvider client={client}><RealtimeStatus /><input aria-label="Giỏ" defaultValue="2" /></QueryClientProvider>)
  const [changed, state] = connect.mock.calls[0]
  return { changed, state, invalidate, client }
}
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  useAuthStore.setState({ session: null })
  vi.clearAllMocks()
})
it('U01 shows an accessible fallback and catches up after reconnect', async () => {
  const { state, invalidate } = mount()
  act(() => state(false))
  expect(screen.getByRole('status').textContent).toContain('Đang kết nối lại')
  fireEvent.click(screen.getByRole('button', { name: 'Làm mới dữ liệu' }))
  await waitFor(() => expect(invalidate).toHaveBeenCalled())
  invalidate.mockClear()
  act(() => state(true))
  expect(screen.queryByRole('status')).toBeNull()
  await waitFor(() => expect(invalidate).toHaveBeenCalled())
})
it('E03 warns while the browser is offline even before the hub detects a lost poll', async () => {
  const { state, invalidate } = mount()
  act(() => state(true))
  await waitFor(() => expect(invalidate).toHaveBeenCalled())
  invalidate.mockClear()
  try {
    fireEvent(window, new Event('offline'))
    expect(screen.getByRole('status').textContent).toContain('Đang kết nối lại')
    act(() => state(true))
    expect(screen.getByRole('status').textContent).toContain('Đang kết nối lại')
  } finally {
    fireEvent(window, new Event('online'))
  }
  await waitFor(() => expect(invalidate).toHaveBeenCalled())
  expect(screen.queryByRole('status')).toBeNull()
})
it('U02 U03 merges flags without changing a focused draft', async () => {
  const { changed, invalidate } = mount()
  const input = screen.getByLabelText('Giỏ')
  input.focus()
  act(() => {
    changed({ stock: true, sales: false })
    changed({ stock: true, sales: false })
    changed({ stock: false, sales: true })
  })
  await waitFor(() => expect(invalidate).toHaveBeenCalled())
  const keys = invalidate.mock.calls.map(([filter]) => filter?.queryKey?.[0])
  expect(keys.sort()).toEqual(['products', 'sales', 'stock', 'transfers'])
  expect(document.activeElement).toBe(input)
  expect((input as HTMLInputElement).value).toBe('2')
})
it('U04 discards queued and late events from a signed-out user', async () => {
  const { changed, invalidate } = mount()
  act(() => {
    changed({ stock: true, sales: true })
    useAuthStore.setState({ session: null })
  })
  expect(stop).toHaveBeenCalledOnce()
  changed({ stock: true, sales: true })
  await new Promise(resolve => setTimeout(resolve, 250))
  expect(invalidate).not.toHaveBeenCalled()
})
it('U03 a stock event must not cancel a cashier barcode lookup', async () => {
  const { client, changed, invalidate } = mount()
  let finish!: (value: number) => void
  const lookup = client.fetchQuery({
    queryKey: ['products', 'barcode', '8931234567897'],
    queryFn: () => new Promise<number>(resolve => { finish = resolve }),
  }).catch(() => null)
  changed({ stock: true, sales: false })
  await waitFor(() => expect(invalidate).toHaveBeenCalled())
  finish(7)
  expect(await lookup).toBe(7)
})
it('U02 a slow response started before commit cannot overwrite a newer read', async () => {
  const { client, changed } = mount()
  let finish!: (value: number) => void
  const old = new Promise<number>(resolve => { finish = resolve })
  const read = vi.fn().mockReturnValueOnce(old).mockResolvedValue(7)
  const key = ['stock', 'lots', 1]
  const observer = new QueryObserver(client, { queryKey: key, queryFn: read })
  const unsubscribe = observer.subscribe(() => undefined)
  try {
    expect(read).toHaveBeenCalledOnce()
    changed({ stock: true, sales: false })
    await waitFor(() => expect(client.getQueryData(key)).toBe(7))
    finish(15)
    await old
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(read).toHaveBeenCalledTimes(2)
    expect(client.getQueryData(key)).toBe(7)
  } finally { unsubscribe() }
})
it('U01 reconciles even without a push and stops on logout', async () => {
  vi.useFakeTimers()
  const { invalidate } = mount()
  await vi.advanceTimersByTimeAsync(29999)
  expect(invalidate).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(100)
  expect(invalidate.mock.calls.map(([f]) => f?.queryKey?.[0]).sort()).toEqual(['products','sales','stock','transfers'])
  act(() => useAuthStore.setState({ session: null }))
  invalidate.mockClear()
  await vi.advanceTimersByTimeAsync(60000)
  expect(invalidate).not.toHaveBeenCalled()
})
