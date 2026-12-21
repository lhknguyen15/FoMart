import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { RequireAuth } from '../src/app/RequireAuth'
import { useAuthStore } from '../src/stores/useAuthStore'
import { useCartStore } from '../src/stores/useCartStore'

const now = Date.parse('2026-12-21T01:00:00Z')
const auth = (id = 1) => ({
  accessToken: 'mock' + id, refreshToken: 'mock' + id, accessTokenExpiresAt: '2099-01-01T00:00:00Z',
  refreshTokenExpiresAt: '2099-02-01T00:00:00Z', user: { id, role: 'staff' as const, phone: '0900000002', name: 'S' },
  idleLockMinutes: 1, serverNow: new Date(now).toISOString(), idleExpiresAt: new Date(now + 60000).toISOString(),
})
const signIn = (id: number) => useAuthStore.getState().signIn(auth(id), 'pin')
async function start() {
  vi.useFakeTimers()
  vi.setSystemTime(now)
  const calls = vi.fn(async () => Response.json({ dataResponse: auth() }))
  vi.stubGlobal('fetch', calls)
  signIn(1)
  render(<MemoryRouter><RequireAuth><div>Private</div></RequireAuth></MemoryRouter>)
  await tick(0)
  return calls
}
const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
afterEach(() => {
  cleanup()
  useAuthStore.getState().signOut()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
it('U02 U03 warns at 30s and locks at 60s despite mouse movement', async () => {
  await start()
  await tick(29999)
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.mouseMove(window)
  await tick(1)
  expect(screen.getByRole('dialog').textContent).toMatch(/Sắp khóa/)
  await tick(30000)
  expect(useAuthStore.getState().session).toBeNull()
  expect(screen.queryByText('Private')).toBeNull()
})
it('U03 failed extension cannot buy extra time', async () => {
  const fetcher = await start()
  await tick(30000)
  fetcher.mockRejectedValue(new Error('offline'))
  fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục làm việc' }))
  await tick(30000)
  expect(useAuthStore.getState().session).toBeNull()
})
it('U06 another cashier cannot inherit the pending cart', () => {
  signIn(1)
  useCartStore.getState().addUndeclared('A', 12000, 2)
  useCartStore.getState().addUndeclared('B', 13000, 1)
  const old = useCartStore.getState()
  useAuthStore.getState().signOut()
  signIn(2)
  expect(useCartStore.getState().lines).toHaveLength(0)
  signIn(1)
  expect(useCartStore.getState().saleId).toBe(old.saleId)
  expect(useCartStore.getState().lines).toEqual(old.lines)
})
