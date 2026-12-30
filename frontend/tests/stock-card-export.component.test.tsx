import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { useAuthStore } from '../src/stores/useAuthStore'
import { downloadExcel } from '../src/features/report/workbook'
import { ExportExcel } from '../src/features/report/ExportExcel'

type Write = (tabs: { sheet: string; data: { value: unknown }[][] }[]) => { toBlob: () => Promise<Blob> }
const write = vi.hoisted(() => vi.fn<Write>(() => ({
  toBlob: async () => new Blob(),
})))
vi.mock('write-excel-file/browser', () => ({ default: write }))

const card = { kind: 'stock-card', productId: 9, name: 'Sữa', unit: 'Hộp', totalCount: 2, firstId: 42 } as const
function setup(role: 'owner' | 'staff' = 'owner', duplicate = false) {
  useAuthStore.setState({ session: { user: { id: 1, name: 'An', role, phone: '0900000001' },
    accessToken: 'test', refreshToken: 'test', accessTokenExpiresAt: '2099-01-01T00:00:00Z' } })
  const fetch = vi.fn(async (url: string) => {
    const sale = url.includes('page=1&')
    const move = { id: sale || duplicate ? 42 : 41, docType: sale ? 'sale' : 'receipt', docCode: sale ? 'HD01' : 'PN02',
      createdAt: '2026-12-01T18:00:00Z', locationName: 'Kệ', lotNo: '001', expiryDate: null,
      qtyChange: sale ? -3 : 5, balance: sale ? 2 : 5, userName: 'An' }
    return Response.json({ dataResponse: { items: [move], totalPages: 2, totalCount: 2 } })
  })
  vi.stubGlobal('fetch', fetch)
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:mock' }
    static revokeObjectURL() {}
  })
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  return { fetch, click }
}
afterEach(() => {
  cleanup()
  useAuthStore.getState().signOut()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  write.mockClear()
})

it('exports all pages with separate incoming and outgoing amounts in Vietnam time', async () => {
  const { fetch, click } = setup()
  await downloadExcel(card, new AbortController().signal)
  expect(fetch).toHaveBeenCalledTimes(2)
  const tabs = write.mock.calls[0]![0]
  expect(tabs[0]!.sheet).toBe('Thẻ kho')
  const rows = tabs[0]!.data.map(row => row.map(cell => cell?.value))
  expect(rows[1]).toEqual(['01:00 02/12/2026', 'HD01', 'Bán', 'Kệ', '001', undefined, 0, 3, 2, 'An'])
  expect(rows[2]?.slice(6, 9)).toEqual([5, 0, 5])
  expect(click).toHaveBeenCalledOnce()
})

it('rejects a different newest move or duplicate moves during paging', async () => {
  const { click } = setup()
  const signal = new AbortController().signal
  await expect(downloadExcel({ ...card, firstId: 44 }, signal)).rejects.toThrow('changed')
  setup('owner', true)
  await expect(downloadExcel(card, signal)).rejects.toThrow('changed')
  expect(click).not.toHaveBeenCalled()
})

it('hides the action and skips requests for staff', async () => {
  const { fetch } = setup('staff')
  render(<ExportExcel data={card} />)
  expect(screen.queryByRole('button')).toBeNull()
  await downloadExcel(card, new AbortController().signal)
  expect(fetch).not.toHaveBeenCalled()
})
