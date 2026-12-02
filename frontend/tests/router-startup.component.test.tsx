import { act, cleanup, render, screen } from '@testing-library/react'
import { RouterProvider, Outlet } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '../src/stores/useAuthStore'

const lazyPage = vi.hoisted(() => {
  let release: () => void = () => {}
  const ready = new Promise<void>(resolve => { release = resolve })
  return { ready, release }
})
vi.mock('../src/features/auth/pages/LoginPage', () => ({ LoginPage: () => null }))
vi.mock('../src/features/sales/pages/SalePage', () => ({ SalePage: () => null }))
vi.mock('../src/app/AppLayout', () => ({ AppLayout: () => <Outlet /> }))
vi.mock('../src/features/report/pages/GrossProfitPage', async () => {
  await lazyPage.ready
  return { GrossProfitPage: () => <h1>Báo cáo đã sẵn sàng</h1> }
})
afterEach(() => { cleanup(); window.history.replaceState(null, '', '/') })

it('opening a lazy report directly shows loading feedback until its code is ready', async () => {
  useAuthStore.setState({ session: { accessToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z', refreshToken: 'test', user: { id: 1, name: 'Owner', role: 'owner', phone: '0900000001' } } })
  window.history.replaceState(null, '', '/bao-cao/lai-gop?from=2026-11-29&to=2026-11-30')
  const { router } = await import('../src/app/router')
  try {
    render(<RouterProvider router={router} />)
    expect(screen.getByRole('status').textContent).toContain('Đang mở trang')
    await act(async () => { lazyPage.release() })
    expect(await screen.findByRole('heading', { name: 'Báo cáo đã sẵn sàng' })).toBeTruthy()
    expect(screen.queryByText('Đang mở trang…')).toBeNull()
  } finally {
    lazyPage.release()
    router.dispose()
  }
})
