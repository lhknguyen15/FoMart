import { afterEach, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AppNav } from '../src/app/AppNav'
import { useAuthStore } from '../src/stores/useAuthStore'

afterEach(cleanup)
it.each(['owner', 'staff'] as const)('IV-UI-20 inventory value navigation %s', role => {
  useAuthStore.setState({ session: { accessToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z', refreshToken: 'test', user: { id: 1, name: role, role, phone: '0900000001' } } })
  render(<MemoryRouter><AppNav variant="sidebar" /></MemoryRouter>)
  if (role === 'owner') expect(screen.getByRole('link', { name: 'Giá trị tồn' }).getAttribute('href')).toBe('/bao-cao/gia-tri-ton')
  else expect(screen.queryByRole('link', { name: 'Giá trị tồn' })).toBeNull()
})
it('IV-UI-20 four mobile task tabs', () => { render(<MemoryRouter><AppNav variant="tabs" /></MemoryRouter>); expect(screen.getAllByRole('link')).toHaveLength(4); expect(screen.queryByRole('link', { name: 'Giá trị tồn' })).toBeNull() })
