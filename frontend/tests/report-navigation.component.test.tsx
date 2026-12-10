import { afterEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { RequireAuth } from '../src/app/RequireAuth'
import { useAuthStore } from '../src/stores/useAuthStore'

afterEach(cleanup)

// Tái hiện deep link qua màn hình đăng nhập; không cần API đăng nhập để kiểm tra redirect.
function LoginReturn() {
  const location = useLocation()
  const navigate = useNavigate()
  return <button onClick={() => {
    useAuthStore.setState({ session: { accessToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z', refreshToken: 'test', user: { id: 1, name: 'Owner', role: 'owner', phone: '0900000001' } } })
    navigate((location.state as { from: string }).from, { replace: true })
  }}>Đăng nhập thử</button>
}
function Destination() {
  const location = useLocation()
  return <output>{location.pathname}{location.search}{location.hash}</output>
}
it.each(['/bao-cao/ty-le-ghi-nhan?from=2026-12-01&to=2026-12-06&page=2', '/bao-cao/ton-that?from=2026-12-01&to=2026-12-09&groupBy=product&page=2&pageSize=50', '/bao-cao/gia-tri-ton?groupBy=location&page=2&pageSize=50', '/bao-cao/lai-gop?from=2026-11-29&to=2026-11-30#gp-known', '/bao-cao/ban-chay?from=2026-11-29&to=2026-11-30&metric=revenue&limit=20', '/bao-cao/ton-lau?days=60&page=2&pageSize=50'])('report deep link survives authentication: %s', async destination => {
  useAuthStore.setState({ session: null })
  render(<MemoryRouter initialEntries={[destination]}><Routes>
    <Route path="/dang-nhap" element={<LoginReturn />} />
    <Route path="/bao-cao/lai-gop" element={<RequireAuth><Destination /></RequireAuth>} />
    <Route path="/bao-cao/ban-chay" element={<RequireAuth><Destination /></RequireAuth>} />
    <Route path="/bao-cao/ton-lau" element={<RequireAuth><Destination /></RequireAuth>} />
    <Route path="/bao-cao/ty-le-ghi-nhan" element={<RequireAuth><Destination /></RequireAuth>} />
    <Route path="/bao-cao/ton-that" element={<RequireAuth><Destination /></RequireAuth>} />
    <Route path="/bao-cao/gia-tri-ton" element={<RequireAuth><Destination /></RequireAuth>} />
  </Routes></MemoryRouter>)
  fireEvent.click(await screen.findByRole('button', { name: 'Đăng nhập thử' }))
  expect((await screen.findByRole('status')).textContent).toBe(destination)
})
